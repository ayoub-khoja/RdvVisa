import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createFormatters } from "@/i18n/format";
import { addDays, today } from "@/lib/dates";

import { parseMoney } from "@/lib/money";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { emails, users } from "@/server/db/schema";
import { createFirstAdmin } from "@/server/modules/account/service";
import { logoField, readLogo } from "@/server/modules/agencies/logo";
import { approveRequest, findRequest, listRequests, refuseRequest, requestAgency } from "@/server/modules/agencies/requests";
import { createAgency, getAgency, listAgencies, updateAgency } from "@/server/modules/agencies/service";
import { listAppointments, setAppointmentStatus } from "@/server/modules/appointments/service";
import { addPayment, billingTotals, createCharge, getCharge, listCharges } from "@/server/modules/billing/service";
import { createSubscriptionCharges } from "@/server/modules/billing/plans";
import { clientsByAgency, getClient, importClients, listClients, updateClient } from "@/server/modules/clients/service";
import { getCounters } from "@/server/modules/dashboard/service";
import { loadDemo, removeDemo } from "@/server/modules/demo/service";
import { ingestEmail } from "@/server/modules/mail/ingest";
import { listMailboxes } from "@/server/modules/mail/mailboxes";
import { getEmail, ignoreEmail, listEmails, resolveEmail } from "@/server/modules/mail/service";
import { createTicket, getTicket, listTickets, replyToTicket } from "@/server/modules/tickets/service";
import { decrypt, encrypt } from "@/server/secrets";
import { makeAdmin, makeAgency, makeClient, makeEmail } from "./helpers";

let admin: Viewer;
let a: Awaited<ReturnType<typeof makeAgency>>;
let b: Awaited<ReturnType<typeof makeAgency>>;
const inDays = (days: number) => addDays(today(), days);
const slot = (days: number) => ({ date: inDays(days), time: "09:00", center: "Tunis" });
const body = (reference: string, days: number) => `Référence : ${reference}\nRendez-vous : ${createFormatters("fr").formatDate(inDays(days))} à 09:00`;
const userByEmail = (email: string) => getDb().select().from(users).where(eq(users.email, email)).get();
const emailCount = async () => (await getDb().select().from(emails).all()).length;
const lastEmail = async (viewer: Viewer) => (await listEmails(viewer, { status: "review" })).rows[0]!.id;

beforeAll(async () => {
  admin = await makeAdmin();
  a = await makeAgency("alpha");
  b = await makeAgency("beta");
});

describe("cloisonnement entre agences", () => {
  it("cache tout ce qui appartient à une autre agence", async () => {
    const client = await makeClient(a.viewer, "Secret Alpha", { reference: "ALPHA100", mailboxId: a.mailboxId });
    await ingestEmail(makeEmail(a.address, body("ALPHA100", 20)));
    await ingestEmail(makeEmail(a.address, "Aucune date ici, TLScontact"));
    const appointment = (await listAppointments(a.viewer, { view: "all" })).rows[0]!;
    const email = await lastEmail(a.viewer);
    const charge = await createCharge({ agencyId: a.id, label: "Test", amount: 1000, dueDate: today() });
    const ticket = await createTicket(a.viewer, null, { subject: "S", priority: "normal", body: "B" });

    expect(await getClient(b.viewer, client)).toBeNull();
    expect((await listClients(b.viewer, { agencyId: a.id })).total).toBe(0);
    expect((await listAppointments(b.viewer, { view: "all", agencyId: a.id })).total).toBe(0);
    expect(await getEmail(b.viewer, email)).toBeNull();
    expect(await getCharge(b.viewer, charge)).toBeNull();
    expect((await listCharges(b.viewer, { view: "all", agencyId: a.id })).total).toBe(0);
    expect(await getTicket(b.viewer, ticket)).toBeNull();
    expect(await getCounters(b.viewer)).toMatchObject({ toConfirm: 0, emails: 0, tickets: 0 });

    await expect(setAppointmentStatus(b.viewer, appointment.id, "confirmed")).rejects.toThrow("introuvable");
    await expect(replyToTicket(b.viewer, ticket, "x")).rejects.toThrow("introuvable");
    await expect(ignoreEmail(b.viewer, email)).rejects.toThrow();
    await expect(resolveEmail(b.viewer, email, [client], slot(5))).rejects.toThrow("introuvable");
    expect((await getClient(admin, client))?.agency).toBe("alpha");
  });

  it("refuse de rattacher un client à la boîte d'une autre agence", async () => {
    const id = await makeClient(b.viewer, "Client Beta");
    const { client } = (await getClient(b.viewer, id))!;
    await expect(updateClient(b.viewer, id, { ...client, mailboxId: a.mailboxId })).rejects.toThrow("n'appartient pas");
  });

  it("ignore l'agence demandée par un compte agence", async () => {
    await importClients(b.viewer, a.id, [["Import Beta"]]);
    expect((await listClients(b.viewer, { q: "import beta" })).total).toBe(1);
  });

  it("ne cherche les clients d'un email que dans l'agence de sa boîte", async () => {
    await makeClient(b.viewer, "Autre Personne", { reference: "BETA500" });
    expect(await ingestEmail(makeEmail(a.address, body("BETA500", 20)))).toBe("review");
  });
});

