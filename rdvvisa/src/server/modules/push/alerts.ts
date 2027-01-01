import "server-only";
import { and, eq, gt, inArray, isNull, lt, max, ne, or } from "drizzle-orm";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { messagesOf } from "@/i18n/server";
import { createI18n, type I18n, type Message, type Params } from "@/i18n/translate";
import { PAYMENT_ALERT_MINUTES, REVIEW_REASON, payDeadline } from "@/lib/constants";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { agencies, agencyRequests, appointments, clientAddresses, clients, emails, mailboxAccess, mailboxes, pushDevices, seenAlarms, sentAlerts, slotPayments, ticketMessages, tickets, users } from "@/server/db/schema";
import { URGENT_MS, awaitsPayment } from "@/server/modules/appointments/service";
import { settleAccountEmails } from "@/server/modules/mail/service";
import { isSilent } from "@/server/modules/mail/silent";
import { getPaymentDelay } from "@/server/modules/preferences/service";
import { sendToDevices, type Notice } from "./service";

/** Une alerte a un seul destinataire : l'agence concernée, ou l'administrateur quand `agencyId` est null. */
type Alert = {
  /** Alarme : sonne et se répète jusqu'à « J'ai vu ». */
  alarm?: true;
  key: string; tag: string; agencyId: number | null; url: string; title: Message; body: Message; params: Params;
};

export type Alarm = { key: string; title: string; body: string; url: string };

const MEMORY_MS = 7 * 86_400_000;
const MAX_AT_ONCE = 4;
const DAY_SECONDS = 86_400;
/** Sans réponse, une alarme est renvoyée toutes les 5 minutes, six fois à chaque étape. */
const REPEAT_MS = 5 * 60_000;
const MAX_REPEATS = 6;

const recent = () => new Date(Date.now() - URGENT_MS);

/** Trois moments : à l'attribution, peu avant la fin du délai, puis quand il est dépassé. */
async function paymentAlerts(delay: number): Promise<Alert[]> {
  const rows = await getDb().select({
    id: appointments.id, agencyId: appointments.agencyId, date: appointments.date, time: appointments.time,
    client: clients.fullName, assignedAt: slotPayments.assignedAt,
  }).from(slotPayments)
    .innerJoin(appointments, eq(appointments.id, slotPayments.appointmentId))
    .innerJoin(clients, eq(clients.id, appointments.clientId))
    .where(and(awaitsPayment(), gt(slotPayments.assignedAt, recent()))).all();
  return rows.map((row) => {
    const deadline = payDeadline(row.assignedAt, delay);
    const left = deadline.getTime() - Date.now();
    const late = left <= 0;
    const soon = !late && left <= PAYMENT_ALERT_MINUTES * 60_000;
    return {
      alarm: true, key: `pay:${row.id}:${late ? "late" : soon ? "soon" : "new"}`, tag: `pay-${row.id}`, agencyId: row.agencyId, url: "/tableau-de-bord",
      title: late ? "Délai de paiement dépassé" : soon ? "Plus que {minutes} min pour payer" : "Rendez-vous à payer avant {deadline}",
      body: late ? "{client} : vérifiez sur TLScontact si le rendez-vous du {date} existe encore." : "{client}, rendez-vous du {date} {time}. Payez-le sur TLScontact.",
      params: { client: row.client, date: { day: row.date }, time: row.time, deadline: { clock: deadline }, minutes: Math.ceil(left / 60_000) },
    };
  });
}

async function emailAlerts(delay: number): Promise<Alert[]> {
  await settleAccountEmails();
  const rows = await getDb().select({ id: emails.id, receivedAt: emails.receivedAt, reason: emails.reason, agencyId: mailboxes.agencyId }).from(emails)
    .innerJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .where(and(eq(emails.status, "review"), gt(emails.receivedAt, recent()))).all();
  return rows.map((row) => ({
    alarm: true, key: `email:${row.id}`, tag: `email-${row.id}`, agencyId: row.agencyId, url: `/emails/${row.id}`,
    title: "Email TLScontact à vérifier vite",
    body: "{reason}. S'il y a un rendez-vous, il faut peut-être le payer avant le {deadline}.",
    params: { reason: { text: REVIEW_REASON[row.reason ?? "no_date"] }, deadline: { moment: payDeadline(row.receivedAt, delay) } },
  }));
}

