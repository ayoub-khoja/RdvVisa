import { createHmac, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFormatters } from "@/i18n/format";
import { addDays, today } from "@/lib/dates";
import { POST } from "@/app/api/emails/reception/route";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { emails } from "@/server/db/schema";
import { getCounters } from "@/server/modules/dashboard/service";
import { setSlotPaid, slotsToPay } from "@/server/modules/appointments/service";
import { getClient, listClients } from "@/server/modules/clients/service";
import { createClientAddress, getClientAddress } from "@/server/modules/mail/addresses";
import { ingestEmail } from "@/server/modules/mail/ingest";
import { listMailboxes, mailboxOptions } from "@/server/modules/mail/mailboxes";
import { findAccountLink, findCode, isAccountEmail, withAccountLink } from "@/server/modules/mail/parser";
import { catchUp, checkReception, isSignedByResend, takeEmail } from "@/server/modules/mail/reception";
import { clientEmails, freshAccountEmails, getEmail } from "@/server/modules/mail/service";
import { pendingAlarms } from "@/server/modules/push/alerts";
import { createI18n } from "@/i18n/translate";
import { makeAdmin, makeAgency, makeClient, makeEmail } from "./helpers";

vi.mock("next/server", () => ({ after: () => undefined }));

const SECRET = `whsec_${Buffer.from("cle-de-test-pour-la-signature").toString("base64")}`;
const store = new Map<string, Record<string, unknown>>();
const calls: string[] = [];
let domain: Record<string, unknown> | null = null;
let down = false;

let admin: Viewer;
let a: Awaited<ReturnType<typeof makeAgency>>;
let b: Awaited<ReturnType<typeof makeAgency>>;
let client: number;
let address: string;
const day = addDays(today(), 20);
const written = createFormatters("fr").formatDate(day);

/** Dépose un email chez le faux Resend et renvoie son identifiant. */
function deliver(to: string, subject: string, text: string | null, input: Record<string, unknown> = {}) {
  const id = randomUUID();
  store.set(id, {
    id, from: "TLScontact <no-reply@tlscontact.com>", to: [to], cc: [], received_for: [], subject, text, html: null,
    message_id: `<${id}@tls>`, created_at: new Date().toISOString(), authentication: { spf: "pass", dkim: "pass", dmarc: "pass" }, ...input,
  });
  return id;
}

function signed(body: string, { secret = SECRET, at = Math.floor(Date.now() / 1000) } = {}) {
  const signature = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`msg_1.${at}.${body}`).digest("base64");
  return new Request("https://site.test/api/emails/reception", { method: "POST", body, headers: { "svix-id": "msg_1", "svix-timestamp": String(at), "svix-signature": `v1,${signature}` } });
}
const notice = (id: string) => JSON.stringify({ type: "email.received", data: { email_id: id } });

beforeAll(async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test_0123456789");
  vi.stubEnv("RESEND_WEBHOOK_SECRET", SECRET);
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    if (down) return new Response("", { status: 500 });
    const { pathname } = new URL(url);
    if (pathname === "/domains") return Response.json({ data: domain ? [domain] : [] });
    if (pathname === "/emails/receiving") return Response.json({ has_more: false, data: [...store.keys()].map((id) => ({ id })) });
    const mail = store.get(pathname.split("/").at(-1)!);
    return mail ? Response.json(mail) : new Response("", { status: 404 });
  });
  admin = await makeAdmin();
  a = await makeAgency("alpha");
  b = await makeAgency("beta");
  client = await makeClient(a.viewer, "Mohamed Ben Salah", { reference: "TUNA0001" });
  address = await createClientAddress(a.viewer, client);
});

beforeEach(() => { calls.length = 0; down = false; });

