import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { PasswordField } from "@/components/ui/fields";
import { getI18n } from "@/i18n/server";
import type { Message } from "@/i18n/translate";
import { changePasswordAction } from "@/server/modules/account/actions";

export async function PasswordForm({ currentLabel = "Mot de passe actuel" }: { currentLabel?: Message }) {
  const { t } = await getI18n();
  return (
    <ActionForm action={changePasswordAction}>
      <PasswordField label={t(currentLabel)} name="current" autoComplete="current-password" />
      <PasswordField label={t("Nouveau mot de passe")} name="password" autoComplete="new-password" hint={t("10 caractères au minimum.")} />
      <PasswordField label={t("Répétez le nouveau mot de passe")} name="confirmation" autoComplete="new-password" />
      <div><SubmitButton>{t("Changer le mot de passe")}</SubmitButton></div>
    </ActionForm>
  );
}