/** Email de compte TLScontact, sans rendez-vous à l'intérieur : souvent un code à recopier vite. Une fois, sans alarme. */
async function infoAlerts(): Promise<Alert[]> {
  const rows = await getDb().select({ id: emails.id, subject: emails.subject, agencyId: mailboxes.agencyId, address: mailboxes.address, client: clients.fullName }).from(emails)
    .innerJoin(mailboxes, eq(mailboxes.id, emails.mailboxId))
    .leftJoin(clientAddresses, eq(clientAddresses.mailboxId, emails.mailboxId))
    .leftJoin(clients, eq(clients.id, clientAddresses.clientId))
    .where(and(eq(emails.status, "info"), gt(emails.receivedAt, recent()))).all();
  return rows.map((row) => ({
    key: `info:${row.id}`, tag: `info-${row.id}`, agencyId: row.agencyId, url: `/emails/${row.id}`,
    title: "Email pour {client}", body: "{subject}", params: { client: row.client ?? row.address, subject: row.subject },
  }));
}

/** Boîte qui ne répond plus : sans elle, un rendez-vous passerait inaperçu. */
async function silentAlerts(): Promise<Alert[]> {
  const rows = await getDb().select({ id: mailboxAccess.mailboxId, address: mailboxes.address, agencyId: mailboxes.agencyId, since: mailboxAccess.failedSince, error: mailboxAccess.lastError })
    .from(mailboxAccess).innerJoin(mailboxes, eq(mailboxes.id, mailboxAccess.mailboxId)).where(isSilent()).all();
  return rows.map((row) => ({
    key: `box:${row.id}:${row.since?.getTime()}`, tag: `box-${row.id}`, agencyId: row.agencyId, url: "/boites",
    title: "Une boîte email ne répond plus", body: "{address} : ses nouveaux rendez-vous n'arrivent plus. Reconnectez-la.", params: { address: row.address },
  }));
}

async function requestAlerts(): Promise<Alert[]> {
  const rows = await getDb().select().from(agencyRequests).where(gt(agencyRequests.createdAt, recent())).all();
  return rows.map((row) => ({
    key: `request:${row.id}`, tag: `request-${row.id}`, agencyId: null, url: "/agences",
    title: "Une agence demande un compte.", body: "{name}, {city}", params: { name: row.agencyName, city: row.city },
  }));
}

/** Prévient l'autre partie, jamais celle qui vient d'écrire. */
async function ticketAlerts(): Promise<Alert[]> {
  const rows = await getDb().select({
    id: tickets.id, agencyId: tickets.agencyId, subject: tickets.subject, author: tickets.lastAuthorRole,
    lastMessage: max(ticketMessages.id),
  }).from(tickets).innerJoin(ticketMessages, eq(ticketMessages.ticketId, tickets.id))
    .where(and(ne(tickets.status, "closed"), gt(tickets.updatedAt, recent()))).groupBy(tickets.id).all();
  return rows.map((row) => ({
    key: `ticket:${row.id}:${row.lastMessage}`, tag: `ticket-${row.id}`, agencyId: row.author === "admin" ? row.agencyId : null, url: `/tickets/${row.id}`,
    title: "Nouveau message", body: "{subject}", params: { subject: row.subject },
  }));
}

async function readSeen(alerts: Alert[]) {
  const keys = alerts.filter((alert) => alert.alarm).map((alert) => alert.key);
  const rows = keys.length ? await getDb().select().from(seenAlarms).where(and(eq(seenAlarms.side, "agency"), inArray(seenAlarms.key, keys))).all() : [];
  return new Set(rows.map((row) => row.key));
}

/** Seule l'agence concernée est sonnée : l'administrateur gère les agences, pas leurs rendez-vous. */
async function openAlarms(viewer: Viewer) {
  if (viewer.role === "admin") return [];
  const delay = await getPaymentDelay();
  const alerts = (await Promise.all([paymentAlerts(delay), emailAlerts(delay)])).flat().filter((alert) => alert.agencyId === viewer.agencyId);
  const seen = await readSeen(alerts);
  return alerts.filter((alert) => !seen.has(alert.key));
}

/** Ce qui doit sonner maintenant sur les pages ouvertes de cette personne. */
export async function pendingAlarms(viewer: Viewer, { t }: Pick<I18n, "t">): Promise<Alarm[]> {
  return (await openAlarms(viewer)).map(({ key, title, body, params, url }) => ({ key, title: t(title, params), body: t(body, params), url }));
}

export async function markAlarmsSeen(viewer: Viewer, keys: string[]) {
  const mine = (await openAlarms(viewer)).filter((alert) => keys.includes(alert.key));
  if (!mine.length) return;
  const db = getDb();
  await db.delete(seenAlarms).where(lt(seenAlarms.seenAt, new Date(Date.now() - MEMORY_MS))).run();
  await db.insert(seenAlarms).values(mine.map(({ key }) => ({ key, side: viewer.role, seenAt: new Date() }))).onConflictDoNothing().run();
}