describe("vue de l'administrateur", () => {
  it("compte clients, boîtes et rendez-vous par agence", async () => {
    const row = (await listAgencies()).find(({ agency }) => agency.id === a.id)!;
    expect(row).toMatchObject({ clients: 1, mailboxes: 1, toConfirm: 1 });
    expect((await listMailboxes(admin)).find((box) => box.agencyId === a.id)).toMatchObject({ address: a.address, clients: 1 });
  });

  it("range les clients par agence pour l'administrateur seulement", async () => {
    await makeClient(a.viewer, "Groupe Un");
    await makeClient(a.viewer, "Groupe Deux");
    const last = await makeClient(b.viewer, "Groupe Trois");
    const found = await clientsByAgency(admin, { q: "groupe" }, 1);
    expect(found.map((group) => [group.name, group.total, group.rows.length])).toEqual([["alpha", 2, 1], ["beta", 1, 1]]);
    expect(found[0]!.rows[0]!.fullName).toBe("Groupe Deux");
    expect((await clientsByAgency(b.viewer, {}, 50)).flatMap((group) => group.rows.map((row) => row.agencyId)).every((id) => id === b.id)).toBe(true);
    expect((await clientsByAgency(b.viewer, { q: "groupe" }, 5)).map((group) => group.rows.map((row) => row.id))).toEqual([[last]]);
  });
});

