import "server-only";
import { createHash } from "node:crypto";
import { and, asc, count, eq, inArray, isNull, lt, lte, or } from "drizzle-orm";
import { ImapFlow, type SearchObject } from "imapflow";
import { simpleParser, type ParsedMail } from "mailparser";
import type { Message } from "@/i18n/translate";
import { CLIENT_MAIL_DOMAIN } from "@/lib/constants";
import { scopeTo, type Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { mailboxAccess, mailboxes } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { decrypt, encrypt } from "@/server/secrets";
import { getOwnedMailbox } from "./mailboxes";
import { ingestEmail, type IncomingEmail, type IngestOutcome } from "./ingest";
import { withAccountLink } from "./parser";

/** Lecture directe des boîtes existantes (Gmail et autres), sans rien y modifier. */
const FIRST_READ_DAYS = 60;
export const INTERVAL_MS = 2 * 60_000;
/** Un peu moins que l'intervalle : chaque passage trouve la boîte prête. */
const PAUSE_MS = INTERVAL_MS - 15_000;
/** Après un refus, insister ferait bloquer la boîte. */
const REFUSED_PAUSE_MS = 30 * 60_000;
const LOCK_MS = 90_000;
/** Un passage dure moins que la limite de Vercel (60 s) : plus de départ après 15 s, et 20 s au plus par boîte. */
const START_MS = 15_000;
const READ_MS = 20_000;
const AT_ONCE = 6;
/** Le texte vient avant les pièces jointes : le début d'un gros message suffit. */
const MAX_MESSAGE_BYTES = 2 * 1024 * 1024;

export type ReadReport = Record<IngestOutcome, number>;
type Access = typeof mailboxAccess.$inferSelect;
type Login = { host: string; port: number; username: string; password: string };

const KNOWN_HOSTS: Record<string, string> = {
  "gmail.com": "imap.gmail.com", "googlemail.com": "imap.gmail.com", "yahoo.com": "imap.mail.yahoo.com", "yahoo.fr": "imap.mail.yahoo.com",
  "icloud.com": "imap.mail.me.com", "me.com": "imap.mail.me.com",
};
/** Microsoft n'accepte plus de mot de passe pour lire ces boîtes. */
const MICROSOFT = /^(outlook|hotmail|live|msn)\./;
/** Un nom de domaine complet, terminé par des lettres : ni adresse IP, ni nom réservé aux réseaux internes. */
const PUBLIC_HOST = /^(?=.{4,253}$)(?!.*\.(?:local|internal|localhost|lan|home|corp)$)(?:[a-z0-9-]+\.)+[a-z]{2,}$/;

const inMs = (ms: number) => new Date(Date.now() + ms);
const byId = (id: number) => eq(mailboxAccess.mailboxId, id);

/** Boîtes connectées que cette personne peut voir. */
const visibleTo = (viewer: Viewer) => inArray(mailboxAccess.mailboxId, getDb().select({ id: mailboxes.id }).from(mailboxes).where(scopeTo(viewer, mailboxes.agencyId)));

export const countConnected = async (viewer: Viewer) => (await getDb().select({ value: count() }).from(mailboxAccess).where(visibleTo(viewer)).get())?.value ?? 0;

function connect({ host, port, username, password }: Login) {
  const secure = port !== 143;
  const client = new ImapFlow({
    host, port, secure, auth: { user: username, pass: password }, logger: false,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 30_000,
    // Sans TLS direct, le chiffrement STARTTLS reste obligatoire hors de ce PC.
    doSTARTTLS: secure ? undefined : host === "127.0.0.1" ? false : true,
  });
  client.on("error", () => undefined); // L'erreur est déjà remontée par l'appel en cours.
  return client;
}

const isRefused = (error: unknown) => (error as { authenticationFailed?: boolean }).authenticationFailed === true;

function readableError(error: unknown): Message {
  const { code } = error as { code?: string };
  if (isRefused(error)) return "Connexion refusée : vérifiez l'adresse et le mot de passe d'application.";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "Serveur introuvable : vérifiez son nom et la connexion internet.";
  if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "CONNECT_TIMEOUT") return "Le serveur ne répond pas : vérifiez le nom et le port.";
  return "La boîte n'a pas pu être lue.";
}

type AccessInput = { host: string; port: number; password: string };

