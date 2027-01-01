import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { ReviewReason } from "@/lib/constants";
import { toIsoDate } from "@/lib/dates";
import { getDb, type DbOrTx } from "@/server/db";
import { clients, emails, mailboxes } from "@/server/db/schema";
import { activeAppointment, registerAppointment } from "@/server/modules/appointments/service";
import { matchClients, type Candidate } from "./matcher";
import { parseEmail } from "./parser";

export type IncomingEmail = {
  messageId: string;
  sender: string;
  /** Adresses lues dans les en-têtes : destinataire d'origine et traces du transfert. */
  recipients: string[];
  subject: string;
  body: string;
  receivedAt: Date;
};

export type IngestOutcome = "registered" | "review" | "skipped" | "duplicate";

const MAX_BODY = 20_000;
const fromTls = (sender: string) => /@([a-z0-9-]+\.)*tlscontact\.com$/i.test(sender);

/** Exclut les clients fermés. Boîte connue : seulement les clients de son agence. */
export function candidateClients(db: DbOrTx, agencyId?: number): Promise<Candidate[]> {
  return db.select({
    id: clients.id, agencyId: clients.agencyId, fullName: clients.fullName, reference: clients.reference, mailboxId: clients.mailboxId,
  }).from(clients).where(and(ne(clients.status, "closed"), agencyId ? eq(clients.agencyId, agencyId) : undefined)).all();
}

/** Traite un email une seule fois. Tout se fait dans une transaction : rien n'est enregistré à moitié. */
export function ingestEmail(incoming: IncomingEmail): Promise<IngestOutcome> {
  return getDb().transaction(async (tx) => {
    const exists = await tx.select({ id: emails.id }).from(emails).where(eq(emails.messageId, incoming.messageId)).get();
    if (exists) return "duplicate";

    const addresses = [...new Set([...incoming.recipients, incoming.sender].map((address) => address.toLowerCase()))];
    const boxes = addresses.length ? await tx.select().from(mailboxes).where(inArray(mailboxes.address, addresses)).all() : [];
    const box = boxes.length === 1 ? boxes[0]! : null;

    // Un transfert manuel a pour expéditeur une de nos propres boîtes.
    const trusted = fromTls(incoming.sender) || boxes.some((b) => b.address === incoming.sender.toLowerCase());
    const text = `${incoming.subject}\n${incoming.body}`;
    // Les emails sans rapport avec TLScontact ne sont pas conservés.
    if (!trusted && !/tls\s?contact/i.test(text)) return "skipped";

    const parsed = parseEmail(incoming.subject, incoming.body, toIsoDate(incoming.receivedAt));
    const match = matchClients(text, parsed.reference, box?.id ?? null, await candidateClients(tx, box?.agencyId));
    // Un email plus ancien, lu en retard, ne doit pas remplacer un rendez-vous plus récent.
    let outdated = false;
    for (const client of match.reason === null ? match.clients : []) {
      const current = await activeAppointment(tx, client.id);
      if (!current || current.date === parsed.date) continue;
      const source = current.emailId
        ? await tx.select({ at: emails.receivedAt }).from(emails).where(eq(emails.id, current.emailId)).get()
        : undefined;
      if ((source?.at ?? current.createdAt) > incoming.receivedAt) outdated = true;
    }
    const reason: ReviewReason | null =
      (!trusted && "sender") || (!box && "unknown_mailbox") || parsed.issue || match.reason || (outdated && "older_email") || null;

    const email = await tx.insert(emails).values({
      messageId: incoming.messageId, mailboxId: box?.id, sender: incoming.sender, subject: incoming.subject.slice(0, 500),
      body: incoming.body.slice(0, MAX_BODY), receivedAt: incoming.receivedAt, status: reason ? "review" : "processed", reason,
      foundDate: parsed.date, foundTime: parsed.time, foundReference: parsed.reference,
    }).returning({ id: emails.id }).get();
    if (box && (!box.lastEmailAt || box.lastEmailAt < incoming.receivedAt)) {
      await tx.update(mailboxes).set({ lastEmailAt: incoming.receivedAt }).where(eq(mailboxes.id, box.id)).run();
    }
    if (reason) return "review";

    const slot = { date: parsed.date!, time: parsed.time ?? "", center: parsed.center ?? "" };
    for (const client of match.clients) await registerAppointment(tx, client, slot, { emailId: email.id, payFrom: incoming.receivedAt });
    return "registered";
  });
}