describe("adresse d'un client", () => {
  it("est lisible, tirée au hasard, unique et réservée à son agence", async () => {
    expect(address).toMatch(/^mohamed\.[a-z2-9]{8}@mail\.rdvvisa\.app$/);
    await expect(createClientAddress(a.viewer, client)).rejects.toThrow("déjà son adresse");
    await expect(createClientAddress(b.viewer, client)).rejects.toThrow("introuvable");
    expect(await getClientAddress(b.viewer, client)).toBeUndefined();
    expect(await createClientAddress(a.viewer, await makeClient(a.viewer, "محمد علي"))).toMatch(/^client\./);
  });

  it("ne se mélange pas aux boîtes partagées", async () => {
    expect((await listMailboxes(admin)).map((box) => box.address)).not.toContain(address);
    expect((await mailboxOptions(a.viewer)).map((box) => box.address)).toEqual([a.address]);
  });
});

describe("agence autonome", () => {
  it("fait tout le parcours seule, sans que l'autre agence ne voie rien", async () => {
    const fr = createI18n("fr", null);
    const mine = await makeClient(b.viewer, "Leila Autonome");
    const own = await createClientAddress(b.viewer, mine);
    const before = { counters: await getCounters(a.viewer), alarms: await pendingAlarms(a.viewer, fr) };
    await takeEmail(deliver(own, "Votre code TLScontact", "Votre code de vérification TLScontact : 771122"));
    await takeEmail(deliver(own, "Votre rendez-vous", `Rendez-vous : ${written} à 11:30`));

    expect((await listClients(b.viewer, {})).rows[0]).toMatchObject({ id: mine, address: own });
    expect((await clientEmails(b.viewer, mine, 5)).map((mail) => mail.code)).toContain("771122");
    expect(await pendingAlarms(b.viewer, fr)).toHaveLength(1);
    const [slot] = await slotsToPay(b.viewer, 5);
    expect(slot).toMatchObject({ clientId: mine, time: "11:30" });

    expect(await getCounters(a.viewer)).toEqual(before.counters);
    expect(await pendingAlarms(a.viewer, fr)).toEqual(before.alarms);
    expect((await listClients(a.viewer, { q: "Autonome" })).total).toBe(0);
    expect((await slotsToPay(a.viewer, 50)).some((row) => row.clientId === mine)).toBe(false);
    await expect(clientEmails(a.viewer, mine, 5)).rejects.toThrow("introuvable");
    await expect(setSlotPaid(a.viewer, slot!.id, true)).rejects.toThrow("introuvable");

    await setSlotPaid(b.viewer, slot!.id, true);
    expect(await pendingAlarms(b.viewer, fr)).toEqual([]);
    expect((await getClient(b.viewer, mine))!.history[0]).toMatchObject({ status: "confirmed" });
    expect((await getClient(admin, mine))!.agency).toBe("beta");
  });
});

