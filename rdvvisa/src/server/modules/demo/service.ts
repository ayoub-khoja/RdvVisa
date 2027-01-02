import "server-only";
import { randomUUID } from "node:crypto";
import { count, eq } from "drizzle-orm";
import { createFormatters } from "@/i18n/format";
import { addDays, today } from "@/lib/dates";
import { hashPassword } from "@/server/auth/password";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { agencies, users } from "@/server/db/schema";
import { addPayment, createCharge } from "@/server/modules/billing/service";
import { createSubscriptionCharges } from "@/server/modules/billing/plans";
import { createClient, setClientStep } from "@/server/modules/clients/service";
import { ingestEmail } from "@/server/modules/mail/ingest";
import { addMailboxes, mailboxOptions } from "@/server/modules/mail/mailboxes";
import { createTicket } from "@/server/modules/tickets/service";

const formatters = createFormatters("fr");

export const DEMO_PASSWORD = "demo-rdvvisa";

const AGENCIES = [
  { name: "Agence Exemple Tunis", contactName: "Salma Exemple", city: "Tunis", phone: "00 000 001", monthlyFee: 50_000, email: "tunis@exemple.test" },
  { name: "Agence Exemple Sousse", contactName: "Karim Exemple", city: "Sousse", phone: "00 000 002", monthlyFee: 70_000, email: "sousse@exemple.test" },
];
const NAMES = [
  "Amine Exemplaire", "Nour Fictive", "Yassine Modele", "Ines Specimen", "Mehdi Factice", "Rania Essai", "Walid Demonstration", "Sarra Maquette",
  "Hatem Echantillon", "Lina Prototype", "Oussama Testeur", "Asma Simulation",
];

/** Agences, clients et emails inventés. Les emails passent par la même lecture que les vrais. */
export async function loadDemo() {
  const db = getDb();
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const now = today();

  for (const [index, { email, ...agency }] of AGENCIES.entries()) {
    const agencyId = (await db.insert(agencies).values({ ...agency, isDemo: true }).returning({ id: agencies.id }).get()).id;
    const userId = (await db.insert(users).values({ name: agency.contactName, email, role: "agency", agencyId, passwordHash }).returning({ id: users.id }).get()).id;
    const viewer: Viewer = { role: "agency", agencyId, agencyName: agency.name, agencyLogo: null, userId, name: agency.contactName, email, mustChangePassword: false };
    await addMailboxes(agencyId, [1, 2, 3].map((n) => `dossier${index * 3 + n}@exemple.test`));
    const boxes = await mailboxOptions(viewer);

    for (const [position, fullName] of NAMES.slice(index * 6, index * 6 + 6).entries()) {
      const reference = `EXEMPLE${index + 1}${String(position + 1).padStart(3, "0")}`;
      const box = boxes[position % boxes.length]!;
      const clientId = await createClient(viewer, null, {
        fullName, reference, phone: `00 000 1${index}${position}`, mailboxId: box.id, notes: "",
        visaType: ["Tourisme", "Visite familiale", "Professionnel"][position % 3]!,
        waitlistedOn: addDays(now, [-12, -20, -54, -33, -5, -61][position]!),
      });
      if (position !== 2) await setClientStep(viewer, clientId, position === 5 ? "tls" : "ready");
      const day = addDays(now, 4 + index * 3 + position * 5);
      const send = (subject: string, body: string) => ingestEmail({
        messageId: `demo-${randomUUID()}`, sender: "exemple@tlscontact.com", recipients: [box.address], subject, body, receivedAt: new Date(Date.now() - [25, 100, 0, 140, 40, 0][position]! * 60_000),
      });
      if (position < 2 || position === 3) {
        await send("[Exemple] Votre rendez-vous", `Bonjour ${fullName},\n\nRéférence : ${reference}\nVotre rendez-vous : ${formatters.formatLongDate(day)} à ${9 + position}:30\nCentre : Tunis\n\nCeci est un email inventé.`);
      } else if (position === 4) {
        await send("[Exemple] Rendez-vous attribué", `Bonjour,\n\nUn rendez-vous est attribué le ${formatters.formatLongDate(day)} à 11h15.\nCentre : Tunis\n\nCeci est un email inventé, sans nom ni référence.`);
      }
    }

    const chargeId = await createCharge({ agencyId, label: "Mise en service", amount: 120_000, dueDate: addDays(now, -15) });
    await addPayment({ chargeId, amount: index ? 40_000 : 120_000, method: "cash", paidOn: addDays(now, -10) });
    await createTicket(viewer, null, index
      ? { subject: "Ajouter une nouvelle boîte email", priority: "normal", body: "Bonjour, pouvez-vous ajouter une quatrième boîte à notre agence ?" }
      : { subject: "Un client a changé de numéro", priority: "urgent", body: "Bonjour, comment modifier le téléphone d'un client ?" });
  }
  await createSubscriptionCharges(now.slice(0, 7));
}

export async function demoStatus() {
  const agenciesCount = (await getDb().select({ value: count() }).from(agencies).where(eq(agencies.isDemo, true)).get())!.value;
  return { present: agenciesCount > 0 };
}

const DEMO = "(SELECT id FROM agencies WHERE is_demo = 1)";

/**
 * Supprime seulement les agences d'exemple et ce qui leur appartient.
 * Chaque table est citée : certaines bases Turso n'appliquent pas « ON DELETE CASCADE ».
 */
export const DEMO_REMOVAL = [
  `DELETE FROM slot_payments WHERE appointment_id IN (SELECT id FROM appointments WHERE agency_id IN ${DEMO})`,
  `DELETE FROM push_devices WHERE user_id IN (SELECT id FROM users WHERE agency_id IN ${DEMO})`,
  `DELETE FROM ticket_messages WHERE ticket_id IN (SELECT id FROM tickets WHERE agency_id IN ${DEMO})`,
  `DELETE FROM payments WHERE charge_id IN (SELECT id FROM charges WHERE agency_id IN ${DEMO})`,
  `DELETE FROM appointments WHERE client_id IN (SELECT id FROM clients WHERE agency_id IN ${DEMO})`,
  `DELETE FROM mailbox_access WHERE mailbox_id IN (SELECT id FROM mailboxes WHERE agency_id IN ${DEMO})`,
  `DELETE FROM client_passports WHERE client_id IN (SELECT id FROM clients WHERE agency_id IN ${DEMO})`,
  `DELETE FROM client_steps WHERE client_id IN (SELECT id FROM clients WHERE agency_id IN ${DEMO})`,
  `DELETE FROM client_addresses WHERE client_id IN (SELECT id FROM clients WHERE agency_id IN ${DEMO})`,
  `DELETE FROM emails WHERE mailbox_id IN (SELECT id FROM mailboxes WHERE agency_id IN ${DEMO})`,
  `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE agency_id IN ${DEMO})`,
  ...["tickets", "charges", "clients", "mailboxes", "users", "agency_logos", "subscriptions"].map((table) => `DELETE FROM ${table} WHERE agency_id IN ${DEMO}`),
  "DELETE FROM agencies WHERE is_demo = 1",
];

export async function removeDemo() {
  await getDb().$client.batch(DEMO_REMOVAL, "write");
}
