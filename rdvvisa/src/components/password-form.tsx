import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/fields";
import { changePasswordAction } from "@/server/modules/account/actions";

export function PasswordForm({ currentLabel = "Mot de passe actuel" }: { currentLabel?: string }) {
  return (
    <ActionForm action={changePasswordAction}>
      <TextField label={currentLabel} name="current" type="password" autoComplete="current-password" />
      <TextField label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" hint="10 caractères au minimum." />
      <TextField label="Répétez le nouveau mot de passe" name="confirmation" type="password" autoComplete="new-password" />
      <div><SubmitButton>Changer le mot de passe</SubmitButton></div>
    </ActionForm>
  );
}
