import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { PasswordField } from "@/components/ui/fields";
import { changePasswordAction } from "@/server/modules/account/actions";

export function PasswordForm({ currentLabel = "Mot de passe actuel" }: { currentLabel?: string }) {
  return (
    <ActionForm action={changePasswordAction}>
      <PasswordField label={currentLabel} name="current" autoComplete="current-password" />
      <PasswordField label="Nouveau mot de passe" name="password" autoComplete="new-password" hint="10 caractères au minimum." />
      <PasswordField label="Répétez le nouveau mot de passe" name="confirmation" autoComplete="new-password" />
      <div><SubmitButton>Changer le mot de passe</SubmitButton></div>
    </ActionForm>
  );
}
