"use server";

import { z } from "zod";
import { CLIENT_STEP, keysOf } from "@/lib/constants";
import { isValidIsoDate } from "@/lib/dates";
import { protectedAction } from "@/server/action";
import { UserError } from "@/server/errors";
import { idField, optionalDate, optionalId, optionalText, requiredText } from "@/server/fields";
import { createClientAddress } from "@/server/modules/mail/addresses";
import { isReceptionReady } from "@/server/modules/mail/reception";
import { addPassport, deletePassport, passportFields, toPassport, updatePassport } from "./passports";
import { createClient, deleteClient, importClients, renameClient, setClientClosed, setClientStep, updateClient } from "./service";

const clientFields = {
  fullName: requiredText("Nom complet"),
  phone: optionalText(60),
  reference: optionalText(60),
  visaType: optionalText(100),
  waitlistedOn: optionalDate,
  mailboxId: optionalId,
  notes: optionalText(4000),
};

const newClientFields = { ...clientFields, agencyId: optionalId };

export const createClientAction = protectedAction(
  "user",
  z.discriminatedUnion("passport", [
    z.object({ ...newClientFields, passport: z.literal("no") }),
    z.object({ ...newClientFields, ...passportFields, passport: z.literal("yes") }),
  ]),
  async (viewer, form) => {
    const input = { fullName: form.fullName, phone: form.phone, reference: form.reference, visaType: form.visaType, waitlistedOn: form.waitlistedOn, mailboxId: form.mailboxId, notes: form.notes };
    const id = await createClient(viewer, form.agencyId, input);
    if (form.passport === "yes") await addPassport(viewer, id, toPassport(form));
    // Sans boîte choisie, le nouveau client reçoit tout de suite la sienne.
    if (!input.mailboxId && isReceptionReady()) await createClientAddress(viewer, id);
    // Sa fiche s'ouvre : son adresse est à copier pour France-Visas puis TLScontact.
    return { message: "{name} est ajouté.", params: { name: input.fullName }, href: `/clients/${id}` };
  },
);

export const updateClientAction = protectedAction(
  "user",
  z.object({ ...clientFields, id: idField }),
  async (viewer, { id, ...input }) => {
    await updateClient(viewer, id, input);
    return { message: "Fiche client enregistrée." };
  },
);

export const closeClientAction = protectedAction(
  "user",
  z.object({ id: idField, closed: z.enum(["true", "false"]) }),
  async (viewer, { id, closed }) => {
    await setClientClosed(viewer, id, closed === "true");
    return { message: closed === "true" ? "Dossier fermé." : "Dossier rouvert." };
  },
);

export const setClientStepAction = protectedAction(
  "user",
  z.object({ id: idField, step: z.enum(keysOf(CLIENT_STEP)) }),
  async (viewer, { id, step }) => {
    await setClientStep(viewer, id, step);
    return { message: "Étape enregistrée." };
  },
);

export const addPassportAction = protectedAction(
  "user",
  z.object({ ...passportFields, clientId: idField }),
  async (viewer, { clientId, ...form }) => {
    await addPassport(viewer, clientId, toPassport(form));
    return { message: "Passeport enregistré." };
  },
);

export const updatePassportAction = protectedAction(
  "user",
  z.object({ ...passportFields, id: idField }),
  async (viewer, { id, ...form }) => {
    await updatePassport(viewer, id, toPassport(form).details);
    return { message: "Passeport enregistré." };
  },
);

export const deletePassportAction = protectedAction(
  "user",
  z.object({ id: idField }),
  async (viewer, { id }) => {
    await deletePassport(viewer, id);
    return { message: "Passeport supprimé." };
  },
);

export const renameClientAction = protectedAction(
  "user",
  z.object({ id: idField, fullName: requiredText("Nom complet") }),
  async (viewer, { id, fullName }) => {
    await renameClient(viewer, id, fullName);
    return { message: "Fiche client enregistrée." };
  },
);

export const deleteClientAction = protectedAction(
  "user",
  z.object({ id: idField }),
  async (viewer, { id }) => ({ message: "{name} est supprimé.", params: { name: await deleteClient(viewer, id) } }),
);

/** Accepte 2027-01-31 et 31/01/2027. */
function toIso(date: string, line: number) {
  const french = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  const iso = french ? `${french[3]}-${french[2]!.padStart(2, "0")}-${french[1]!.padStart(2, "0")}` : date;
  if (iso && !isValidIsoDate(iso)) throw new UserError("Ligne {line} : la date « {date} » n'est pas valide.", { line, date });
  return iso;
}

export const importClientsAction = protectedAction(
  "user",
  z.object({ agencyId: optionalId, lines: requiredText("Liste", 200_000) }),
  async (viewer, { agencyId, lines }) => {
    const rows = lines.split(/\r?\n/).filter((line) => line.trim())
      .map((line) => line.split(/[;\t]/).map((cell) => cell.trim()))
      .map(([name = "", reference = "", phone = "", mailbox = "", date = ""], index) =>
        [name, reference, phone, mailbox, toIso(date, index + 1)]);
    if (rows.length > 2000) throw new UserError("2000 clients au maximum par import.");
    const { created, skipped } = await importClients(viewer, agencyId, rows);
    return skipped
      ? { message: "{created} client(s) ajouté(s), {skipped} déjà présent(s).", params: { created, skipped } }
      : { message: "{created} client(s) ajouté(s).", params: { created } };
  },
);
