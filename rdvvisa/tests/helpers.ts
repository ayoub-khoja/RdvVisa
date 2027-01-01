import { randomUUID } from "node:crypto";
import type { Viewer } from "@/server/auth/viewer";
import { createFirstAdmin } from "@/server/modules/account/service";
import { createAgency } from "@/server/modules/agencies/service";
import { createClient, type ClientInput } from "@/server/modules/clients/service";
import type { IncomingEmail } from "@/server/modules/mail/ingest";
import { addMailboxes, mailboxOptions } from "@/server/modules/mail/mailboxes";

const person = { name: "Test", email: "test@exemple.test", mustChangePassword: false };

export async function makeAdmin(): Promise<Viewer> {
  return { ...person, role: "admin", agencyId: null, userId: await createFirstAdmin({ name: "Admin", email: "admin@exemple.test" }, "x") };
}

export async function makeAgency(name: string) {
  const { id } = await createAgency({ name, contactName: "", phone: "", city: "", monthlyFee: 50_000 }, { name, email: `${name}@exemple.test` });
  const address = `boite-${name}@exemple.test`;
  await addMailboxes(id, [address]);
  // L'administrateur de test est le compte 1, les agences suivent dans l'ordre de création.
  const viewer: Viewer = { ...person, role: "agency", agencyId: id, agencyName: name, agencyLogo: null, userId: 1 };
  return { id, viewer, address, mailboxId: (await mailboxOptions(viewer))[0]!.id };
}

export function makeClient(viewer: Viewer, fullName: string, input: Partial<ClientInput> = {}) {
  return createClient(viewer, null, { fullName, phone: "", reference: "", visaType: "", waitlistedOn: null, mailboxId: null, notes: "", ...input });
}

export function makeEmail(to: string, body: string, input: Partial<IncomingEmail> = {}): IncomingEmail {
  return { messageId: randomUUID(), sender: "info@tlscontact.com", recipients: [to], subject: "Rendez-vous", body, receivedAt: new Date(), ...input };
}
