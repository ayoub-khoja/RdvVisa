import "server-only";
import { eq } from "drizzle-orm";
import { PAYMENT_DELAY } from "@/lib/constants";
import { getDb } from "@/server/db";
import { preferences } from "@/server/db/schema";

const ID = 1;

/** Minutes laissées pour payer un rendez-vous après l'email de TLScontact. */
export async function getPaymentDelay() {
  return (await getDb().select().from(preferences).where(eq(preferences.id, ID)).get())?.paymentDelay ?? PAYMENT_DELAY.default;
}

export async function setPaymentDelay(paymentDelay: number) {
  await getDb().insert(preferences).values({ id: ID, paymentDelay }).onConflictDoUpdate({ target: preferences.id, set: { paymentDelay } }).run();
}