describe("réception par Resend", () => {
  it("vérifie la signature avec l'exemple officiel de Svix, et refuse le reste", () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1614265330_000);
    const body = '{"test": 2432232314}';
    const headers = (signature: string) => new Headers({ "svix-id": "msg_p5jXN8AQM9LWM0D4loKWxJek", "svix-timestamp": "1614265330", "svix-signature": signature });
    const official = "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=";
    const secret = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
    expect(isSignedByResend(headers(`v1,AAAA ${official}`), body, secret)).toBe(true);
    expect(isSignedByResend(headers(official), `${body} `, secret)).toBe(false);
    expect(isSignedByResend(new Headers(), body, secret)).toBe(false);
    now.mockReturnValue(1614265330_000 + 301_000);
    expect(isSignedByResend(headers(official), body, secret)).toBe(false);
    now.mockRestore();
  });

  it("n'interroge jamais Resend pour un avis non signé", async () => {
    const id = deliver(address, "Bonjour", "x");
    expect((await POST(signed(notice(id), { secret: `whsec_${Buffer.from("autre").toString("base64")}` }))).status).toBe(401);
    expect(calls).toEqual([]);
    store.delete(id);
  });

  it("enregistre le rendez-vous du bon client, même sans nom ni référence", async () => {
    const id = deliver(address, "Votre rendez-vous", `Rendez-vous : ${written} à 09:00`);
    expect((await POST(signed(notice(id)))).status).toBe(200);
    expect((await getClient(a.viewer, client))!.history[0]).toMatchObject({ date: day, time: "09:00" });
    expect(await takeEmail(id)).toBe("duplicate");
  });

  it("montre un code dans la fiche, sans alarme", async () => {
    const before = (await pendingAlarms(a.viewer, createI18n("fr", null))).length;
    const latest = (await getCounters(a.viewer)).latestEmail;
    const id = deliver(address, "Activation de votre compte TLScontact", null, { html: '<p>Votre code de vérification :</p><h1>482913</h1><a href="https://tlscontact.com/ok?x=1">Activer</a>' });
    expect(await takeEmail(id)).toBe("info");
    const [mail] = await clientEmails(a.viewer, client, 5);
    expect(mail).toMatchObject({ status: "info", code: "482913" });
    const full = await getEmail(a.viewer, mail!.id);
    expect(full!.email.body).toContain("https://tlscontact.com/ok?x=1");
    expect(full!.owner).toBe("Mohamed Ben Salah");
    expect(await getEmail(b.viewer, mail!.id)).toBeNull();
    expect((await pendingAlarms(a.viewer, createI18n("fr", null))).length).toBe(before);
    expect((await getCounters(a.viewer)).latestEmail).toBeGreaterThan(latest);
    expect((await freshAccountEmails(a.viewer))[0]).toMatchObject({ client: "Mohamed Ben Salah", code: "482913" });
    expect((await freshAccountEmails(b.viewer)).map(({ id }) => id)).not.toContain(mail!.id);
    expect(await freshAccountEmails(admin)).toEqual([]);
  });

  it("sonne quand un email de rendez-vous n'est pas compris", async () => {
    expect(await takeEmail(deliver(address, "Votre rendez-vous TLScontact", "Connectez-vous pour voir la date."))).toBe("review");
    expect((await pendingAlarms(a.viewer, createI18n("fr", null))).some((alarm) => alarm.title.includes("à vérifier"))).toBe(true);
  });

  it("fait taire un ancien email d'activation resté à vérifier", async () => {
    const before = await pendingAlarms(a.viewer, createI18n("fr", null));
    await takeEmail(deliver(address, "Activation de votre compte TLScontact", "Cliquez sur le lien."));
    const [mail] = await clientEmails(a.viewer, client, 1);
    await getDb().update(emails).set({ status: "review", reason: "no_date" }).where(eq(emails.id, mail!.id)).run();
    expect(await pendingAlarms(a.viewer, createI18n("fr", null))).toEqual(before);
    expect((await getEmail(a.viewer, mail!.id))!.email).toMatchObject({ status: "info", reason: null });
  });

  it("ne croit ni un faux TLScontact ni un email qui cite un autre dossier", async () => {
    const other = await makeClient(a.viewer, "Salma Trabelsi", { reference: "TUNA0002" });
    const text = `Rendez-vous : ${written} à 10:00`;
    expect(await takeEmail(deliver(address, "Votre rendez-vous TLScontact", text, { authentication: { dmarc: "fail" } }))).toBe("review");
    const cited = deliver(address, "Votre rendez-vous", `Référence : TUNA0002\n${text}`);
    expect(await takeEmail(cited)).toBe("review");
    const [mail] = await clientEmails(a.viewer, client, 1);
    expect((await getEmail(a.viewer, mail!.id))!.suggestedIds).toEqual([client, other]);
    expect((await getClient(a.viewer, other))!.history).toEqual([]);
  });

  it("reconnaît un email France-Visas et ne sonne jamais, même s'il parle de rendez-vous et de TLScontact", async () => {
    const before = (await pendingAlarms(a.viewer, createI18n("fr", null))).length;
    const link = "https://connect.france-visas.gouv.fr/realms/usager/login-actions/action-token?key=abc";
    const from = "France-Visas <ne-pas-repondre@france-visas.gouv.fr>";
    expect(await takeEmail(deliver(address, "France-Visas", `Cliquez ici : ${link}\nPrenez ensuite rendez-vous chez TLScontact avant le ${written}.`, { from }))).toBe("info");
    expect((await freshAccountEmails(a.viewer))[0]).toMatchObject({ site: "france_visas", link });
    expect((await clientEmails(a.viewer, client, 1))[0]).toMatchObject({ site: "france_visas", link });
    // Dans une boîte partagée aussi, où les emails sans rapport ne sont pas gardés.
    const shared = { ...makeEmail(a.address, "Votre compte France-Visas"), sender: "noreply@interieur.gouv.fr", subject: "Activation" };
    expect(await ingestEmail(shared)).toBe("info");
    expect(await ingestEmail({ ...shared, messageId: "pub-1", sender: "pub@exemple.test" })).toBe("skipped");
    expect((await pendingAlarms(a.viewer, createI18n("fr", null))).length).toBe(before);
    // Un vrai rendez-vous TLScontact qui cite France-Visas reste un rendez-vous.
    expect(await takeEmail(deliver(address, "Votre rendez-vous", `Dossier France-Visas. Rendez-vous : ${written} à 09:00`))).toBe("registered");
  });

  it("garde un essai envoyé d'une adresse personnelle, et rien pour une adresse inconnue", async () => {
    expect(await takeEmail(deliver(address, "essai", "bonjour", { from: "ala@exemple.test" }))).toBe("info");
    expect(await takeEmail(deliver("inconnu.abcdefgh@mail.rdvvisa.app", "pub", "promo", { from: "pub@exemple.test" }))).toBe("skipped");
  });

  it("reprend seul les emails dont l'avis s'est perdu, une seule fois", async () => {
    const id = deliver(address, "Code", "Votre code : 1234");
    down = true;
    await expect(POST(signed(notice(id)))).rejects.toThrow();
    down = false;
    calls.length = 0;
    await catchUp();
    expect(calls.filter((url) => !url.includes("?"))).toEqual([`https://api.resend.com/emails/receiving/${id}`]);
    await catchUp();
    expect(calls.filter((url) => !url.includes("?"))).toHaveLength(1);
  });

  it("dit ce qui manque dans Resend", async () => {
    await expect(checkReception()).rejects.toThrow("pas encore ajouté");
    domain = { name: "mail.rdvvisa.app", status: "verified", capabilities: { sending: "enabled", receiving: "disabled" } };
    await expect(checkReception()).rejects.toThrow("pas activée");
    domain = { name: "mail.rdvvisa.app", status: "pending", capabilities: { receiving: "enabled" } };
    await expect(checkReception()).rejects.toThrow("lignes DNS");
    domain = { ...domain, status: "verified" };
    await expect(checkReception()).resolves.toBeUndefined();
  });
});

