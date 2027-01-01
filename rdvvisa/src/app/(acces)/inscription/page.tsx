import { CircleCheck } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/fields";
import { getI18n, pageTitle } from "@/i18n/server";
import { CONTACT } from "@/lib/constants";
import { whatsappLink } from "@/lib/whatsapp";
import { getViewer } from "@/server/auth/session";
import { signupAction } from "@/server/modules/account/actions";
import { isInstalled, startupProblem } from "@/server/modules/account/service";

export const generateMetadata = pageTitle("Créer un compte agence", "Demandez un compte RdvVisa pour votre agence. L'accès s'ouvre après validation.");

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ envoyee?: string }> }) {
  const { t } = await getI18n();
  if (await getViewer()) redirect("/tableau-de-bord");
  if (await startupProblem()) redirect("/configuration");
  if (!(await isInstalled())) redirect("/installation");

  if ((await searchParams).envoyee) {
    return (
      <>
        <CircleCheck size={48} className="text-success" aria-hidden="true" />
        <h1 className="mt-4 text-4xl leading-tight font-semibold tracking-tight">{t("Demande envoyée")}</h1>
        <p className="mt-3 text-base text-ink-soft">{t("Nous vous contactons par téléphone ou WhatsApp pour valider votre agence. Ensuite, vous vous connectez avec votre email et le mot de passe que vous venez de choisir.")}</p>
        <p className="mt-3 text-base text-ink-soft">{t("Si cette adresse a déjà un compte, il reste inchangé : connectez-vous simplement.")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className={buttonClass({ size: "lg" })}>{t("Retour au site")}</Link>
          <a href={whatsappLink(CONTACT.whatsapp, t("Bonjour, je viens de demander un compte agence sur RdvVisa."))} target="_blank" rel="noopener" className={buttonClass({ variant: "secondary", size: "lg" })}>{t("Nous écrire sur WhatsApp")}</a>
        </div>
      </>
    );
  }

  return (
    <>
      <h1 className="text-4xl leading-tight font-semibold tracking-tight">{t("Créer un compte agence")}</h1>
      <p className="mt-2 mb-8 text-base text-ink-soft">{t("Votre accès s'ouvre après notre validation.")}</p>
      <ActionForm action={signupAction} className="grid gap-5">
        <TextField label={t("Nom de l'agence")} name="agencyName" autoComplete="organization" maxLength={100} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label={t("Responsable")} name="contactName" autoComplete="name" maxLength={100} />
          <TextField label={t("Ville")} name="city" autoComplete="address-level2" maxLength={60} />
        </div>
        <TextField label={t("Téléphone ou WhatsApp")} name="phone" type="tel" autoComplete="tel" maxLength={30} hint={t("Nous vous appelons à ce numéro pour valider.")} />
        <TextField label={t("Email")} name="email" type="email" autoComplete="username" />
        <PasswordField label={t("Mot de passe")} name="password" autoComplete="new-password" hint={t("10 caractères au minimum.")} />
        <div className="hidden" aria-hidden="true"><label>{t("Ne pas remplir")}<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <SubmitButton size="lg">{t("Envoyer ma demande")}</SubmitButton>
      </ActionForm>
      <p className="mt-8 border-t border-line pt-6 text-ink-soft">{t("Vous avez déjà un compte ?")}{" "}<Link href="/connexion" className="font-medium text-brand-700 underline underline-offset-2">{t("Se connecter")}</Link></p>
    </>
  );
}
