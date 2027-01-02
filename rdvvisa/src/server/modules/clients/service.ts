import "server-only";
import { alias } from "drizzle-orm/sqlite-core";
import { and, count, desc, eq, getTableColumns, inArray, like, lte, sql } from "drizzle-orm";
import { PAGE_SIZE, type ClientStatus, type ClientStep } from "@/lib/constants";
import { normalize, normalizeReference } from "@/lib/text";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, agencyLogos, appointments, clientAddresses, clientPassports, clientSteps, clients, emails, mailboxes, slotPayments } from "@/server/db/schema";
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

export async function getOwnedClient(db: DbOrTx, viewer: Viewer, id: number) {
  const client = await db.select().from(clients).where(and(eq(clients.id, id), scopeTo(viewer, clients.agencyId))).get();
  if (!client) throw new UserError("Client introuvable.");
  return client;
}

async function assertMailbox(db: DbOrTx, agencyId: number, mailboxId: number | null) {
  if (!mailboxId) return;
  const box = await db.select({ id: mailboxes.id }).from(mailboxes)
    .where(and(eq(mailboxes.id, mailboxId), eq(mailboxes.agencyId, agencyId))).get();
  if (!box) throw new UserError("Cette boîte email n'appartient pas à l'agence du client.");
}

export async function createClient(viewer: Viewer, requestedAgency: number | null, input: ClientInput) {
  const db = getDb();
  const agencyId = resolveAgencyId(viewer, requestedAgency);
  await assertMailbox(db, agencyId, input.mailboxId);
  return (await db.insert(clients).values({ ...input, agencyId, searchText: searchText(input) }).returning({ id: clients.id }).get()).id;
}

export async function updateClient(viewer: Viewer, id: number, input: ClientInput) {
  const db = getDb();
  const client = await getOwnedClient(db, viewer, id);
  await assertMailbox(db, client.agencyId, input.mailboxId);
  await db.update(clients).set({ ...input, searchText: searchText(input) }).where(eq(clients.id, id)).run();
}

export async function renameClient(viewer: Viewer, id: number, fullName: string) {
  const db = getDb();
  const client = await getOwnedClient(db, viewer, id);
  await db.update(clients).set({ fullName, searchText: searchText({ ...client, fullName }) }).where(eq(clients.id, id)).run();
}

export async function setClientStep(viewer: Viewer, id: number, step: ClientStep) {
  const db = getDb();
  await getOwnedClient(db, viewer, id);
  await db.insert(clientSteps).values({ clientId: id, step }).onConflictDoUpdate({ target: clientSteps.clientId, set: { step } }).run();
}

/**
 * Supprime un client, ses rendez-vous, et sa propre adresse avec les emails reçus dessus. Une boîte partagée reste.
 * Chaque table est citée : certaines bases Turso n'appliquent pas « ON DELETE CASCADE ».
 */
export function deleteClient(viewer: Viewer, id: number) {
  return getDb().transaction(async (tx) => {
    const { fullName } = await getOwnedClient(tx, viewer, id);
    const own = await tx.select({ id: clientAddresses.mailboxId }).from(clientAddresses).where(eq(clientAddresses.clientId, id)).get();
    await tx.delete(slotPayments).where(inArray(slotPayments.appointmentId, tx.select({ id: appointments.id }).from(appointments).where(eq(appointments.clientId, id)))).run();
    await tx.delete(appointments).where(eq(appointments.clientId, id)).run();
    await tx.delete(clientSteps).where(eq(clientSteps.clientId, id)).run();
    await tx.delete(clientPassports).where(eq(clientPassports.clientId, id)).run();
    if (own) {
      await tx.delete(clientAddresses).where(eq(clientAddresses.clientId, id)).run();
      // Un email peut avoir donné aussi le rendez-vous d'un proche : ce rendez-vous reste.
      await tx.update(appointments).set({ emailId: null }).where(inArray(appointments.emailId, tx.select({ id: emails.id }).from(emails).where(eq(emails.mailboxId, own.id)))).run();
      await tx.delete(emails).where(eq(emails.mailboxId, own.id)).run();
    }
    await tx.delete(clients).where(eq(clients.id, id)).run();
    if (own) await tx.delete(mailboxes).where(eq(mailboxes.id, own.id)).run();
    return fullName;
  });
}