describe("emails de compte", () => {
  it("distingue un code d'un rendez-vous, et préfère alerter en cas de doute", () => {
    for (const subject of ["Your verification code", "Activez votre compte", "Confirmation de votre adresse e-mail", "Réinitialiser votre mot de passe"]) expect(isAccountEmail(subject), subject).toBe(true);
    for (const subject of ["Votre rendez-vous est validé", "Appointment confirmation", "TLScontact", "Confirmation", "Validation de votre créneau", "Code de paiement"]) expect(isAccountEmail(subject), subject).toBe(false);
  });

  // Texte d'un vrai email d'activation TLScontact ; l'adresse contient « rdv » et le lien des lettres au hasard.
  const activation = (extra = "") => `Cher demandeur,\n\nMerci de vous être inscrit sur le site TLScontact.\n\nVotre nom d’utilisateur est le suivant :\nx.abc@mail.rdvvisa.app\nPour activer votre\ncompte, veuillez cliquer sur le lien de confirmation ci-dessous :\n\nActiver mon compte [https://auth.visas-fr.tlscontact.com/auth/realms/atlas/login-actions/action-token?key=eyrdvpayer]\n\nVotre compte expirera le 20/02/2099.${extra}`;

  it("reconnaît « Action requise » à son texte, sauf s'il parle d'un rendez-vous ou d'un paiement", () => {
    const subject = "TLScontact - Action requise sur votre compte";
    expect(isAccountEmail(subject, activation())).toBe(true);
    expect(isAccountEmail(subject, activation(" Vous pourrez ensuite prendre rendez-vous en ligne."))).toBe(true);
    expect(isAccountEmail(subject, activation(" Un rendez-vous vous a été proposé."))).toBe(false);
    expect(isAccountEmail(subject, activation(" Un créneau est réservé."))).toBe(false);
    expect(isAccountEmail(subject, activation(" Effectuez le paiement sous 2 heures."))).toBe(false);
    expect(isAccountEmail("Votre rendez-vous : action requise", activation())).toBe(false);
    expect(isAccountEmail(subject, "Connectez-vous à votre espace.")).toBe(false);
  });

  it("ne se laisse pas tromper par les mentions générales d'un email d'activation", () => {
    const subject = "TLScontact - Action requise sur votre compte";
    const general = " Ce compte vous permet de gérer vos rendez-vous. Les frais de paiement et la liste d'attente sont expliqués sur notre site.";
    expect(isAccountEmail(subject, activation(general))).toBe(true);
    expect(isAccountEmail(subject, activation(general).replace(/\[https.*?\]/, ""))).toBe(true);
    expect(isAccountEmail(subject, `Vérifiez votre adresse. https://auth.visas-fr.tlscontact.com/auth/realms/atlas/login-actions/action-token?key=abc${general}`)).toBe(true);
    for (const news of [
      "Un rendez-vous vous a été attribué.", "Votre créneau est disponible.", "An appointment has been assigned to you.", "Paiement requis.",
      "Veuillez procéder au paiement des frais de service.", "Votre rendez-vous sera automatiquement annulé faute de paiement dans les 2 heures.", "Vous avez été sélectionné : payez les frais pour confirmer le rendez-vous.",
    ]) expect(isAccountEmail(subject, activation(` ${news}`)), news).toBe(false);
    // Sans demande d'activation, le doute garde l'alarme.
    expect(isAccountEmail(subject, `Connectez-vous à votre compte pour continuer.${general}`)).toBe(false);
  });

  it("n'ouvre qu'un lien de TLScontact", () => {
    expect(findAccountLink(activation())).toBe("https://auth.visas-fr.tlscontact.com/auth/realms/atlas/login-actions/action-token?key=eyrdvpayer");
    expect(findAccountLink("https://tlscontact.com.pirate.test/activation?x=1 https://eviltlscontact.com/activation")).toBeNull();
    expect(findAccountLink("https://www.tlscontact.com/contact")).toBeNull();
  });

  it("garde le lien d'un bouton absent du texte simple", () => {
    const html = '<a href="https://auth.visas-fr.tlscontact.com/login-actions/action-token?key=a&amp;tab=b">Activer</a><a href="https://visas-fr.tlscontact.com/">Site</a>';
    expect(findAccountLink(withAccountLink("Activer mon compte", html))).toBe("https://auth.visas-fr.tlscontact.com/login-actions/action-token?key=a&tab=b");
    expect(withAccountLink("Bonjour", '<a href="https://pirate.test/action-token">x</a>')).toBe("Bonjour");
  });

  it("lit un seul code, jamais une date", () => {
    expect(findCode("Your code", "Your code is: 48291.")).toBe("48291");
    expect(findCode("Code", "Code envoyé le 12/02/2027")).toBeNull();
    expect(findCode("Code", "code 1111, code 2222")).toBeNull();
  });
});