describe("emails et rendez-vous", () => {
  it("enregistre, évite les doublons et remplace l'ancien rendez-vous", async () => {
    const id = await makeClient(a.viewer, "Suivi Complet", { reference: "SUIVI1", mailboxId: a.mailboxId });
    const first = makeEmail(a.address, body("SUIVI1", 10));
    expect(await ingestEmail(first)).toBe("registered");
    expect(await ingestEmail(first)).toBe("duplicate");
    expect(await ingestEmail(makeEmail(a.address, body("SUIVI1", 10)))).toBe("registered");
    expect((await getClient(a.viewer, id))!.history).toHaveLength(1);

    expect(await ingestEmail(makeEmail(a.address, body("SUIVI1", 15)))).toBe("registered");
    expect((await getClient(a.viewer, id))!.history.map((row) => row.status)).toEqual(["to_confirm", "replaced"]);

    const old = makeEmail(a.address, body("SUIVI1", 12), { receivedAt: new Date(Date.now() - 3_600_000) });
    expect(await ingestEmail(old)).toBe("review");
    expect((await getClient(a.viewer, id))!.history[0]!.date).toBe(inDays(15));
  });

  it("fait suivre le statut du client", async () => {
    const id = await makeClient(a.viewer, "Statut Client", { reference: "STATUT1" });
    await ingestEmail(makeEmail(a.address, body("STATUT1", 10)));
    const status = async () => (await getClient(a.viewer, id))!.client.status;
    const appointment = (await getClient(a.viewer, id))!.history[0]!.id;
    expect(await status()).toBe("to_confirm");
    await setAppointmentStatus(a.viewer, appointment, "confirmed");
    expect(await status()).toBe("confirmed");
    await setAppointmentStatus(a.viewer, appointment, "cancelled");
    expect(await status()).toBe("waiting");
  });

  it("ne garde pas les emails sans rapport et vérifie les expéditeurs inconnus", async () => {
    const before = await emailCount();
    expect(await ingestEmail(makeEmail(a.address, "Promo du jour", { sender: "pub@boutique.test", subject: "Soldes" }))).toBe("skipped");
    expect(await emailCount()).toBe(before);
    await makeClient(a.viewer, "Cible Fraude", { reference: "FRAUDE1" });
    const fake = makeEmail(a.address, `TLScontact\n${body("FRAUDE1", 10)}`, { sender: "x@faux-tlscontact.com" });
    expect(await ingestEmail(fake)).toBe("review");
  });

  it("traite un email à vérifier pour plusieurs clients", async () => {
    const ids = [await makeClient(b.viewer, "Famille Un"), await makeClient(b.viewer, "Famille Deux")];
    await ingestEmail(makeEmail(b.address, "Message sans date"));
    const email = await lastEmail(b.viewer);
    await resolveEmail(b.viewer, email, ids, slot(30));
    expect((await getEmail(b.viewer, email))!.linked).toHaveLength(2);
    await expect(resolveEmail(b.viewer, email, ids, slot(31))).rejects.toThrow("déjà traité");
  });
});

describe("paiements", () => {
  it("lit les montants en dinars", () => {
    expect([parseMoney("50"), parseMoney("1 250,500"), parseMoney("-5"), parseMoney("abc"), parseMoney("1.2345")]).toEqual([50_000, 1_250_500, null, null, null]);
  });

  it("suit le paiement partiel et refuse un trop-perçu", async () => {
    const id = await createCharge({ agencyId: b.id, label: "Service", amount: 100_000, dueDate: inDays(5) });
    const pay = (amount: number) => addPayment({ chargeId: id, amount, method: "cash", paidOn: today() });
    await pay(40_000);
    expect(await getCharge(admin, id)).toMatchObject({ paid: 40_000, status: "partial" });
    await expect(pay(60_001)).rejects.toThrow("Il ne reste que 60 DT");
    await pay(60_000);
    expect((await getCharge(admin, id))!.status).toBe("paid");
    expect(await billingTotals(b.viewer)).toMatchObject({ due: 0, received: 100_000 });
  });

  it("marque le retard et ne crée un abonnement qu'une fois par mois", async () => {
    const late = await createCharge({ agencyId: b.id, label: "Vieux", amount: 5000, dueDate: inDays(-1) });
    expect((await getCharge(admin, late))!.status).toBe("late");
    expect(await createSubscriptionCharges("2027-02")).toEqual({ created: 2, payers: 2 });
    expect((await createSubscriptionCharges("2027-02")).created).toBe(0);
  });
});

