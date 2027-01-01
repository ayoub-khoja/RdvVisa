import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFormatters } from "@/i18n/format";
import { addDays, today } from "@/lib/dates";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { mailboxAccess } from "@/server/db/schema";
import { getClient } from "@/server/modules/clients/service";
import { getCounters } from "@/server/modules/dashboard/service";
import { addConnectedMailbox, connectMailbox, countConnected, disconnectMailbox, readAllMailboxes, readDueMailboxes, readMailbox } from "@/server/modules/mail/direct";
import { addMailboxes, deleteMailbox, listMailboxes, mailboxOptions } from "@/server/modules/mail/mailboxes";
import { listEmails } from "@/server/modules/mail/service";
import { makeAdmin, makeAgency, makeClient } from "./helpers";

/** Faux serveur de messagerie : des dossiers, des messages, un mot de passe. */
type Stored = { uid: number; raw: string; at: Date };
const server = { password: "abcdefghijklmnop", down: false, validity: 1n, folders: new Map<string, Stored[]>(), fetched: [] as number[], logins: 0 };

vi.mock("imapflow", () => ({
  ImapFlow: class {
    path = "";
    constructor(private options: { auth: { pass: string } }) {}
    on() {}
    close() {}
    async logout() {}
    async connect() {
      server.logins++;
      if (server.down) throw Object.assign(new Error("panne"), { code: "ETIMEDOUT" });
      if (this.options.auth.pass !== server.password) throw Object.assign(new Error("refus"), { authenticationFailed: true });
    }
    async list() { return [{ path: "INBOX" }, { path: "[Gmail]/Spam", specialUse: "\\Junk" }]; }
    async mailboxOpen(path: string, { readOnly }: { readOnly: boolean }) {
      if (!readOnly) throw new Error("écriture interdite");
      this.path = path;
      return { uidValidity: server.validity, uidNext: Math.max(0, ...this.messages().map(({ uid }) => uid)) + 1 };
    }
    messages() { return server.folders.get(this.path) ?? []; }
    async search(query: { uid?: string; since?: Date; or?: { text: string }[] }) {
      if (query.uid) return this.messages().filter(({ uid }, index, all) => uid >= Number(query.uid!.split(":")[0]) || index === all.length - 1).map(({ uid }) => uid);
      return this.messages().filter(({ at, raw }) => at >= query.since! && (!query.or || query.or.some(({ text }) => raw.toLowerCase().includes(text)))).map(({ uid }) => uid);
    }
    async fetchOne(uid: string) {
      server.fetched.push(Number(uid));
      const found = this.messages().find((message) => message.uid === Number(uid))!;
      return { source: Buffer.from(found.raw), internalDate: found.at };
    }
  },
}));

const day = addDays(today(), 20);
const written = createFormatters("fr").formatDate(day);
let next = 1;
function put(folder: string, subject: string, body: string, { from = "no-reply@tlscontact.com", dmarc = "pass", at = new Date() } = {}) {
  const uid = next++;
  const raw = `Authentication-Results: mx.google.com; dmarc=${dmarc}\r\nFrom: ${from}\r\nTo: x@gmail.com\r\nSubject: ${subject}\r\nMessage-ID: <${uid}@test>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${body}`;
  server.folders.set(folder, [...(server.folders.get(folder) ?? []), { uid, raw, at }]);
  return uid;
}

let admin: Viewer;
let a: Awaited<ReturnType<typeof makeAgency>>;
let b: Awaited<ReturnType<typeof makeAgency>>;
let box: number;
const access = async () => (await getDb().select().from(mailboxAccess).where(eq(mailboxAccess.mailboxId, box)).get())!;
const set = (values: Partial<typeof mailboxAccess.$inferInsert>) => getDb().update(mailboxAccess).set(values).where(eq(mailboxAccess.mailboxId, box)).run();

beforeAll(async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  admin = await makeAdmin();
  a = await makeAgency("alpha");
  b = await makeAgency("beta");
  await addMailboxes(a.id, ["visa@gmail.com", "visa@hotmail.com"]);
  box = (await mailboxOptions(a.viewer)).find(({ address }) => address === "visa@gmail.com")!.id;
});
beforeEach(() => { server.fetched = []; server.down = false; });

