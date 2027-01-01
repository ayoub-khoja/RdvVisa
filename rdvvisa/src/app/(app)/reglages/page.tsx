import type { Metadata } from "next";
import { NotificationToggle } from "@/components/notification-toggle";
import { PasswordForm } from "@/components/password-form";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { PageHeader, Panel } from "@/components/ui/page";
import { formatDateTime } from "@/lib/dates";
import { requireUser } from "@/server/auth/session";
import { removeDemoAction } from "@/server/modules/demo/actions";
import { demoStatus } from "@/server/modules/demo/service";
import { connectMailAction, disconnectMailAction, syncMailAction } from "@/server/modules/mail/actions";
import { getMailStatus } from "@/server/modules/mail/sync";

export const metadata: Metadata = { title: "Réglages" };

export default async function SettingsPage() {
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  return (
    <>
      <PageHeader title="Réglages" description={viewer.email} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {isAdmin && <CentralMailbox />}
        <div className="grid gap-6">
          <Panel title="Alertes"><NotificationToggle /></Panel>
          <Panel title="Mot de passe"><PasswordForm /></Panel>
          {isAdmin && (
            <Panel title="Données">
              <div className="grid justify-items-start gap-3">
                <p>Téléchargez une copie complète de la base. Faites-le régulièrement : les données sont seulement sur ce PC.</p>
                <a href="/api/sauvegarde" download className={buttonClass({ variant: "secondary" })}>Télécharger une sauvegarde</a>
                {demoStatus().present && (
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

function CentralMailbox() {
  const mail = getMailStatus();
  if (mail) {
    return (
      <Panel title="Boîte centrale">
        <div className="grid gap-3">
          <p><span className="font-semibold break-all">{mail.username}</span> est connectée. RdvVisa la lit toutes les 2 minutes, sans rien y modifier.</p>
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
      <p className="mb-4 text-ink-soft">La boîte unique vers laquelle toutes les autres transfèrent leurs emails TLScontact. Son mot de passe est chiffré sur ce PC.</p>
      <ActionForm action={connectMailAction}>
        <TextField label="Adresse email" name="username" type="email" autoComplete="off" />
        <TextField label="Mot de passe d'application" name="password" type="password" autoComplete="off" hint="Avec Gmail, ce n'est pas votre mot de passe habituel : créez un « mot de passe d'application » dans votre compte Google." />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField label="Serveur IMAP" name="host" defaultValue="imap.gmail.com" />
          <TextField label="Port" name="port" inputMode="numeric" defaultValue="993" />
        </div>
        <div><SubmitButton>Connecter la boîte</SubmitButton></div>
      </ActionForm>
    </Panel>
  );
}