/** Garde les alertes à envoyer maintenant et les réserve aussitôt : deux serveurs ne préviennent pas deux fois. */
async function claim(alerts: Alert[]) {
  const db = getDb();
  if (!alerts.length) return [];
  const keys = alerts.map((alert) => alert.key);
  const known = new Map((await db.select().from(sentAlerts).where(inArray(sentAlerts.key, keys)).all()).map((row) => [row.key, row.sentAt.getTime()]));
  /** Numéro de l'envoi : le premier garde la clé simple. */
  const turnOf = (alert: Alert) => {
    const first = known.get(alert.key);
    const repeats = first === undefined ? 0 : Math.floor((Date.now() - first) / REPEAT_MS);
    if (first !== undefined && (!alert.alarm || repeats < 1 || repeats > MAX_REPEATS)) return null;
    return repeats ? `${alert.key}#${repeats}` : alert.key;
  };
  const turns = new Map(alerts.map((alert) => [alert.key, turnOf(alert)]));
  const fresh = [...turns.values()].filter((turn) => turn !== null);
  if (!fresh.length) return [];
  await db.delete(sentAlerts).where(lt(sentAlerts.sentAt, new Date(Date.now() - MEMORY_MS))).run();
  const mine = new Set((await db.insert(sentAlerts).values(fresh.map((key) => ({ key, sentAt: new Date() }))).onConflictDoNothing().returning({ key: sentAlerts.key }).all()).map((row) => row.key));
  return alerts.filter((alert) => mine.has(turns.get(alert.key) ?? ""));
}

/** Cherche ce qui mérite une notification et l'envoie aux comptes concernés. Une alarme revient tant que personne n'a réagi. */
export async function dispatchAlerts() {
  const delay = await getPaymentDelay();
  const found = (await Promise.all([paymentAlerts(delay), emailAlerts(delay), infoAlerts(), silentAlerts(), requestAlerts(), ticketAlerts()])).flat();
  // Les clients directs n'ont personne à prévenir : leurs alertes restent à envoyer, pour l'agence qui les reprendra.
  const direct = await getDb().select({ id: agencies.id }).from(agencies).where(eq(agencies.isInternal, true)).get();
  const alerts = await claim(found.filter((alert) => alert.agencyId === null || alert.agencyId !== direct?.id));
  if (!alerts.length) return;
  const seen = await readSeen(alerts);

  const receivers = await getDb().select({ device: pushDevices, role: users.role, agencyId: users.agencyId }).from(pushDevices)
    .innerJoin(users, eq(users.id, pushDevices.userId))
    .leftJoin(agencies, eq(agencies.id, users.agencyId))
    .where(and(eq(users.active, true), or(isNull(users.agencyId), eq(agencies.active, true)))).all();

  await Promise.all(receivers.map(async ({ device, role, agencyId }) => {
    const mine = alerts.filter((alert) => alert.agencyId === (role === "admin" ? null : agencyId) && !seen.has(alert.key));
    const { t } = createI18n(...localeOf(device.locale));
    const notices: Notice[] = mine.length > MAX_AT_ONCE
      ? [{ title: t("{count} alertes à traiter", { count: mine.length }), body: t("Ouvrez RdvVisa pour voir ce qui presse."), url: "/tableau-de-bord", tag: "resume", alarm: mine.some((alert) => alert.alarm) }]
      : mine.map(({ title, body, params, url, tag, alarm }) => ({ title: t(title, params), body: t(body, params), url, tag, alarm }));
    for (const notice of notices) await sendToDevices([device], () => notice, DAY_SECONDS);
  }));
}

/** Après une action : une panne de notification ne doit jamais la faire échouer. */
export const runAlerts = () => dispatchAlerts().catch((error: unknown) => console.error("[notifications]", error));

const localeOf = (stored: string) => {
  const locale = isLocale(stored) ? stored : DEFAULT_LOCALE;
  return [locale, messagesOf(locale)] as const;
};

/** Notification d'essai, sur tous les appareils du compte. */
export async function sendTest({ userId, role }: Pick<Viewer, "userId" | "role">) {
  const devices = await getDb().select().from(pushDevices).where(eq(pushDevices.userId, userId)).all();
  return sendToDevices(devices, (device) => {
    const { t } = createI18n(...localeOf(device.locale));
    return { title: t("Tout fonctionne"), body: t("Vos alertes RdvVisa arriveront ici."), url: "/reglages", tag: "essai", alarm: role === "agency" || undefined };
  }, 300);
}