export async function setClientClosed(viewer: Viewer, id: number, closed: boolean) {
  await getDb().transaction(async (tx) => {
    await getOwnedClient(tx, viewer, id);
    await tx.update(clients).set({ status: closed ? "closed" : "waiting" }).where(eq(clients.id, id)).run();
    if (!closed) await syncClientStatus(tx, id);
  });
}

/** Le statut du client suit son rendez-vous le plus récent. Un dossier fermé ne bouge pas. */
export async function syncClientStatus(db: DbOrTx, clientId: number) {
  const current = await db.select({ status: appointments.status }).from(appointments)
    .where(and(eq(appointments.clientId, clientId), inArray(appointments.status, ["to_confirm", "confirmed", "done"])))
    .orderBy(desc(appointments.id)).get();
  const status: ClientStatus = (current?.status as "to_confirm" | "confirmed" | "done" | undefined) ?? "waiting";
  await db.update(clients).set({ status }).where(and(eq(clients.id, clientId), sql`${clients.status} <> 'closed'`)).run();
}

/** Une ligne par client : « Nom ; Référence ; Téléphone ; Boîte email ; Date d'inscription ». */
export function importClients(viewer: Viewer, requestedAgency: number | null, rows: string[][]) {
  return getDb().transaction(async (tx) => {
    const agencyId = resolveAgencyId(viewer, requestedAgency);
    const boxes = new Map(
      (await tx.select({ id: mailboxes.id, address: mailboxes.address }).from(mailboxes).where(eq(mailboxes.agencyId, agencyId)).all())
        .map((box) => [box.address, box.id]),
    );
    const references = new Set(
      (await tx.select({ reference: clients.reference, fullName: clients.fullName }).from(clients).where(eq(clients.agencyId, agencyId)).all())
        .map((row) => `${normalize(row.fullName)}|${normalizeReference(row.reference)}`),
    );
    const added: (typeof clients.$inferInsert)[] = [];
    rows.forEach((cells, index) => {
      const [fullName = "", reference = "", phone = "", mailbox = "", date = ""] = cells;
      const line = index + 1;
      if (!fullName) throw new UserError("Ligne {line} : le nom manque.", { line });
      if (fullName.length > 200 || reference.length > 60 || phone.length > 60) throw new UserError("Ligne {line} : texte trop long.", { line });
      const mailboxId = mailbox ? boxes.get(mailbox.toLowerCase()) : null;
      if (mailboxId === undefined) throw new UserError("Ligne {line} : la boîte {mailbox} n'est pas enregistrée pour cette agence.", { line, mailbox });
      const key = `${normalize(fullName)}|${normalizeReference(reference)}`;
      if (references.has(key)) return;
      references.add(key);
      const input = { fullName, reference, phone, mailboxId, waitlistedOn: date || null, visaType: "", notes: "" };
      added.push({ ...input, agencyId, searchText: searchText(input) });
    });
    // Par paquets : un aller-retour par ligne serait trop lent vers une base distante.
    for (let start = 0; start < added.length; start += 200) {
      const rows = await tx.insert(clients).values(added.slice(start, start + 200)).returning({ id: clients.id, reference: clients.reference, waitlistedOn: clients.waitlistedOn }).all();
      // Une référence ou une date d'inscription dans la liste : ces clients ont déjà leurs comptes.
      const ready = rows.filter((row) => row.reference || row.waitlistedOn).map((row) => ({ clientId: row.id, step: "ready" as const }));
      if (ready.length) await tx.insert(clientSteps).values(ready).run();
    }
    return { created: added.length, skipped: rows.length - added.length };
  });
}

export type ClientFilters = { q?: string; status?: ClientStatus; step?: ClientStep; agencyId?: number; page?: number };

/** Clients sans rendez-vous arrivés à cette étape. */
const atStep = (step: ClientStep) => and(eq(clients.status, "waiting"), sql`coalesce((select ${clientSteps.step} from ${clientSteps} where ${clientSteps.clientId} = ${clients.id}), 'france_visas') = ${step}`);

function clientFilter(viewer: Viewer, { q = "", status, step, agencyId }: ClientFilters) {
  return and(
    scopeTo(viewer, clients.agencyId),
    agencyId ? eq(clients.agencyId, agencyId) : undefined,
    status ? eq(clients.status, status) : undefined,
    step ? atStep(step) : undefined,
    ...normalize(q).split(" ").filter(Boolean).map((word) => like(clients.searchText, `%${word}%`)),
  );
}

