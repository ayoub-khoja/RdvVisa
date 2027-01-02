import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createI18n } from "@/i18n/translate";
import { en } from "@/i18n/messages/en";
import { getDb } from "@/server/db";
import { agencies, charges } from "@/server/db/schema";
import { choosePlan, createSubscriptionCharges, getPrices, getSubscription, setPrices } from "@/server/modules/billing/plans";
import { addPayment, cancelCharge, listCharges, setChargeAmount } from "@/server/modules/billing/service";
import { makeAgency } from "./helpers";

let number = 0;
let agency: Awaited<ReturnType<typeof makeAgency>>;
const active = async () => (await listCharges(agency.viewer, { view: "all" })).rows.filter((row) => !row.cancelled)
  .map(({ label, amount, dueDate }) => [label, amount, dueDate]).sort();
const pay = (chargeId: number, amount: number) => addPayment({ chargeId, amount, method: "cash", paidOn: "2027-01-10" });
const current = async () => (await getSubscription(agency.id)).current!;

describe("abonnement", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2027-01-10T10:00:00Z"), toFake: ["Date"] });
    await getDb().update(agencies).set({ active: false }).run();
    agency = await makeAgency(`abonnee${++number}`);
    await setPrices({ monthly: 100_000, yearlyDiscount: 200_000 });
    return () => vi.useRealTimers();
  });

  it("applique le tarif commun aux nouvelles échéances seulement", async () => {
    expect(await createSubscriptionCharges("2027-01")).toEqual({ created: 1, payers: 1 });
    await setPrices({ monthly: 120_000, yearlyDiscount: 0 });
    await createSubscriptionCharges("2027-02");
    expect(await active()).toEqual([["Abonnement février 2027", 120_000, "2027-02-05"], ["Abonnement janvier 2027", 100_000, "2027-01-05"]]);
    await expect(setPrices({ monthly: 10_000, yearlyDiscount: 120_000 })).rejects.toThrow("remise");
    await expect(setPrices({ monthly: 0, yearlyDiscount: 0 })).rejects.toThrow("zéro");
    expect(await getPrices()).toEqual({ monthly: 120_000, yearlyDiscount: 0 });
  });

  it("remplace le mois non payé par l'année, qui couvre douze mois puis se renouvelle", async () => {
    await createSubscriptionCharges("2027-01");
    await choosePlan(agency.id, "year", 1_000_000);
    expect(await active()).toEqual([["Abonnement annuel janvier 2027", 1_000_000, "2027-01-17"]]);
    await choosePlan(agency.id, "year", 1_000_000);
    expect(await active()).toHaveLength(1);
    expect(await current()).toMatchObject({ isYear: true, firstDay: "2027-01-01", lastDay: "2027-12-31", status: "due" });
    expect((await createSubscriptionCharges("2027-12")).created).toBe(0);
    expect((await createSubscriptionCharges("2028-01")).created).toBe(1);
    expect((await active()).map(([label]) => label)).toContain("Abonnement annuel janvier 2028");
  });

  it("commence l'année après un mois déjà payé", async () => {
    await createSubscriptionCharges("2027-01");
    await pay((await current()).id, 40_000);
    await choosePlan(agency.id, "year", 1_000_000);
    expect(await active()).toEqual([["Abonnement annuel février 2027", 1_000_000, "2027-02-05"], ["Abonnement janvier 2027", 100_000, "2027-01-05"]]);
  });

  it("revient au mois tant que l'année n'est pas payée, sinon à la fin de l'année", async () => {
    await createSubscriptionCharges("2027-01");
    for (let turn = 0; turn < 2; turn++) {
      await choosePlan(agency.id, "year", 1_000_000);
      await choosePlan(agency.id, "month", 100_000);
      expect(await active()).toEqual([["Abonnement janvier 2027", 100_000, "2027-01-10"]]);
    }
    await choosePlan(agency.id, "year", 1_000_000);
    await pay((await current()).id, 1_000_000);
    await choosePlan(agency.id, "month", 100_000);
    expect(await active()).toHaveLength(1);
    expect(await getSubscription(agency.id)).toMatchObject({ plan: "month", current: { isYear: true, status: "paid" } });
    await createSubscriptionCharges("2028-01");
    expect((await active()).map(([label]) => label)).toContain("Abonnement janvier 2028");
  });

  it("n'efface pas une année commencée et non payée", async () => {
    await choosePlan(agency.id, "year", 1_000_000);
    vi.setSystemTime(new Date("2027-03-10T10:00:00Z"));
    await expect(choosePlan(agency.id, "month", 100_000)).rejects.toThrow("déjà commencé");
    expect((await getSubscription(agency.id)).plan).toBe("year");
  });

  it("refuse un prix dépassé et une agence gratuite, et respecte un mois annulé", async () => {
    await expect(choosePlan(agency.id, "year", 999_000)).rejects.toThrow("tarif vient de changer");
    await createSubscriptionCharges("2027-01");
    await cancelCharge((await current()).id);
    await choosePlan(agency.id, "month", 100_000);
    expect(await active()).toEqual([]);
    await getDb().update(agencies).set({ monthlyFee: 0 }).where(eq(agencies.id, agency.id)).run();
    await expect(choosePlan(agency.id, "month", 100_000)).rejects.toThrow("gratuit");
    expect((await createSubscriptionCharges("2027-02")).payers).toBe(0);
  });

  it("corrige le montant d'une échéance sans descendre sous ce qui est payé", async () => {
    const { id } = (await getDb().insert(charges).values({ agencyId: agency.id, label: "Abonnement janvier 2027", amount: 60_000, dueDate: "2027-01-05", period: "2027-01" }).returning().get())!;
    await setChargeAmount(id, 100_000);
    expect((await current()).amount).toBe(100_000);
    await pay(id, 70_000);
    await expect(setChargeAmount(id, 60_000)).rejects.toThrow("déjà payés");
    await setChargeAmount(id, 70_000);
    expect((await current()).status).toBe("paid");
  });

  it("traduit le libellé d'une année", () => {
    expect(createI18n("en", en).stored("Abonnement annuel février 2027")).toBe("Yearly subscription February 2027");
  });
});
