import { LogoField } from "@/components/forms/logo-field";
import { AlarmTest } from "@/components/alarm";
import { NotificationSettings } from "@/components/notifications";
import { PasswordForm } from "@/components/password-form";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/fields";
import { PageHeader, Panel } from "@/components/ui/page";
import { rich } from "@/i18n/rich";
import { getI18n, pageTitle } from "@/i18n/server";
import { PAYMENT_DELAY } from "@/lib/constants";
import { logoUrl } from "@/lib/logo";
import { isThisDeviceOn } from "@/server/auth/device";
import { requireUser } from "@/server/auth/session";
import { isOnline } from "@/server/env";
import { updateOwnAgencyAction } from "@/server/modules/agencies/actions";
import { removeDemoAction } from "@/server/modules/demo/actions";
import { demoStatus } from "@/server/modules/demo/service";
import { connectMailAction, disconnectMailAction, syncMailAction } from "@/server/modules/mail/actions";
import { getMailStatus } from "@/server/modules/mail/sync";
import { setPaymentDelayAction } from "@/server/modules/preferences/actions";
import { getPaymentDelay } from "@/server/modules/preferences/service";
import { getPublicKey } from "@/server/modules/push/service";

export const generateMetadata = pageTitle("Réglages");
/** Lire la boîte centrale peut durer. */
export const maxDuration = 60;

export default async function SettingsPage() {
  const { t } = await getI18n();
  const viewer = await requireUser();
  const delay = await getPaymentDelay();
  const isAdmin = viewer.role === "admin";
  return (
    <>
      <PageHeader title={t("Réglages")} description={viewer.email} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {viewer.role === "admin" ? <CentralMailbox /> : (
          <Panel title={t("Votre agence")}>
            <ActionForm action={updateOwnAgencyAction} className="grid gap-5">
              <TextField label={t("Nom de l'agence")} name="name" defaultValue={viewer.agencyName} maxLength={200} />
              <LogoField current={logoUrl(viewer.agencyId, viewer.agencyLogo)} />
              <div><SubmitButton>{t("Enregistrer")}</SubmitButton></div>
            </ActionForm>
          </Panel>
        )}
        <div className="grid gap-6">
          <Panel title={t("Notifications")}><NotificationSettings publicKey={await getPublicKey()} enabled={await isThisDeviceOn(viewer.userId)} /></Panel>
          <Panel title={t("Alarme sonore")}><AlarmTest /></Panel>
          {isAdmin && (
            <Panel title={t("Paiement des rendez-vous")}>
              <ActionForm action={setPaymentDelayAction}>
                <TextField key={delay} label={t("Minutes pour payer un rendez-vous")} name="minutes" type="number" inputMode="numeric" min={PAYMENT_DELAY.min} max={PAYMENT_DELAY.max} defaultValue={delay} hint={t("TLScontact laisse environ 2 heures, soit 120 minutes. Le délai part de l'heure de réception de l'email.")} />
                <div><SubmitButton>{t("Enregistrer")}</SubmitButton></div>
              </ActionForm>
            </Panel>
          )}
          <Panel title={t("Mot de passe")}><PasswordForm /></Panel>
          {isAdmin && (
            <Panel title={t("Données")}>
              <div className="grid justify-items-start gap-3">
                <p>{isOnline() ? t("Téléchargez une copie complète de la base. Faites-le régulièrement et gardez-la dans un endroit sûr.") : t("Téléchargez une copie complète de la base. Faites-le régulièrement : les données sont seulement sur ce PC.")}</p>
                <a href="/api/sauvegarde" download className={buttonClass({ variant: "secondary" })}>{t("Télécharger une sauvegarde")}</a>
                {(await demoStatus()).present && (
                  <ActionButton action={removeDemoAction} variant="danger" confirm={t("Supprimer les agences d'exemple et toutes leurs données ? Vos vraies agences ne sont pas touchées.")}>{t("Supprimer les données d'exemple")}</ActionButton>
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
  const { t, formatDateTime } = await getI18n();
  const mail = await getMailStatus();
  if (mail) {
    return (
      <Panel title={t("Boîte centrale")}>
        <div className="grid gap-3">
          <p>{rich(t("<b>{email}</b> est connectée.", { email: mail.username }), { b: (content) => <span dir="ltr" className="font-semibold break-all">{content}</span> })}{" "}{isOnline() ? t("RdvVisa la lit quand quelqu'un a le site ouvert, et une fois chaque matin.") : t("RdvVisa la lit toutes les 2 minutes.")}{" "}{t("Rien n'y est modifié.")}</p>
          <p className="text-ink-soft">{mail.lastSyncAt ? t("Dernière lecture réussie le {date}.", { date: formatDateTime(mail.lastSyncAt) }) : t("Pas encore lue.")}</p>
          {mail.lastError && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{mail.lastError}</p>}
          <div className="flex flex-wrap gap-2">
            <ActionButton action={syncMailAction} variant="secondary">{t("Lire maintenant")}</ActionButton>
            <ActionButton action={disconnectMailAction} variant="danger" confirm={t("Déconnecter la boîte centrale ?")}>{t("Déconnecter")}</ActionButton>
          </div>
        </div>
      </Panel>
    );
  }
  return (
    <Panel title={t("Boîte centrale")}>
      <p className="mb-4 text-ink-soft">{t("La boîte unique vers laquelle toutes les autres transfèrent leurs emails TLScontact. Son mot de passe est enregistré chiffré.")}</p>
      <ActionForm action={connectMailAction}>
        <TextField label={t("Adresse email")} name="username" type="email" autoComplete="off" />
        <PasswordField label={t("Mot de passe d'application")} name="password" autoComplete="off" hint={t("Avec Gmail, ce n'est pas votre mot de passe habituel : créez un « mot de passe d'application » dans votre compte Google.")} />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField label={t("Serveur IMAP")} name="host" defaultValue="imap.gmail.com" />
          <TextField label={t("Port")} name="port" inputMode="numeric" defaultValue="993" />
        </div>
        <div><SubmitButton>{t("Connecter la boîte")}</SubmitButton></div>
      </ActionForm>
    </Panel>
  );
}
