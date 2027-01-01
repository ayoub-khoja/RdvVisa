import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/fields";
import { setupAction } from "@/server/modules/account/actions";
import { isInstalled } from "@/server/modules/account/service";

export const metadata: Metadata = { title: "Installation" };

export default async function SetupPage() {
  await connection();
  if (isInstalled()) redirect("/connexion");
  return (
    <>
      <h1 className="text-2xl font-semibold">Créez votre compte administrateur</h1>
      <p className="mt-2 mb-6 text-ink-soft">Ce compte gère tout : agences, paiements, tickets et rendez-vous.</p>
      <ActionForm action={setupAction}>
        <TextField label="Votre nom" name="name" autoComplete="name" autoFocus />
        <TextField label="Email" name="email" type="email" autoComplete="username" />
        <TextField label="Mot de passe" name="password" type="password" autoComplete="new-password" hint="10 caractères au minimum." />
        <label className="flex items-start gap-3 rounded-lg bg-canvas p-3">
          <input type="checkbox" name="demo" defaultChecked className="mt-1 size-4 accent-brand-700" />
          <span>Ajouter des données d&apos;exemple pour découvrir RdvVisa. Vous pourrez les supprimer en un clic.</span>
        </label>
        <SubmitButton>Créer mon compte</SubmitButton>
      </ActionForm>
    </>
  );
}