/** Ouvre la boîte une première fois : un accès faux n'est jamais enregistré. */
async function checkAccess(viewer: Viewer, address: string, input: AccessInput) {
  const domain = address.split("@")[1]!;
  if (domain === CLIENT_MAIL_DOMAIN) throw new UserError("Les adresses RdvVisa des clients arrivent déjà seules.");
  if (!input.host && MICROSOFT.test(domain)) throw new UserError("Microsoft ne permet plus cette connexion pour Outlook et Hotmail. Transférez plutôt ces emails vers l'adresse RdvVisa du client.");
  const host = (input.host || KNOWN_HOSTS[domain] || "").toLowerCase();
  if (!host) throw new UserError("Indiquez le serveur IMAP de cette messagerie.");
  // Une agence choisit le serveur : seulement un nom public, en connexion chiffrée, jamais une machine interne.
  if (viewer.role === "agency" && (input.port !== 993 || !PUBLIC_HOST.test(host))) throw new UserError("Serveur non accepté : utilisez son nom complet et le port 993.");
  // Google affiche son mot de passe d'application en quatre groupes séparés par des espaces.
  const password = host === "imap.gmail.com" ? input.password.replace(/\s/g, "") : input.password;
  const client = connect({ host, port: input.port, username: address, password });
  try {
    await client.connect();
    await client.logout();
  } catch (error) {
    client.close();
    throw new UserError(readableError(error));
  }
  return { host, port: input.port, passwordEncrypted: encrypt(password), lastError: null, refused: false, failedSince: null, nextReadAt: new Date(), lockedUntil: null };
}

/** Reconnecter une boîte reprend la lecture où elle s'était arrêtée. */
export async function connectMailbox(viewer: Viewer, id: number, input: AccessInput) {
  const db = getDb();
  const box = await getOwnedMailbox(db, viewer, id);
  const values = await checkAccess(viewer, box.address, input);
  await db.insert(mailboxAccess).values({ mailboxId: id, positions: {}, ...values }).onConflictDoUpdate({ target: mailboxAccess.mailboxId, set: values }).run();
}

/** Ajoute et connecte une boîte en une fois. Le mot de passe prouve que l'adresse est bien à cette agence. */
export async function addConnectedMailbox(viewer: Extract<Viewer, { role: "agency" }>, address: string, input: AccessInput) {
  const values = await checkAccess(viewer, address, input);
  return getDb().transaction(async (tx) => {
    await tx.insert(mailboxes).values({ agencyId: viewer.agencyId, address }).onConflictDoNothing().run();
    const box = await tx.select({ id: mailboxes.id, agencyId: mailboxes.agencyId }).from(mailboxes).where(eq(mailboxes.address, address)).get();
    if (box?.agencyId !== viewer.agencyId) throw new UserError("Cette boîte est déjà enregistrée ailleurs. Écrivez à l'administrateur avec un ticket.");
    await tx.insert(mailboxAccess).values({ mailboxId: box.id, positions: {}, ...values }).onConflictDoUpdate({ target: mailboxAccess.mailboxId, set: values }).run();
    return box.id;
  });
}

export async function disconnectMailbox(viewer: Viewer, id: number) {
  const db = getDb();
  await getOwnedMailbox(db, viewer, id);
  await db.delete(mailboxAccess).where(byId(id)).run();
}

/** Le serveur de la boîte note lui-même, tout en haut, si l'expéditeur affiché est vrai. */
function isForged(mail: ParsedMail, isJunk: boolean) {
  const verdict = mail.headerLines.find((line) => line.key === "authentication-results")?.line ?? "";
  return /\bdmarc=fail\b/i.test(verdict) || (isJunk && !/\bdmarc=pass\b/i.test(verdict));
}

export function toIncoming(mail: ParsedMail, box: { id: number; address: string }, fallbackDate: Date, isJunk = false): IncomingEmail {
  const sender = mail.from?.value[0]?.address ?? "inconnu";
  const body = mail.text ?? "";
  return {
    messageId: mail.messageId ?? createHash("sha256").update(`${sender}|${mail.subject}|${mail.date?.toISOString()}|${body}`).digest("hex"),
    mailboxId: box.id, sender, recipients: [box.address], subject: mail.subject ?? "(sans objet)", body: withAccountLink(body, mail.html || ""),
    // L'heure d'arrivée, et non celle que l'expéditeur a écrite : c'est elle qui lance le délai de paiement.
    receivedAt: fallbackDate, forged: isForged(mail, isJunk),
  };
}

