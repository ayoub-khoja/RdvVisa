import "server-only";
import { randomInt } from "node:crypto";
import { and, count, eq, max } from "drizzle-orm";
import { CLIENT_MAIL_DOMAIN } from "@/lib/constants";
import { normalize } from "@/lib/text";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { clientAddresses, clients, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { getOwnedClient } from "@/server/modules/clients/service";
import { isReceptionReady } from "./reception";

/** Sans 0, 1, i, l ni o, faciles à confondre en recopiant. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const RANDOM_LENGTH = 8;

/** Prénom lisible, puis un tirage au hasard : l'adresse d'un client ne permet pas de deviner celle d'un autre. */
function newAddress(fullName: string) {
  const first = normalize(fullName).split(" ")[0]!.replace(/[^a-z0-9]/g, "").slice(0, 12) || "client";
  const random = Array.from({ length: RANDOM_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${first}.${random}@${CLIENT_MAIL_DOMAIN}`;
}

export function getClientAddress(viewer: Viewer, clientId: number) {
  return getDb().select({ address: mailboxes.address, lastEmailAt: mailboxes.lastEmailAt }).from(clientAddresses)
    .innerJoin(mailboxes, eq(mailboxes.id, clientAddresses.mailboxId))
    .where(and(eq(clientAddresses.clientId, clientId), scopeTo(viewer, mailboxes.agencyId))).get();
}

/** Une seule adresse par client, gardée pour toujours : son compte TLScontact en dépend. */
export async function createClientAddress(viewer: Viewer, clientId: number) {
  if (!isReceptionReady()) throw new UserError("La réception des emails n'est pas encore activée.");
  return getDb().transaction(async (tx) => {
    const client = await getOwnedClient(tx, viewer, clientId);
    if (await tx.select({ id: clientAddresses.mailboxId }).from(clientAddresses).where(eq(clientAddresses.clientId, clientId)).get()) throw new UserError("Ce client a déjà son adresse.");
    const address = newAddress(client.fullName);
    const box = await tx.insert(mailboxes).values({ agencyId: client.agencyId, address }).returning({ id: mailboxes.id }).get();
    await tx.insert(clientAddresses).values({ mailboxId: box.id, clientId }).run();
    return address;
  });
}

export async function addressTotals() {
  const row = await getDb().select({ total: count(), lastEmailAt: max(mailboxes.lastEmailAt) }).from(clientAddresses)
    .innerJoin(mailboxes, eq(mailboxes.id, clientAddresses.mailboxId)).innerJoin(clients, eq(clients.id, clientAddresses.clientId)).get();
  return { total: row?.total ?? 0, lastEmailAt: row?.lastEmailAt ?? null };
}