function clientRows() {
  const own = alias(mailboxes, "own");
  return getDb()
    .select({
      id: clients.id, agencyId: clients.agencyId, fullName: clients.fullName, phone: clients.phone, reference: clients.reference,
      status: clients.status, waitlistedOn: clients.waitlistedOn, mailbox: mailboxes.address, address: own.address,
      visaType: clients.visaType, notes: clients.notes, mailboxId: clients.mailboxId, step: clientSteps.step,
    })
    .from(clients)
    .leftJoin(mailboxes, eq(mailboxes.id, clients.mailboxId))
    .leftJoin(clientAddresses, eq(clientAddresses.clientId, clients.id))
    .leftJoin(clientSteps, eq(clientSteps.clientId, clients.id))
    .leftJoin(own, eq(own.id, clientAddresses.mailboxId));
}

export type ClientRow = Awaited<ReturnType<typeof listClients>>["rows"][number];

export async function listClients(viewer: Viewer, filters: ClientFilters) {
  const where = clientFilter(viewer, filters);
  const rows = await clientRows().where(where).orderBy(desc(clients.id)).limit(PAGE_SIZE).offset(((filters.page ?? 1) - 1) * PAGE_SIZE).all();
  const total = (await getDb().select({ value: count() }).from(clients).where(where).get())?.value ?? 0;
  return { rows, total };
}

/** Clients rangés par agence, pour l'administrateur : les derniers de chacune, et le total. Une agence encore vide apparaît tant que rien n'est filtré. */
export async function clientsByAgency(viewer: Viewer, filters: Pick<ClientFilters, "q" | "status" | "step">, perAgency: number) {
  const db = getDb();
  const where = clientFilter(viewer, filters);
  const ranked = db.select({ id: clients.id, rank: sql<number>`row_number() over (partition by ${clients.agencyId} order by ${clients.id} desc)`.as("rank") })
    .from(clients).where(where).as("ranked");
  const [groups, totals, rows] = await Promise.all([
    db.select({ id: agencies.id, name: agencies.name, isInternal: agencies.isInternal, logo: agencyLogos.updatedAt }).from(agencies)
      .leftJoin(agencyLogos, eq(agencyLogos.agencyId, agencies.id))
      .where(scopeTo(viewer, agencies.id)).orderBy(agencies.isInternal, agencies.name).all(),
    db.select({ agencyId: clients.agencyId, value: count() }).from(clients).where(where).groupBy(clients.agencyId).all(),
    clientRows().innerJoin(ranked, eq(ranked.id, clients.id)).where(lte(ranked.rank, perAgency)).orderBy(desc(clients.id)).all(),
  ]);
  const totalOf = new Map(totals.map((row) => [row.agencyId, row.value]));
  const filtered = Boolean(filters.q || filters.status || filters.step);
  return groups.map(({ logo, isInternal, ...group }) => ({ ...group, hidden: isInternal || filtered, logo: logo?.getTime() ?? null, total: totalOf.get(group.id) ?? 0, rows: rows.filter((row) => row.agencyId === group.id) }))
    .filter((group) => group.total > 0 || !group.hidden);
}

export async function getClient(viewer: Viewer, id: number) {
  const db = getDb();
  const client = await db
    .select({ client: clients, agency: agencies.name, isInternal: agencies.isInternal, mailbox: mailboxes.address, step: clientSteps.step })
    .from(clients)
    .innerJoin(agencies, eq(agencies.id, clients.agencyId))
    .leftJoin(mailboxes, eq(mailboxes.id, clients.mailboxId))
    .leftJoin(clientSteps, eq(clientSteps.clientId, clients.id))
    .where(and(eq(clients.id, id), scopeTo(viewer, clients.agencyId))).get();
  if (!client) return null;
  const history = await db.select({ ...getTableColumns(appointments), assignedAt: slotPayments.assignedAt, paidAt: slotPayments.paidAt })
    .from(appointments).leftJoin(slotPayments, eq(slotPayments.appointmentId, appointments.id)).where(eq(appointments.clientId, id)).orderBy(desc(appointments.id)).all();
  return { ...client, history };
}

/** Liste courte pour les menus déroulants. */
export function clientOptions(viewer: Viewer, agencyId?: number) {
  return getDb().select({ id: clients.id, fullName: clients.fullName, reference: clients.reference, agency: agencies.name })
    .from(clients).innerJoin(agencies, eq(agencies.id, clients.agencyId))
    .where(and(scopeTo(viewer, clients.agencyId), agencyId ? eq(clients.agencyId, agencyId) : undefined, sql`${clients.status} <> 'closed'`))
    .orderBy(clients.fullName).all();
}
