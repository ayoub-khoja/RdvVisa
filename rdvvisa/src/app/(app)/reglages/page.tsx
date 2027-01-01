import type { Metadata } from "next";
import { LogoField } from "@/components/forms/logo-field";
import { NotificationToggle } from "@/components/notification-toggle";
import { PasswordForm } from "@/components/password-form";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/fields";
import { PageHeader, Panel } from "@/components/ui/page";
import { formatDateTime } from "@/lib/dates";
import { logoUrl } from "@/lib/logo";
import { requireUser } from "@/server/auth/session";
import { isOnline } from "@/server/env";
import { updateOwnAgencyAction } from "@/server/modules/agencies/actions";
import { removeDemoAction } from "@/server/modules/demo/actions";
import { demoStatus } from "@/server/modules/demo/service";
import { connectMailAction, disconnectMailAction, syncMailAction } from "@/server/modules/mail/actions";
import { getMailStatus } from "@/server/modules/mail/sync";

export const metadata: Metadata = { title: "Réglages" };
/** Lire la boîte centrale peut durer. */
export const maxDuration = 60;

export default async function SettingsPage() {
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  return (
    <>
      <PageHeader title="Réglages" description={viewer.email} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {viewer.role === "admin" ? <CentralMailbox /> : (
          <Panel title="Votre agence">
            <ActionForm action={updateOwnAgencyAction} className="grid gap-5">
              <TextField label="Nom de l'agence" name="name" defaultValue={viewer.agencyName} maxLength={200} />
              <LogoField current={logoUrl(viewer.agencyId, viewer.agencyLogo)} />
              <div><SubmitButton>Enregistrer</SubmitButton></div>
            </ActionForm>
          </Panel>
        )}
        <div className="grid gap-6">
          <Panel title="Alertes"><NotificationToggle /></Panel>
          <Panel title="Mot de passe"><PasswordForm /></Panel>
          {isAdmin && (
            <Panel title="Données">
              <div className="grid justify-items-start gap-3">
                <p>Téléchargez une copie complète de la base. Faites-le régulièrement{isOnline() ? " et gardez-la dans un endroit sûr." : " : les données sont seulement sur ce PC."}</p>
                <a href="/api/sauvegarde" download className={buttonClass({ variant: "secondary" })}>Télécharger une sauvegarde</a>
                {(await demoStatus()).present && (
                  <ActionButton action={removeDemoAction} variant="danger" confirm="Supprimer les agences d'exemple et toutes leurs données ? Vos vraies agences ne sont pas touchées.">Supprimer les données d&apos;exemple</ActionButton>
                )}
              </div>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

async function CentralMailbox() {
  const mail = await getMailStatus();
  if (mail) {
    return (
      <Panel title="Boîte centrale">
        <div className="grid gap-3">
          <p><span className="font-semibold break-all">{mail.username}</span> est connectée. {isOnline() ? "RdvVisa la lit quand quelqu'un a le site ouvert, et une fois chaque matin." : "RdvVisa la lit toutes les 2 minutes."} Rien n&apos;y est modifié.</p>
          <p className="text-ink-soft">{mail.lastSyncAt ? `Dernière lecture réussie le ${formatDateTime(mail.lastSyncAt)}.` : "Pas encore lue."}</p>
          {mail.lastError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{mail.lastError}</p>}
          <div className="flex flex-wrap gap-2">
            <ActionButton action={syncMailAction} variant="secondary">Lire maintenant</ActionButton>
            <ActionButton action={disconnectMailAction} variant="danger" confirm="Déconnecter la boîte centrale ?">Déconnecter</ActionButton>
          </div>
        </div>
      </Panel>
    );
  }
  return (
    <Panel title="Boîte centrale">
      <p className="mb-4 text-ink-soft">La boîte unique vers laquelle toutes les autres transfèrent leurs emails TLScontact. Son mot de passe est enregistré chiffré.</p>
      <ActionForm action={connectMailAction}>
        <TextField label="Adresse email" name="username" type="email" autoComplete="off" />
        <PasswordField label="Mot de passe d'application" name="password" autoComplete="off" hint="Avec Gmail, ce n'est pas votre mot de passe habituel : créez un « mot de passe d'application » dans votre compte Google." />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField label="Serveur IMAP" name="host" defaultValue="imap.gmail.com" />
          <TextField label="Port" name="port" inputMode="numeric" defaultValue="993" />
        </div>
        <div><SubmitButton>Connecter la boîte</SubmitButton></div>
      </ActionForm>
    </Panel>
  );
}
