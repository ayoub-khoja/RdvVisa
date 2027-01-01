"use client";

import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { SelectField, TextField } from "@/components/ui/fields";
import { useI18n } from "@/i18n/client";
import { createAppointmentAction } from "@/server/modules/appointments/actions";

type ClientOption = { id: number; fullName: string; reference: string };

export function SlotFields({ date = "", time = "", center = "" }: { date?: string; time?: string; center?: string }) {
  const { t } = useI18n();
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <TextField label={t("Date")} name="date" type="date" defaultValue={date} />
      <TextField label={t("Heure")} name="time" type="time" defaultValue={time} />
      <TextField label={t("Centre")} name="center" defaultValue={center} placeholder="Tunis" />
    </div>
  );
}

/** Avec `clientId`, le client est fixé ; sinon il se choisit dans `clients`. */
export function AppointmentForm({ clients, clientId }: { clients?: ClientOption[]; clientId?: number }) {
  const { t } = useI18n();
  return (
    <ActionForm action={createAppointmentAction}>
      {clientId ? <input type="hidden" name="clientId" value={clientId} /> : (
        <SelectField label={t("Client")} name="clientId" defaultValue="">
          <option value="" disabled>{t("Choisir un client")}</option>
          {clients?.map((client) => (
            <option key={client.id} value={client.id}>{client.fullName}{client.reference ? ` (${client.reference})` : ""}</option>
          ))}
        </SelectField>
      )}
      <SlotFields />
      <label className="flex items-start gap-3 rounded-lg border border-line p-3">
        <input type="checkbox" name="toPay" className="mt-1 size-4 shrink-0 accent-brand-700" />
        <span><span className="block font-medium">{t("À payer à TLScontact maintenant")}</span><span className="text-sm text-ink-soft">{t("Le compte à rebours commence dès l'enregistrement.")}</span></span>
      </label>
      <p className="text-sm text-ink-soft">{t("Si le client a déjà un rendez-vous actif, celui-ci le remplace.")}</p>
      <div><SubmitButton>{t("Enregistrer le rendez-vous")}</SubmitButton></div>
    </ActionForm>
  );
}
