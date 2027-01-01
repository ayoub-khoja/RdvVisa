import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PasswordForm } from "@/components/password-form";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

export default async function FirstPasswordPage() {
  const viewer = await requireUser();
  if (!viewer.mustChangePassword) redirect("/tableau-de-bord");
  return (
    <>
      <h1 className="text-4xl leading-tight font-semibold tracking-tight">Choisissez votre mot de passe</h1>
      <p className="mt-3 mb-8 text-base text-ink-soft">Bienvenue {viewer.name}. Remplacez le mot de passe provisoire pour continuer.</p>
      <PasswordForm currentLabel="Mot de passe provisoire" />
    </>
  );
}
