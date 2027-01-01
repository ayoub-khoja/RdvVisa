import "server-only";
import { and, count, desc, eq, inArray, like, sql } from "drizzle-orm";
import { PAGE_SIZE, type ClientStatus } from "@/lib/constants";
import { normalize, normalizeReference } from "@/lib/text";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, appointments, clients, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";

export type ClientInput = {
  fullName: string;
  phone: string;
  reference: string;
  visaType: string;
  waitlistedOn: string | null;
  mailboxId: number | null;
  notes: string;
};

const searchText = (input: Pick<ClientInput, "fullName" | "reference" | "phone">) =>
  [normalize(input.fullName), normalizeReference(input.reference).toLowerCase(), input.phone.replace(/\D/g, "")].join(" ");

/** L'agence vient du compte connecté ; seul l'administrateur peut la choisir. */
export function resolveAgencyId(viewer: Viewer, requested: number | null) {
  if (viewer.role === "agency") return viewer.agencyId;
  if (!requested) throw new UserError("Choisissez une agence.");
  return requested;
}

export function getOwnedClient(db: DbOrTx, viewer: Viewer, id: number) {
  const client = db.select().from(clients).where(and(eq(clients.id, id), scopeTo(viewer, clients.agencyId))).get();
  if (!client) throw new UserError("Client introuvable.");
  return client;
}

function assertMailbox(db: DbOrTx, agencyId: number, mailboxId: number | null) {
  if (!mailboxId) return;
  const box = db.select({ id: mailboxes.id }).from(mailboxes)
    .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.agencyId, agencyId))).get();
  if (!box) throw new UserError("Cette boîte email n'appartient pas à l'agence du client.");
}

export function createClient(viewer: Viewer, requestedAgency: number | null, input: ClientInput) {
  const db = getDb();
  const agencyId = resolveAgencyId(viewer, requestedAgency);
  assertMailbox(db, agencyId, input.mailboxId);
  return db.insert(clients).values({ ...input, agencyId, searchText: searchText(input) }).returning({ id: clients.id }).get().id;
}

export function updateClient(viewer: Viewer, id: number, input: ClientInput) {
  const db = getDb();
  const client = getOwnedClient(db, viewer, id);
  assertMailbox(db, client.agencyId, input.mailboxId);
  db.update(clients).set({ ...input, searchText: searchText(input) }).where(eq(clients.id, id)).run();
}

export function setClientClosed(viewer: Viewer, id: number, closed: boolean) {
  getDb().transaction((tx) => {
    getOwnedClient(tx, viewer, id);
    tx.update(clients).set({ status: closed ? "closed" : "waiting" }).where(eq(clients.id, id)).run();
    if (!closed) syncClientStatus(tx, id);
  });
}

/** Le statut du client suit son rendez-vous le plus récent. Un dossier fermé ne bouge pas. */
export function syncClientStatus(db: DbOrTx, clientId: number) {
  const current = db.select({ status: appointments.status }).from(appointments)
    .where(and(eq(appointments.clientId, clientId), inArray(appointments.status, ["to_confirm", "confirmed", "done"])))
    .orderBy(desc(appointments.id)).get();
  const status: ClientStatus = (current?.status as "to_confirm" | "confirmed" | "done" | undefined) ?? "waiting";
  db.update(clients).set({ status }).where(and(eq(clients.id, clientId), sql`${clients.status} <> 'closed'`)).run();
}

/** Une ligne par client : « Nom ; Référence ; Téléphone ; Boîte email ; Date d'inscription ». */
export function importClients(viewer: Viewer, requestedAgency: number | null, rows: string[][]) {
  return getDb().transaction((tx) => {
    const agencyId = resolveAgencyId(viewer, requestedAgency);
    const boxes = new Map(
      tx.select({ id: mailboxes.id, address: mailboxes.address }).from(mailboxes).where(eq(mailboxes.agencyId, agencyId)).all()
        .map((box) => [box.address, box.id]),
    );
    const references = new Set(
      tx.select({ reference: clients.reference, fullName: clients.fullName }).from(clients).where(eq(clients.agencyId, agencyId)).all()
        .map((row) => `${normalize(row.fullName)}|${normalizeReference(row.reference)}`),
    );
    let created = 0;
    let skipped = 0;
    rows.forEach((cells, index) => {
      const [fullName = "", reference = "", phone = "", mailbox = "", date = ""] = cells;
      const line = `Ligne ${index + 1}`;
      if (!fullName) throw new UserError(`${line} : le nom manque.`);
      if (fullName.length > 200 || reference.length > 60 || phone.length > 60) throw new UserError(`${line} : texte trop long.`);
      const mailboxId = mailbox ? boxes.get(mailbox.toLowerCase()) : null;
      if (mailboxId === undefined) throw new UserError(`${line} : la boîte ${mailbox} n'est pas enregistrée pour cette agence.`);
      const key = `${normalize(fullName)}|${normalizeReference(reference)}`;
      if (references.has(key)) { skipped++; return; }
      references.add(key);
      const input = { fullName, reference, phone, mailboxId, waitlistedOn: date || null, visaType: "", notes: "" };
      tx.insert(clients).values({ ...input, agencyId, searchText: searchText(input) }).run();
      created++;
    });
    return { created, skipped };
  });
}

export type ClientFilters = { q?: string; status?: ClientStatus; agencyId?: number; page?: number };

export function listClients(viewer: Viewer, { q = "", status, agencyId, page = 1 }: ClientFilters) {
  const db = getDb();
  const words = normalize(q).split(" ").filter(Boolean);
  const where = and(
    scopeTo(viewer, clients.agencyId),
    agencyId ? eq(clients.agencyId, agencyId) : undefined,
    status ? eq(clients.status, status) : undefined,
    ...words.map((word) => like(clients.searchText, `%${word}%`)),
  );
  const rows = db
    .select({
      id: clients.id, fullName: clients.fullName, phone: clients.phone, reference: clients.reference,
      status: clients.status, waitlistedOn: clients.waitlistedOn, agency: agencies.name, mailbox: mailboxes.address,
    })
    .from(clients)
    .innerJoin(agencies, eq(agencies.id, clients.agencyId))
    .leftJoin(mailboxes, eq(mailboxes.id, clients.mailboxId))
    .where(where).orderBy(desc(clients.id)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE).all();
  const total = db.select({ value: count() }).from(clients).where(where).get()?.value ?? 0;
  return { rows, total };
}

export function getClient(viewer: Viewer, id: number) {
  const db = getDb();
  const client = db
    .select({ client: clients, agency: agencies.name, mailbox: mailboxes.address })
    .from(clients)
    .innerJoin(agencies, eq(agencies.id, clients.agencyId))
    .leftJoin(mailboxes, eq(mailboxes.id, clients.mailboxId))
    .where(and(eq(clients.id, id), scopeTo(viewer, clients.agencyId))).get();
  if (!client) return null;
  const history = db.select().from(appointments).where(eq(appointments.clientId, id)).orderBy(desc(appointments.id)).all();
  return { ...client, history };
}

/** Liste courte pour les menus déroulants. */
export function clientOptions(viewer: Viewer, agencyId?: number) {
  return getDb().select({ id: clients.id, fullName: clients.fullName, reference: clients.reference, agency: agencies.name })
    .from(clients).innerJoin(agencies, eq(agencies.id, clients.agencyId))
    .where(and(scopeTo(viewer, clients.agencyId), agencyId ? eq(clients.agencyId, agencyId) : undefined, sql`${clients.status} <> 'closed'`))
    .orderBy(clients.fullName).all();
}
