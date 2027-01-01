import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/fields";
import { CONTACT } from "@/lib/constants";
import { whatsappLink } from "@/lib/whatsapp";
import { getViewer } from "@/server/auth/session";
import { loginAction } from "@/server/modules/account/actions";
import { isInstalled, startupProblem } from "@/server/modules/account/service";

const PASSWORD_HELP = whatsappLink(CONTACT.whatsapp, "Bonjour, j'ai oublié mon mot de passe RdvVisa.");

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage() {
  if (await getViewer()) redirect("/tableau-de-bord");
  if (await startupProblem()) redirect("/configuration");
  if (!(await isInstalled())) redirect("/installation");
  return (
    <>
      <h1 className="text-4xl font-semibold tracking-tight">Connexion</h1>
      <p className="mt-2 mb-8 text-base text-ink-soft">Administrateur ou agence : la même page, chacun son espace.</p>
      <ActionForm action={loginAction} className="grid gap-5">
        <TextField label="Email" name="email" type="email" autoComplete="username" autoFocus />
        <PasswordField label="Mot de passe" name="password" autoComplete="current-password" />
        <SubmitButton size="lg">Se connecter</SubmitButton>
      </ActionForm>
      <div className="mt-8 grid gap-4 border-t border-line pt-6 text-ink-soft">
        <div className="grid gap-2"><strong className="text-ink">Votre agence n&apos;a pas de compte ?</strong><Link href="/inscription" className={buttonClass({ variant: "secondary", size: "lg" })}>Créer un compte agence</Link></div>
        <p><strong className="block text-ink">Mot de passe oublié ?</strong>Écrivez-nous sur <a href={PASSWORD_HELP} target="_blank" rel="noopener" className="font-medium text-brand-700 underline underline-offset-2">WhatsApp au {CONTACT.phone}</a> pour en recevoir un nouveau.</p>
      </div>
    </>
  );
}
