import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import webPush from "web-push";
import { createFormatters } from "@/i18n/format";
import { createI18n } from "@/i18n/translate";
import { addDays, today } from "@/lib/dates";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { agencies, pushDevices, pushKeys, sentAlerts, users } from "@/server/db/schema";
import { countDirect, moveDirectClients } from "@/server/modules/agencies/direct-clients";
import { listAppointments, setSlotPaid, slotsToPay } from "@/server/modules/appointments/service";
import { createClient, getClient } from "@/server/modules/clients/service";
import { getCounters } from "@/server/modules/dashboard/service";
import { ingestEmail } from "@/server/modules/mail/ingest";
import { addMailboxes, mailboxOptions } from "@/server/modules/mail/mailboxes";
import { setPaymentDelay } from "@/server/modules/preferences/service";
import { dispatchAlerts, markAlarmsSeen, pendingAlarms, sendTest } from "@/server/modules/push/alerts";
import { getPublicKey, isPushAddress, saveDevice } from "@/server/modules/push/service";
import { createTicket } from "@/server/modules/tickets/service";
import { makeAdmin, makeAgency, makeClient, makeEmail } from "./helpers";

type Sent = { to: string; title: string; body: string; url: string };
const sent: Sent[] = [];
const send = vi.spyOn(webPush, "sendNotification");

let admin: Viewer;
let a: Awaited<ReturnType<typeof makeAgency>>;
let b: Awaited<ReturnType<typeof makeAgency>>;
const day = addDays(today(), 20);
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
const assign = (agency: typeof a, reference: string, minutesAgo: number) => ingestEmail(makeEmail(
  agency.address, `Référence : ${reference}\nRendez-vous : ${createFormatters("fr").formatDate(day)} à 09:00`, { receivedAt: ago(minutesAgo) }));
const device = (userId: number, name: string, locale: "fr" | "en" | "ar" = "fr") =>
  saveDevice(userId, { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: "p".repeat(87), auth: "a".repeat(22), locale });
const userOf = async (name: string) => (await getDb().select().from(users).where(eq(users.email, `${name}@exemple.test`)).get())!.id;

beforeAll(async () => {
  admin = await makeAdmin();
  a = await makeAgency("alpha");
  b = await makeAgency("beta");
  await device(admin.userId, "admin");
  await device(await userOf("alpha"), "alpha", "en");
  await device(await userOf("beta"), "beta");
});

beforeEach(() => {
  sent.length = 0;
  send.mockReset().mockImplementation(async (subscription, payload) => {
    sent.push({ to: subscription.endpoint.split("/").at(-1)!, ...(JSON.parse(String(payload)) as Omit<Sent, "to">) });
    return { statusCode: 201, body: "", headers: {} };
  });
});

describe("paiement sous deux heures", () => {
  it("prévient une seule fois l'agence concernée, dans sa langue, et jamais l'administrateur", async () => {
    await makeClient(a.viewer, "Sami Alpha", { reference: "PAYA0001" });
    expect(await assign(a, "PAYA0001", 10)).toBe("registered");
    await Promise.all([dispatchAlerts(), dispatchAlerts()]);
    await dispatchAlerts();
    expect(sent.map(({ to }) => to).sort()).toEqual(["alpha"]);
    expect(sent[0]!.title).toMatch(/^Appointment to pay before/);
    expect(sent[0]!.body).toContain("Sami Alpha");
  });

  it("compte depuis la réception de l'email, presse à la fin puis signale le retard sans annuler", async () => {
    await makeClient(b.viewer, "Rim Beta", { reference: "PAYB0001" });
    await assign(b, "PAYB0001", 100);
    await dispatchAlerts();
    expect(sent.find(({ to }) => to === "beta")!.title).toMatch(/^Plus que (19|20) min/);
    await setPaymentDelay(60);
    await dispatchAlerts();
    expect(sent.at(-1)!.title).toBe("Délai de paiement dépassé");
    const [row] = await slotsToPay(b.viewer, 5);
    expect(row).toMatchObject({ client: "Rim Beta", status: "to_confirm" });
    await setPaymentDelay(120);
  });

  it("confirme le rendez-vous payé et refuse une autre agence", async () => {
    const [row] = await slotsToPay(b.viewer, 5);
    await expect(setSlotPaid(a.viewer, row!.id, true)).rejects.toThrow("introuvable");
    await setSlotPaid(b.viewer, row!.id, true);
    expect(await slotsToPay(b.viewer, 5)).toEqual([]);
    expect((await getCounters(b.viewer)).toPay).toBe(0);
    expect((await listAppointments(b.viewer, { view: "all" })).rows[0]).toMatchObject({ status: "confirmed" });
    expect((await listAppointments(admin, { view: "to_pay" })).total).toBe(1);
  });

  it("ne lance aucun délai pour un email ancien", async () => {
    await makeClient(b.viewer, "Omar Beta", { reference: "PAYB0002" });
    await assign(b, "PAYB0002", 5 * 24 * 60);
    await dispatchAlerts();
    expect(sent).toEqual([]);
    expect(await slotsToPay(b.viewer, 5)).toEqual([]);
  });

  it("prévient aussi pour un email à vérifier, puis pour un ticket, sans prévenir son auteur", async () => {
    await ingestEmail(makeEmail(a.address, "Votre rendez-vous est disponible."));
    await dispatchAlerts();
    expect(sent.map(({ to }) => to).sort()).toEqual(["alpha"]);
    expect(sent[0]!.url).toMatch(/^\/emails\/\d+$/);
    sent.length = 0;
    await createTicket(a.viewer, null, { subject: "Question", priority: "normal", body: "Bonjour" });
    await dispatchAlerts();
    await dispatchAlerts();
    expect(sent.map(({ to, body }) => [to, body])).toEqual([["admin", "Question"]]);
  });
});

