import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { PasswordField, TextField } from "@/components/ui/fields";
import { getI18n, pageTitle } from "@/i18n/server";
import { isOnline } from "@/server/env";
import { restoreAction, setupAction } from "@/server/modules/account/actions";
import { isInstalled, startupProblem } from "@/server/modules/account/service";

export const generateMetadata = pageTitle("Installation");

async function SetupCodeField() {
  const { t } = await getI18n();
  return <PasswordField label={t("Code d'installation")} name="code" autoComplete="off" hint={t("La valeur de SETUP_CODE, dans votre fichier reglages-vercel.env.")} />;
}

export default async function SetupPage() {
  const { t } = await getI18n();
  await connection();
  if (await startupProblem()) redirect("/configuration");
  if (await isInstalled()) redirect("/connexion");
  const online = isOnline();
  return (
    <>
      <h1 className="text-4xl leading-tight font-semibold tracking-tight">{t("Créez votre compte administrateur")}</h1>
      <p className="mt-3 mb-8 text-base text-ink-soft">{t("Ce compte gère tout : agences, abonnements, tickets et rendez-vous.")}</p>
      <ActionForm action={setupAction} className="grid gap-5">
        {online && <SetupCodeField />}
        <TextField label={t("Votre nom")} name="name" autoComplete="name" />
        <TextField label={t("Email")} name="email" type="email" autoComplete="username" />
        <PasswordField label={t("Mot de passe")} name="password" autoComplete="new-password" hint={t("10 caractères au minimum.")} />
        {!online && (
          <label className="flex items-start gap-3 rounded-lg bg-canvas p-3">
            <input type="checkbox" name="demo" defaultChecked className="mt-1 size-4 accent-brand-700" />
            <span>{t("Ajouter des données d'exemple pour découvrir RdvVisa. Vous pourrez les supprimer en un clic.")}</span>
          </label>
        )}
        <SubmitButton size="lg">{t("Créer mon compte")}</SubmitButton>
      </ActionForm>
      <details className="mt-6 border-t border-line pt-5">
        <summary className="font-medium text-brand-700">{t("J'ai déjà des données à reprendre")}</summary>
        <p className="mt-3 mb-4 text-ink-soft">{t("Choisissez le fichier téléchargé dans Réglages, sur votre autre version de RdvVisa. Vos comptes et mots de passe seront les mêmes.")}</p>
        <ActionForm action={restoreAction}>
          {online && <SetupCodeField />}
          <TextField label={t("Fichier de sauvegarde")} name="file" type="file" accept=".rdvvisa" />
          <div><SubmitButton variant="secondary">{t("Reprendre mes données")}</SubmitButton></div>
        </ActionForm>
      </details>
    </>
  );
}
