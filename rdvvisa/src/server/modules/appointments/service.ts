import "server-only";
import { and, asc, count, desc, eq, gte, inArray, like, lt, lte, or } from "drizzle-orm";
import { PAGE_SIZE, type AppointmentStatus } from "@/lib/constants";
import { addDays, addMonths, today } from "@/lib/dates";
import { normalize } from "@/lib/text";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb, type DbOrTx } from "@/server/db";
import { agencies, appointments, clients } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { getOwnedClient, syncClientStatus } from "@/server/modules/clients/service";

export const ACTIVE_STATUSES = ["to_confirm", "confirmed"] as const;

export type Slot = { date: string; time: string; center: string };

export function activeAppointment(db: DbOrTx, clientId: number) {
  return db.select().from(appointments)
    .where(and(eq(appointments.clientId, clientId), inArray(appointments.status, [...ACTIVE_STATUSES])))
    .orderBy(desc(appointments.id)).get();
}

/**
 * Enregistre un rendez-vous. Un client n'a qu'un rendez-vous actif : l'ancien devient « remplacé ».
 * Le même créneau reçu deux fois n'est pas dupliqué.
 */
export async function registerAppointment(
  tx: DbOrTx,
  client: { id: number; agencyId: number },
  slot: Slot,
  options: { emailId?: number; status?: "to_confirm" | "confirmed" } = {},
) {
  const current = await activeAppointment(tx, client.id);
  if (current && current.date === slot.date && (current.time === slot.time || !slot.time)) return current.id;
  if (current) await tx.update(appointments).set({ status: "replaced" }).where(eq(appointments.id, current.id)).run();
  const created = await tx.insert(appointments)
    .values({ ...slot, clientId: client.id, agencyId: client.agencyId, emailId: options.emailId, status: options.status ?? "to_confirm" })
    .returning({ id: appointments.id }).get();
  await syncClientStatus(tx, client.id);
  return created.id;
}

export function createAppointment(viewer: Viewer, clientId: number, slot: Slot) {
  return getDb().transaction(async (tx) => {
    const client = await getOwnedClient(tx, viewer, clientId);
    if (client.status === "closed") throw new UserError("Ce dossier est fermé. Rouvrez-le d'abord.");
    return registerAppointment(tx, client, slot);
  });
}

const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  to_confirm: ["confirmed", "cancelled", "done", "missed"],
  confirmed: ["to_confirm", "done", "missed", "cancelled"],
  done: ["confirmed"],
  missed: ["confirmed"],
  cancelled: ["to_confirm"],
  replaced: [],
};

export async function setAppointmentStatus(viewer: Viewer, id: number, status: AppointmentStatus) {
  await getDb().transaction(async (tx) => {
    const row = await tx.select().from(appointments)
      .where(and(eq(appointments.id, id), scopeTo(viewer, appointments.agencyId))).get();
    if (!row) throw new UserError("Rendez-vous introuvable.");
    if (!TRANSITIONS[row.status].includes(status)) throw new UserError("Ce changement de statut n'est pas possible.");
    const active = await activeAppointment(tx, row.clientId);
    const reactivates = status === "to_confirm" || status === "confirmed";
    if (reactivates && active && active.id !== id) throw new UserError("Ce client a déjà un autre rendez-vous actif.");
    await tx.update(appointments).set({ status }).where(eq(appointments.id, id)).run();
    await syncClientStatus(tx, row.clientId);
  });
}

const columns = {
  id: appointments.id, date: appointments.date, time: appointments.time, center: appointments.center,
  status: appointments.status, clientId: clients.id, client: clients.fullName, phone: clients.phone,
  reference: clients.reference, agency: agencies.name, emailId: appointments.emailId,
};

const baseQuery = () =>
  getDb().select(columns).from(appointments)
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .innerJoin(agencies, eq(agencies.id, appointments.agencyId));

export type AppointmentRow = Awaited<ReturnType<ReturnType<typeof baseQuery>["all"]>>[number];
export type AppointmentView = "to_confirm" | "upcoming" | "past" | "all";
export type AppointmentFilters = { view: AppointmentView; q?: string; agencyId?: number; page?: number };

export async function listAppointments(viewer: Viewer, { view, q = "", agencyId, page = 1 }: AppointmentFilters) {
  const active = inArray(appointments.status, [...ACTIVE_STATUSES]);
  const byView = {
    to_confirm: eq(appointments.status, "to_confirm"),
    upcoming: and(active, gte(appointments.date, today())),
    // Inclut les rendez-vous dont la date est passée mais dont le résultat n'est pas encore noté.
    past: or(inArray(appointments.status, ["done", "missed"]), and(active, lt(appointments.date, today()))),
    all: undefined,
  }[view];
  const where = and(
    scopeTo(viewer, appointments.agencyId),
    agencyId ? eq(appointments.agencyId, agencyId) : undefined,
    byView,
    ...normalize(q).split(" ").filter(Boolean).map((word) => like(clients.searchText, `%${word}%`)),
  );
  const ascending = view === "upcoming" || view === "to_confirm";
  const order = ascending ? [asc(appointments.date), asc(appointments.time)] : [desc(appointments.date), desc(appointments.time)];
  const rows = await baseQuery().where(where).orderBy(...order).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE).all();
  const total = (await getDb().select({ value: count() }).from(appointments)
    .innerJoin(clients, eq(clients.id, appointments.clientId)).where(where).get())?.value ?? 0;
  return { rows, total };
}

/** Rendez-vous d'un mois, débordement des semaines compris, groupés par jour. */
export async function calendarAppointments(viewer: Viewer, month: string, agencyId?: number) {
  const rows = await baseQuery().where(and(
    scopeTo(viewer, appointments.agencyId),
    agencyId ? eq(appointments.agencyId, agencyId) : undefined,
    inArray(appointments.status, ["to_confirm", "confirmed", "done", "missed"]),
    gte(appointments.date, addDays(`${month}-01`, -6)),
    lte(appointments.date, addDays(`${addMonths(month, 1)}-01`, 6)),
  )).orderBy(asc(appointments.date), asc(appointments.time)).all();
  return groupByDate(rows);
}

function groupByDate(rows: AppointmentRow[]) {
  const groups = new Map<string, AppointmentRow[]>();
  for (const row of rows) {
    const day = groups.get(row.date);
    if (day) day.push(row);
    else groups.set(row.date, [row]);
  }
  return groups;
}

export function nextAppointments(viewer: Viewer, limit: number) {
  return baseQuery().where(and(
    scopeTo(viewer, appointments.agencyId), inArray(appointments.status, [...ACTIVE_STATUSES]), gte(appointments.date, today()),
  )).orderBy(asc(appointments.date), asc(appointments.time)).limit(limit).all();
}
