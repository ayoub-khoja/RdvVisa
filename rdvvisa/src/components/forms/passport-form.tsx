"use client";

import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { useI18n } from "@/i18n/client";
import type { PassportDetails } from "@/lib/passport";
import { addPassportAction, updatePassportAction } from "@/server/modules/clients/actions";
import { PassportFields } from "./passport-fields";

/** Ajoute un passeport à `clientId`, ou corrige `passport`. */
export function PassportForm({ clientId, passport }: { clientId?: number; passport?: { id: number; details: PassportDetails; photoUrl?: string } }) {
  const { t } = useI18n();
  return (
    <ActionForm action={passport ? updatePassportAction : addPassportAction}>
      {passport ? <input type="hidden" name="id" value={passport.id} /> : <input type="hidden" name="clientId" value={clientId} />}
      <PassportFields initial={passport?.details} photoUrl={passport?.photoUrl} />
      <div><SubmitButton>{t("Enregistrer le passeport")}</SubmitButton></div>
    </ActionForm>
  );
}