describe("connexion directe d'une boîte", () => {
  it("refuse un mauvais mot de passe sans rien enregistrer, et explique le cas de Microsoft", async () => {
    await expect(connectMailbox(admin, box, { host: "", port: 993, password: "faux" })).rejects.toThrow("Connexion refusée");
    expect(await access()).toBeUndefined();
    const other = (await mailboxOptions(a.viewer)).find(({ address }) => address === "visa@hotmail.com")!.id;
    await expect(connectMailbox(admin, other, { host: "", port: 993, password: "x" })).rejects.toThrow("Microsoft");
    await expect(connectMailbox(admin, a.mailboxId, { host: "", port: 993, password: "x" })).rejects.toThrow("serveur IMAP");
  });

  it("accepte le mot de passe copié chez Google et le garde chiffré", async () => {
    await connectMailbox(admin, box, { host: "", port: 993, password: "abcd efgh ijkl mnop" });
    expect(await access()).toMatchObject({ host: "imap.gmail.com" });
    expect((await access()).passwordEncrypted).not.toContain("abcd");
  });

  it("trie les anciens emails, puis lit seulement les nouveaux", async () => {
    const client = await makeClient(a.viewer, "Sami Trabelsi", { reference: "DIR0001", mailboxId: box });
    const old = new Date(Date.now() - 10 * 86_400_000);
    put("INBOX", "Facture", "privé", { from: "ami@exemple.test", at: old });
    const wanted = put("INBOX", "Votre rendez-vous TLScontact", `Référence : DIR0001\nRendez-vous : ${written} à 09:00`, { at: old });
    const recent = put("INBOX", "Bonjour", "privé", { from: "ami@exemple.test" });
    expect(await readMailbox(box)).toMatchObject({ registered: 1, skipped: 1 });
    expect(server.fetched).toEqual([wanted, recent]);
    expect((await getClient(a.viewer, client))!.history[0]).toMatchObject({ date: day });
    expect((await listEmails(a.viewer, {})).total).toBe(1);
    expect((await listEmails(admin, {})).total).toBe(0);

    server.fetched = [];
    expect(await readMailbox(box)).toMatchObject({ registered: 0 });
    expect(server.fetched).toEqual([]);
    const code = put("INBOX", "Your verification code", "Your TLScontact code: 123456");
    expect(await readMailbox(box)).toMatchObject({ info: 1 });
    expect(server.fetched).toEqual([code]);
  });

  it("lit aussi les indésirables, sans croire un expéditeur non vérifié", async () => {
    const text = `Référence : DIR0001\nRendez-vous : ${createFormatters("fr").formatDate(addDays(day, 3))} à 10:00`;
    put("[Gmail]/Spam", "Votre rendez-vous TLScontact", text, { dmarc: "none" });
    expect(await readMailbox(box)).toMatchObject({ review: 1, registered: 0 });
    put("[Gmail]/Spam", "Votre rendez-vous TLScontact", text);
    expect(await readMailbox(box)).toMatchObject({ registered: 1 });
  });

  it("ne lance pas deux lectures en même temps et attend son tour", async () => {
    server.logins = 0;
    await readDueMailboxes();
    expect(server.logins).toBe(0);
    await set({ nextReadAt: new Date(0) });
    await Promise.all([readDueMailboxes(), readDueMailboxes()]);
    expect(server.logins).toBe(1);
  });

  it("prévient quand la boîte ne répond plus, et reprend sans rien perdre", async () => {
    server.down = true;
    await readMailbox(box);
    expect((await getCounters(a.viewer)).silentBoxes).toBe(0); // Une coupure courte ne dérange personne.
    await set({ failedSince: new Date(Date.now() - 11 * 60_000) });
    expect((await getCounters(admin)).silentBoxes).toBe(0);
    expect((await getCounters(a.viewer)).silentBoxes).toBe(1);
    expect((await getCounters(b.viewer)).silentBoxes).toBe(0);
    const missed = put("INBOX", "Activation de votre compte TLScontact", "code 777888");
    server.down = false;
    expect(await readMailbox(box)).toMatchObject({ info: 1 });
    expect(server.fetched).toEqual([missed]);
    expect(await access()).toMatchObject({ failedSince: null, lastError: null });
  });

  it("espace les essais quand le mot de passe est refusé", async () => {
    server.password = "autre";
    await readMailbox(box);
    expect((await getCounters(a.viewer)).silentBoxes).toBe(1);
    expect((await access()).nextReadAt.getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);
    await connectMailbox(admin, box, { host: "", port: 993, password: "autre" });
    expect((await getCounters(a.viewer)).silentBoxes).toBe(0);
    expect(Object.keys((await access()).positions)).toEqual(["INBOX", "[Gmail]/Spam"]);
  });

  it("laisse une agence connecter ses boîtes, et seulement les siennes", async () => {
    const good = { host: "", port: 993, password: "autre" };
    if (b.viewer.role !== "agency") throw new Error("agence attendue");
    await expect(connectMailbox(b.viewer, box, good)).rejects.toThrow("introuvable");
    await expect(disconnectMailbox(b.viewer, box)).rejects.toThrow("introuvable");
    await expect(deleteMailbox(b.viewer, a.mailboxId)).rejects.toThrow("introuvable");
    expect((await listMailboxes(b.viewer)).map(({ address }) => address)).toEqual([b.address]);

    // Une adresse sans le bon mot de passe n'est pas enregistrée, ni celle d'une autre agence.
    await expect(addConnectedMailbox(b.viewer, "beta@gmail.com", { ...good, password: "faux" })).rejects.toThrow("refusée");
    await expect(addConnectedMailbox(b.viewer, "visa@gmail.com", good)).rejects.toThrow("ailleurs");
    await expect(addConnectedMailbox(b.viewer, "x@mail.rdvvisa.app", good)).rejects.toThrow("déjà seules");
    expect(await listMailboxes(b.viewer)).toHaveLength(1);

    const own = await addConnectedMailbox(b.viewer, "beta@gmail.com", good);
    expect(await countConnected(b.viewer)).toBe(1);
    expect(await countConnected(admin)).toBe(2);
    server.logins = 0;
    await readAllMailboxes(b.viewer);
    expect(server.logins).toBe(1);
    await disconnectMailbox(b.viewer, own);
    expect(await countConnected(b.viewer)).toBe(0);
    expect(await countConnected(a.viewer)).toBe(1);
  });

  it("refuse à une agence un serveur interne ou sans chiffrement", async () => {
    for (const [host, port] of [["127.0.0.1", 993], ["169.254.169.254", 993], ["localhost", 993], ["db.internal", 993], ["[::1]", 993], ["imap.exemple.com", 143]] as const) {
      await expect(connectMailbox(a.viewer, box, { host, port, password: "autre" })).rejects.toThrow("Serveur non accepté");
    }
    await connectMailbox(a.viewer, box, { host: "imap.exemple.com", port: 993, password: "autre" });
  });
});
