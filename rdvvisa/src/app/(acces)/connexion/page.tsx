import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/fields";
import { getViewer } from "@/server/auth/session";
import { loginAction } from "@/server/modules/account/actions";
import { isInstalled, startupProblem } from "@/server/modules/account/service";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage() {
  if (await getViewer()) redirect("/");
  if (await startupProblem()) redirect("/configuration");
  if (!(await isInstalled())) redirect("/installation");
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Connexion</h1>
      <ActionForm action={loginAction}>
        <TextField label="Email" name="email" type="email" autoComplete="username" autoFocus />
        <TextField label="Mot de passe" name="password" type="password" autoComplete="current-password" />
        <SubmitButton>Se connecter</SubmitButton>
      </ActionForm>
      <p className="mt-6 text-sm text-ink-soft">Mot de passe oublié ? L&apos;administrateur peut vous en donner un nouveau.</p>
    </>
  );
}
