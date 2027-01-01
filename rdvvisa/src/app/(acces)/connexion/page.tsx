import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/fields";
import { ltr, rich } from "@/i18n/rich";
import { getI18n, pageTitle } from "@/i18n/server";
import { CONTACT } from "@/lib/constants";
import { whatsappLink } from "@/lib/whatsapp";
import { getViewer } from "@/server/auth/session";
import { loginAction } from "@/server/modules/account/actions";
import { isInstalled, startupProblem } from "@/server/modules/account/service";

export const generateMetadata = pageTitle("Connexion");

export default async function LoginPage() {
  const { t } = await getI18n();
  if (await getViewer()) redirect("/tableau-de-bord");
  if (await startupProblem()) redirect("/configuration");
  if (!(await isInstalled())) redirect("/installation");
  return (
    <>
      <h1 className="text-4xl font-semibold tracking-tight">{t("Connexion")}</h1>
      <p className="mt-2 mb-8 text-base text-ink-soft">{t("Administrateur ou agence : la même page, chacun son espace.")}</p>
      <ActionForm action={loginAction} className="grid gap-5">
        <TextField label={t("Email")} name="email" type="email" autoComplete="username" autoFocus />
        <PasswordField label={t("Mot de passe")} name="password" autoComplete="current-password" />
        <SubmitButton size="lg">{t("Se connecter")}</SubmitButton>
      </ActionForm>
      <div className="mt-8 grid gap-4 border-t border-line pt-6 text-ink-soft">
        <div className="grid gap-2"><strong className="text-ink">{t("Votre agence n'a pas de compte ?")}</strong><Link href="/inscription" className={buttonClass({ variant: "secondary", size: "lg" })}>{t("Créer un compte agence")}</Link></div>
        <p><strong className="block text-ink">{t("Mot de passe oublié ?")}</strong>{rich(t("Écrivez-nous sur <a>WhatsApp au {phone}</a> pour en recevoir un nouveau.", { phone: ltr(CONTACT.phone) }), {
          a: (content) => <a href={whatsappLink(CONTACT.whatsapp, t("Bonjour, j'ai oublié mon mot de passe RdvVisa."))} target="_blank" rel="noopener" className="font-medium text-brand-700 underline underline-offset-2">{content}</a>,
        })}</p>
      </div>
    </>
  );
}