describe("alarme", () => {
  const fr = createI18n("fr", null);
  const keys = async (viewer: Viewer) => (await pendingAlarms(viewer, fr)).map(({ key }) => key);
  const older = (minutes: number) => getDb().update(sentAlerts).set({ sentAt: ago(minutes) }).run();

  it("sonne pour l'agence concernée et se répète tant que personne n'a réagi", async () => {
    await setPaymentDelay(120);
    const alpha = await keys(a.viewer);
    expect(alpha).toHaveLength(2);
    expect(await keys(b.viewer)).toEqual([]);
    await dispatchAlerts();
    expect(sent).toEqual([]);
    await older(6);
    await dispatchAlerts();
    await dispatchAlerts();
    expect(sent.filter(({ to }) => to === "alpha")).toHaveLength(2);
    sent.length = 0;
    await older(50);
    await dispatchAlerts();
    expect(sent).toEqual([]);
  });

  it("ne sonne jamais chez l'administrateur, et personne d'autre ne l'arrête pour l'agence", async () => {
    const alpha = await keys(a.viewer);
    await markAlarmsSeen(b.viewer, alpha);
    expect(await keys(admin)).toEqual([]);
    await markAlarmsSeen(admin, alpha);
    expect(await keys(a.viewer)).toHaveLength(2);
    await getDb().delete(sentAlerts).run();
    await dispatchAlerts();
    expect(sent.filter(({ title }) => title !== "Nouveau message").map(({ to }) => to)).toEqual(["alpha", "alpha"]);
  });

  it("s'arrête avec « J'ai vu », puis sonne de nouveau à l'étape suivante", async () => {
    await markAlarmsSeen(a.viewer, await keys(a.viewer));
    expect(await keys(a.viewer)).toEqual([]);
    await setPaymentDelay(30);
    expect(await keys(a.viewer)).toEqual([expect.stringMatching(/^pay:\d+:soon$/)]);
    await setPaymentDelay(120);
  });
});

describe("clients directs", () => {
  it("garde leurs alertes pour l'agence qui les reprend, avec leurs rendez-vous et leurs boîtes", async () => {
    const internal = (await getDb().select().from(agencies).where(eq(agencies.isInternal, true)).get())!.id;
    await addMailboxes(internal, ["direct@exemple.test"]);
    const [box] = await mailboxOptions(admin, internal);
    const base = { phone: "", visaType: "", waitlistedOn: null, notes: "" };
    const shared = await createClient(admin, internal, { ...base, fullName: "Nour Direct", reference: "DIR0001", mailboxId: box!.id });
    const alone = await createClient(admin, internal, { ...base, fullName: "Seul Direct", reference: "DIR0002", mailboxId: null });
    await ingestEmail(makeEmail("direct@exemple.test", `Référence : DIR0001\nRendez-vous : ${createFormatters("fr").formatDate(day)} à 09:00`));
    await ingestEmail(makeEmail("direct@exemple.test", "Votre rendez-vous est disponible."));
    await dispatchAlerts();
    expect(sent).toEqual([]);
    expect(await countDirect()).toEqual({ clients: 2, mailboxes: 1, emails: 1 });

    await expect(moveDirectClients(internal)).rejects.toThrow("agence cliente");
    await expect(moveDirectClients(a.id, shared)).rejects.toThrow("partagée");
    expect(await moveDirectClients(b.id, alone)).toMatchObject({ moved: 1 });
    await expect(moveDirectClients(a.id, alone)).rejects.toThrow("introuvable");
    expect(await moveDirectClients(a.id)).toMatchObject({ name: "alpha", moved: 1 });
    expect(await countDirect()).toEqual({ clients: 0, mailboxes: 0, emails: 0 });
    expect((await getClient(a.viewer, shared))!.history).toHaveLength(1);
    expect(await getClient(b.viewer, alone)).not.toBeNull();
    await dispatchAlerts();
    expect(sent.map(({ to }) => to)).toEqual(["alpha", "alpha"]);
  });
});

describe("appareils", () => {
  it("n'écrit qu'aux services de notification connus", () => {
    expect(isPushAddress("https://web.push.apple.com/abc")).toBe(true);
    expect(isPushAddress("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    for (const address of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://fcm.googleapis.com.exemple.test/x", "https://fcm.googleapis.com:8080/x", "texte"]) {
      expect(isPushAddress(address)).toBe(false);
    }
  });

  it("oublie un appareil qui n'existe plus et ignore un compte désactivé", async () => {
    const beta = await userOf("beta");
    send.mockRejectedValue(new webPush.WebPushError("parti", 410, {}, "", ""));
    expect(await sendTest({ userId: beta, role: "agency" })).toBe(0);
    expect(await getDb().select().from(pushDevices).where(eq(pushDevices.userId, beta)).all()).toEqual([]);

    await device(beta, "beta");
    await getDb().update(users).set({ active: false }).where(eq(users.id, beta)).run();
    await createTicket(admin, b.id, { subject: "Info", priority: "normal", body: "Bonjour" });
    send.mockReset();
    await dispatchAlerts();
    expect(send).not.toHaveBeenCalled();
  });

  it("recrée ses clés si celle du serveur a changé", async () => {
    const before = await getPublicKey();
    expect(await getPublicKey()).toBe(before);
    await getDb().update(pushKeys).set({ privateKeyEncrypted: Buffer.alloc(60).toString("base64") }).run();
    expect(await getPublicKey()).not.toBe(before);
    expect(await getDb().select().from(pushDevices).all()).toEqual([]);
  });
});