async function readFolder(client: ImapFlow, folder: { path: string; isJunk: boolean }, box: { id: number; address: string }, access: Access, report: ReadReport, stopAt: number) {
  // Lecture seule : aucun email n'est supprimé, déplacé ou marqué comme lu.
  const opened = await client.mailboxOpen(folder.path, { readOnly: true });
  const validity = String(opened.uidValidity);
  const known = access.positions[folder.path];
  const last = known?.[0] === validity ? known[1] : null;
  const find = async (query: SearchObject) => (await client.search(query, { uid: true })) || [];
  let uids: number[];
  if (last !== null) {
    // « n:* » renvoie toujours le dernier message, même déjà lu.
    uids = (await find({ uid: `${last + 1}:*` })).filter((uid) => uid > last);
  } else {
    // Première lecture : les anciens emails sont triés par le serveur. Ceux du jour sont tous lus, car la recherche peut avoir du retard.
    const since = inMs(-FIRST_READ_DAYS * 86_400_000);
    uids = [...await find({ since, or: [{ text: "tlscontact" }, { text: "tls contact" }] }), ...await find({ since: inMs(-86_400_000) })];
  }
  const save = async (uid: number) => {
    access.positions = { ...access.positions, [folder.path]: [validity, uid] };
    await getDb().update(mailboxAccess).set({ positions: access.positions }).where(byId(box.id)).run();
  };
  for (const uid of [...new Set(uids)].sort((a, b) => a - b)) {
    if (Date.now() > stopAt) return;
    const message = await client.fetchOne(String(uid), { source: { maxLength: MAX_MESSAGE_BYTES }, internalDate: true }, { uid: true });
    if (message && message.source) {
      // Un email illisible est noté puis passé, sinon il bloquerait tous les suivants.
      const mail = await simpleParser(message.source).catch(() => null);
      if (mail) report[await ingestEmail(toIncoming(mail, box, new Date(message.internalDate ?? Date.now()), folder.isJunk))]++;
      else console.error(`[mail] boîte ${box.id}, email ${uid} illisible, ignoré`);
    }
    await save(uid);
  }
  // Dossier vide ou sans email utile : la prochaine lecture part quand même d'ici.
  if (last === null) await save(Math.max(opened.uidNext - 1, 0));
}

/** Lit une boîte. Renvoie null si elle n'est pas connectée ou si une autre lecture est en cours. */
export async function readMailbox(id: number): Promise<ReadReport | null> {
  const db = getDb();
  const now = new Date();
  // Prend le tour de lecture en une seule requête : deux serveurs ne peuvent pas l'obtenir ensemble.
  const access = await db.update(mailboxAccess).set({ lockedUntil: inMs(LOCK_MS), nextReadAt: inMs(PAUSE_MS) })
    .where(and(byId(id), or(isNull(mailboxAccess.lockedUntil), lt(mailboxAccess.lockedUntil, now)))).returning().get();
  const box = access && await db.select({ id: mailboxes.id, address: mailboxes.address }).from(mailboxes).where(eq(mailboxes.id, id)).get();
  if (!access || !box) return null;

  const report: ReadReport = { registered: 0, review: 0, info: 0, skipped: 0, duplicate: 0 };
  const save = (values: Partial<typeof mailboxAccess.$inferInsert>) => db.update(mailboxAccess).set({ ...values, lockedUntil: null }).where(byId(id)).run();
  let client: ImapFlow | null = null;
  try {
    client = connect({ host: access.host, port: access.port, username: box.address, password: decrypt(access.passwordEncrypted) });
    const stopAt = Date.now() + READ_MS;
    await client.connect();
    // Un email de TLScontact peut être classé en indésirable par erreur.
    const junk = (await client.list()).find((folder) => folder.specialUse === "\\Junk");
    for (const folder of [{ path: "INBOX", isJunk: false }, ...(junk ? [{ path: junk.path, isJunk: true }] : [])]) await readFolder(client, folder, box, access, report, stopAt);
    await client.logout();
    await save({ lastReadAt: new Date(), lastError: null, refused: false, failedSince: null });
    return report;
  } catch (error) {
    client?.close();
    const refused = isRefused(error);
    console.error(`[mail] boîte ${id}`, error instanceof Error ? error.message : error);
    await save({ lastError: readableError(error), refused, failedSince: access.failedSince ?? now, nextReadAt: inMs(refused ? REFUSED_PAUSE_MS : PAUSE_MS) });
    return report;
  }
}

/** Lit les boîtes dont c'est le tour, la plus en retard d'abord, quelques-unes à la fois. Sans `viewer` : celles de tout le monde. */
export async function readDueMailboxes(viewer?: Viewer) {
  const stopAt = Date.now() + START_MS;
  const due = await getDb().select({ id: mailboxAccess.mailboxId }).from(mailboxAccess)
    .where(and(lte(mailboxAccess.nextReadAt, new Date()), viewer && visibleTo(viewer))).orderBy(asc(mailboxAccess.nextReadAt)).all();
  const total: ReadReport = { registered: 0, review: 0, info: 0, skipped: 0, duplicate: 0 };
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = due.shift(); next && Date.now() < stopAt; next = due.shift()) {
      const report = await readMailbox(next.id);
      for (const key of Object.keys(total) as IngestOutcome[]) total[key] += report?.[key] ?? 0;
    }
  }));
  return total;
}

/** Lecture demandée à la main : toutes ses boîtes, sauf celles dont le mot de passe est refusé. */
export async function readAllMailboxes(viewer: Viewer) {
  await getDb().update(mailboxAccess).set({ nextReadAt: new Date() }).where(and(eq(mailboxAccess.refused, false), visibleTo(viewer))).run();
  return readDueMailboxes(viewer);
}
