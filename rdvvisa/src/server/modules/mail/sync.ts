import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { ImapFlow } from "imapflow";
import { simpleParser, type AddressObject, type ParsedMail } from "mailparser";
import { getDb } from "@/server/db";
import { mailSettings } from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { decrypt, encrypt } from "@/server/secrets";
import { ingestEmail, type IncomingEmail, type IngestOutcome } from "./ingest";

const SETTINGS_ID = 1;
const FIRST_SYNC_DAYS = 60;
const INTERVAL_MS = 2 * 60_000;
const MAX_MESSAGE_BYTES = 10 * 1024 * 1024;

export type MailConnection = { host: string; port: number; secure: boolean; username: string; password: string };
export type SyncReport = Record<IngestOutcome, number>;

const readSettings = () => getDb().select().from(mailSettings).where(eq(mailSettings.id, SETTINGS_ID)).get();

/** Réglages affichables : jamais le mot de passe. */
export function getMailStatus() {
  const settings = readSettings();
  if (!settings) return null;
  const { host, port, secure, username, lastSyncAt, lastError } = settings;
  return { host, port, secure, username, lastSyncAt, lastError };
}

function connect({ host, port, secure, username, password }: MailConnection) {
  const client = new ImapFlow({
    host, port, secure, auth: { user: username, pass: password }, logger: false,
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 60_000,
    // Sans TLS direct, le chiffrement STARTTLS reste obligatoire hors de ce PC.
    doSTARTTLS: secure ? undefined : host === "127.0.0.1" ? false : true,
  });
  client.on("error", () => undefined); // L'erreur est déjà remontée par l'appel en cours.
  return client;
}

function readableError(error: unknown) {
  const { authenticationFailed, code } = error as { authenticationFailed?: boolean; code?: string };
  if (authenticationFailed) return "Connexion refusée : vérifiez l'adresse et le mot de passe d'application.";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "Serveur introuvable : vérifiez son nom et la connexion internet.";
  if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "CONNECT_TIMEOUT") return "Le serveur ne répond pas : vérifiez le nom et le port.";
  return "La boîte centrale n'a pas pu être lue.";
}

export async function saveMailConnection(connection: MailConnection) {
  const client = connect(connection);
  try {
    await client.connect();
    await client.logout();
  } catch (error) {
    client.close();
    throw new UserError(readableError(error));
  }
  const { password, ...rest } = connection;
  const values = { ...rest, passwordEncrypted: encrypt(password), lastError: null, uidValidity: null, lastUid: 0, lastSyncAt: null };
  getDb().insert(mailSettings).values({ id: SETTINGS_ID, ...values }).onConflictDoUpdate({ target: mailSettings.id, set: values }).run();
}

export function removeMailConnection() {
  getDb().delete(mailSettings).where(eq(mailSettings.id, SETTINGS_ID)).run();
}

const addressesOf = (field: AddressObject | AddressObject[] | undefined) =>
  [field ?? []].flat().flatMap((group) => group.value.map((entry) => entry.address ?? "")).filter(Boolean);

/** En-têtes où les messageries gardent l'adresse d'origine d'un email transféré. */
const FORWARD_HEADERS = ["delivered-to", "x-original-to", "x-forwarded-to", "x-forwarded-for", "resent-from", "envelope-to"];

export function toIncoming(mail: ParsedMail, centralAddress: string, fallbackDate: Date): IncomingEmail {
  const headerText = mail.headerLines.filter((line) => FORWARD_HEADERS.includes(line.key)).map((line) => line.line).join(" ");
  const traces = headerText.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? [];
  const sender = addressesOf(mail.from)[0] ?? "inconnu";
  const body = mail.text ?? "";
  return {
    messageId: mail.messageId ?? createHash("sha256").update(`${sender}|${mail.subject}|${mail.date?.toISOString()}|${body}`).digest("hex"),
    sender,
    recipients: [...addressesOf(mail.to), ...addressesOf(mail.cc), ...traces].filter((a) => a.toLowerCase() !== centralAddress.toLowerCase()),
    subject: mail.subject ?? "(sans objet)",
    body,
    receivedAt: mail.date ?? fallbackDate,
  };
}

async function readNewEmails(): Promise<SyncReport> {
  const settings = readSettings();
  if (!settings) throw new UserError("Aucune boîte centrale n'est connectée.");
  const report: SyncReport = { registered: 0, review: 0, skipped: 0, duplicate: 0 };
  const client = connect({ ...settings, password: decrypt(settings.passwordEncrypted) });
  const save = (values: Partial<typeof mailSettings.$inferInsert>) =>
    getDb().update(mailSettings).set(values).where(eq(mailSettings.id, SETTINGS_ID)).run();
  try {
    await client.connect();
    // Lecture seule : aucun email n'est supprimé, déplacé ou marqué comme lu.
    const box = await client.mailboxOpen("INBOX", { readOnly: true });
    const uidValidity = String(box.uidValidity);
    const resumes = uidValidity === settings.uidValidity && settings.lastUid > 0;
    const search = resumes ? { uid: `${settings.lastUid + 1}:*` } : { since: new Date(Date.now() - FIRST_SYNC_DAYS * 86_400_000) };
    const found = (await client.search(search, { uid: true })) || [];
    // « n:* » renvoie toujours le dernier message, même déjà lu.
    const uids = found.filter((uid) => !resumes || uid > settings.lastUid).sort((a, b) => a - b);
    for (const uid of uids) {
      const message = await client.fetchOne(String(uid), { source: { maxLength: MAX_MESSAGE_BYTES }, internalDate: true }, { uid: true });
      if (message && message.source) {
        const received = new Date(message.internalDate ?? Date.now());
        // Un email illisible est noté puis passé, sinon il bloquerait tous les suivants.
        const mail = await simpleParser(message.source).catch(() => null);
        if (mail) report[ingestEmail(toIncoming(mail, settings.username, received))]++;
        else console.error(`[mail] email ${uid} illisible, ignoré`);
      }
      save({ lastUid: uid, uidValidity });
    }
    save({ lastSyncAt: new Date(), lastError: null, uidValidity });
    await client.logout();
    return report;
  } catch (error) {
    client.close();
    const message = readableError(error);
    console.error("[mail]", error instanceof Error ? error.message : error);
    save({ lastError: message });
    throw new UserError(message);
  }
}

const state = globalThis as unknown as { rdvvisaSync?: Promise<SyncReport>; rdvvisaTimer?: NodeJS.Timeout };

/** Une seule lecture à la fois : un second appel attend la lecture en cours. */
export function syncMail() {
  return (state.rdvvisaSync ??= readNewEmails().finally(() => { state.rdvvisaSync = undefined; }));
}

/** Lit la boîte centrale toutes les deux minutes tant que le serveur tourne. */
export function startMailScheduler() {
  if (state.rdvvisaTimer) return;
  const tick = () => { if (readSettings()) syncMail().catch(() => undefined); };
  state.rdvvisaTimer = setInterval(tick, INTERVAL_MS);
  state.rdvvisaTimer.unref();
  tick();
}
