import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { getI18n, pageTitle } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";

export const generateMetadata = pageTitle("Nouveau mot de passe");

export default async function FirstPasswordPage() {
  const { t } = await getI18n();
  const viewer = await requireUser();
  if (!viewer.mustChangePassword) redirect("/tableau-de-bord");
  return (
    <>
      <h1 className="text-4xl leading-tight font-semibold tracking-tight">{t("Choisissez votre mot de passe")}</h1>
      <p className="mt-3 mb-8 text-base text-ink-soft">{t("Bienvenue {name}. Remplacez le mot de passe provisoire pour continuer.", { name: viewer.name })}</p>
      <PasswordForm currentLabel="Mot de passe provisoire" />
    </>
  );
}
