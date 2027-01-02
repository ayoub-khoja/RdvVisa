import "server-only";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { ReviewReason } from "@/lib/constants";
import { toIsoDate } from "@/lib/dates";
import { getDb, type DbOrTx } from "@/server/db";
import { clientAddresses, clients, emails, mailboxes } from "@/server/db/schema";
import { activeAppointment, registerAppointment } from "@/server/modules/appointments/service";
import { matchClients, type Candidate, type Match } from "./matcher";
import { isAccountEmail, isFromFranceVisas, parseEmail } from "./parser";

export type IncomingEmail = {
  messageId: string;
  /** Boîte où l'email a été lu, quand elle est connectée directement. */
  mailboxId?: number;
  sender: string;
  /** Adresses lues dans les en-têtes : destinataire d'origine et traces du transfert. */
  recipients: string[];
  subject: string;
  body: string;
  receivedAt: Date;
  /** Le serveur qui a reçu l'email a constaté que l'expéditeur affiché est faux. */
  forged?: boolean;
};

export type IngestOutcome = "registered" | "review" | "info" | "skipped" | "duplicate";

const MAX_BODY = 20_000;
const fromTls = (sender: string) => /@([a-z0-9-]+\.)*tlscontact\.com$/i.test(sender);

/** Exclut les clients fermés. Boîte connue : seulement les clients de son agence. */
export function candidateClients(db: DbOrTx, agencyId?: number): Promise<Candidate[]> {
  return db.select({
    id: clients.id, agencyId: clients.agencyId, fullName: clients.fullName, reference: clients.reference, mailboxId: clients.mailboxId,
  }).from(clients).where(and(ne(clients.status, "closed"), agencyId ? eq(clients.agencyId, agencyId) : undefined)).all();
}

/** Client d'un email. Sur l'adresse d'un client, c'est lui, sauf si l'email cite clairement quelqu'un d'autre. */
export function findClients(text: string, reference: string | null, mailboxId: number | null, ownerId: number | null, candidates: Candidate[]): Match {
  const match = matchClients(text, reference, mailboxId, candidates);
  const owner = candidates.find((client) => client.id === ownerId);
  if (!owner || match.clients.some((client) => client.id === ownerId) && match.reason === null) return match;
  return match.reason === null ? { clients: [owner, ...match.clients], reason: "several_clients" } : { clients: [owner], reason: null };
}

/** Traite un email une seule fois. Tout se fait dans une transaction : rien n'est enregistré à moitié. */
export function ingestEmail(incoming: IncomingEmail): Promise<IngestOutcome> {
  return getDb().transaction(async (tx) => {
    const exists = await tx.select({ id: emails.id }).from(emails).where(eq(emails.messageId, incoming.messageId)).get();
    if (exists) return "duplicate";

    const addresses = [...new Set([...incoming.recipients, incoming.sender].map((address) => address.toLowerCase()))];
    const boxes = addresses.length ? await tx.select().from(mailboxes).where(inArray(mailboxes.address, addresses)).all() : [];
    const owners = boxes.length ? await tx.select().from(clientAddresses).where(inArray(clientAddresses.mailboxId, boxes.map((b) => b.id))).all() : [];
    const owner = owners.length === 1 ? owners[0]! : null;
    const box = incoming.mailboxId ? await tx.select().from(mailboxes).where(eq(mailboxes.id, incoming.mailboxId)).get() ?? null : owner ? boxes.find((b) => b.id === owner.mailboxId)! : boxes.length === 1 ? boxes[0]! : null;

    // Un transfert manuel a pour expéditeur une de nos propres boîtes.
    const trusted = !incoming.forged && fromTls(incoming.sender) || boxes.some((b) => b.address === incoming.sender.toLowerCase());
    const text = `${incoming.subject}\n${incoming.body}`;
    // France-Visas n'écrit que pour le compte ou le formulaire : rien à payer, donc jamais d'alarme.
    const franceVisas = !incoming.forged && box !== null && isFromFranceVisas(incoming.sender, text);
    const related = trusted || /tls\s?contact/i.test(text);
    // Les emails sans rapport avec TLScontact ou France-Visas ne sont conservés que sur l'adresse d'un client, qui ne sert qu'à cela.
    if (!related && !franceVisas && !owner) return "skipped";

    const parsed = parseEmail(incoming.subject, incoming.body, toIsoDate(incoming.receivedAt));
    const match = findClients(text, parsed.reference, box?.id ?? null, owner?.clientId ?? null, await candidateClients(tx, box?.agencyId));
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
    const info = franceVisas || !related || (box !== null && parsed.issue === "no_date" && isAccountEmail(incoming.subject, incoming.body));
    const reason: ReviewReason | null = info ? null :
      (!trusted && "sender") || (!box && "unknown_mailbox") || parsed.issue || match.reason || (outdated && "older_email") || null;

    const email = await tx.insert(emails).values({
      messageId: incoming.messageId, mailboxId: box?.id, sender: incoming.sender, subject: incoming.subject.slice(0, 500),
      body: incoming.body.slice(0, MAX_BODY), receivedAt: incoming.receivedAt, status: info ? "info" : reason ? "review" : "processed", reason,
      foundDate: parsed.date, foundTime: parsed.time, foundReference: parsed.reference,
    }).returning({ id: emails.id }).get();
    if (box && (!box.lastEmailAt || box.lastEmailAt < incoming.receivedAt)) {
      await tx.update(mailboxes).set({ lastEmailAt: incoming.receivedAt }).where(eq(mailboxes.id, box.id)).run();
    }
    if (info) return "info";
    if (reason) return "review";

    const slot = { date: parsed.date!, time: parsed.time ?? "", center: parsed.center ?? "" };
    for (const client of match.clients) await registerAppointment(tx, client, slot, { emailId: email.id, payFrom: incoming.receivedAt });
    return "registered";
  });
}