describe("tickets, installation et exemple", () => {
  it("signale à chacun les réponses de l'autre", async () => {
    const id = await createTicket(b.viewer, null, { subject: "Aide", priority: "urgent", body: "?" });
    const waits = async (viewer: Viewer) => (await listTickets(viewer, { view: "open" })).rows.find((row) => row.id === id)!.awaitsReply;
    expect([await waits(admin), await waits(b.viewer)]).toEqual([true, false]);
    await replyToTicket(admin, id, "Voilà");
    expect([await waits(admin), await waits(b.viewer)]).toEqual([false, true]);
  });

  it("n'accepte qu'une installation", async () => {
    await expect(createFirstAdmin({ name: "Pirate", email: "p@exemple.test" }, "x")).rejects.toThrow("déjà installé");
  });

  it("charge puis retire l'exemple sans toucher au reste", async () => {
    const total = async () => (await listClients(admin, {})).total;
    const before = await total();
    await loadDemo();
    expect(await total()).toBe(before + 12);
    await removeDemo();
    expect(await total()).toBe(before);
  });

  it("chiffre les mots de passe de boîte", () => {
    const secret = encrypt("mot de passe é");
    expect(secret).not.toContain("passe");
    expect(decrypt(secret)).toBe("mot de passe é");
  });
});

describe("inscription d'une agence", () => {
  const request = { agencyName: "Voyages Sahel", contactName: "Sami", phone: "22 111 222", city: "Sousse", email: "sahel@exemple.test" };

  it("n'ouvre aucun compte avant la validation, puis garde le mot de passe choisi", async () => {
    await requestAgency({ ...request, passwordHash: "empreinte-choisie" });
    const [pending] = (await listRequests()).filter((row) => row.email === request.email);
    expect(pending).not.toHaveProperty("passwordHash");
    expect(await userByEmail(request.email)).toBeUndefined();

    const { id } = await approveRequest(pending!.id, 80_000);
    expect(await userByEmail(request.email)).toMatchObject({ role: "agency", agencyId: id, passwordHash: "empreinte-choisie", mustChangePassword: false });
    expect((await getAgency(id))!.agency).toMatchObject({ name: "Voyages Sahel", monthlyFee: 80_000, active: true });
    await expect(approveRequest(pending!.id, 0)).rejects.toThrow("déjà été traitée");
  });

  it("ne remplace ni un compte existant ni la demande d'un autre", async () => {
    await requestAgency({ ...request, passwordHash: "intrus" });
    expect(await findRequest(request.email)).toBeUndefined();
    await requestAgency({ ...request, email: "double@exemple.test", passwordHash: "premier" });
    await requestAgency({ ...request, email: "double@exemple.test", passwordHash: "second" });
    expect((await findRequest("double@exemple.test"))!.passwordHash).toBe("premier");
  });

  it("garde la demande si l'adresse a reçu un compte entre-temps", async () => {
    await createAgency({ name: "Double", contactName: "", phone: "", city: "", monthlyFee: 0 }, { name: "D", email: "double@exemple.test" });
    const row = (await findRequest("double@exemple.test"))!;
    await expect(approveRequest(row.id, 0)).rejects.toThrow("déjà un compte");
    expect(await findRequest("double@exemple.test")).toBeDefined();
    await refuseRequest(row.id);
    expect(await findRequest("double@exemple.test")).toBeUndefined();
  });
});

describe("nom et logo de l'agence", () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("image")]).toString("base64");

  it("enregistre, garde puis retire le logo sans toucher à l'abonnement", async () => {
    await updateAgency(a.id, { name: "Alpha Voyages" }, logoField.parse(`data:image/png;base64,${png}`));
    expect(await readLogo(a.id)).toEqual({ type: "image/png", data: png });
    await updateAgency(a.id, { name: "Alpha Travel" }, logoField.parse(""));
    expect((await getAgency(a.id))!).toMatchObject({ agency: { name: "Alpha Travel", monthlyFee: 50_000 }, logo: expect.any(Number) });
    expect(await readLogo(b.id)).toBeUndefined();
    await updateAgency(a.id, { name: "Alpha Travel" }, logoField.parse("retirer"));
    expect(await readLogo(a.id)).toBeUndefined();
  });

  it("refuse ce qui n'est pas une vraie image", () => {
    const svg = Buffer.from("<svg onload='alert(1)'/>").toString("base64");
    expect(logoField.safeParse(`data:image/png;base64,${svg}`).success).toBe(false);
  });
});
