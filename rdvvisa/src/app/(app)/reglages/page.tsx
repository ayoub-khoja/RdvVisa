import { LogoField } from "@/components/forms/logo-field";
import { AlarmSettings } from "@/components/alarm";
import { NotificationSettings } from "@/components/notifications";
import { PasswordForm } from "@/components/password-form";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { PageHeader, Panel } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { CLIENT_MAIL_DOMAIN, PAYMENT_DELAY } from "@/lib/constants";
import { logoUrl } from "@/lib/logo";
import { isThisDeviceOn } from "@/server/auth/device";
import { requireUser } from "@/server/auth/session";
import { isOnline, missingReception } from "@/server/env";
import { updateOwnAgencyAction } from "@/server/modules/agencies/actions";
import { removeDemoAction } from "@/server/modules/demo/actions";
import { demoStatus } from "@/server/modules/demo/service";
import { checkReceptionAction } from "@/server/modules/mail/actions";
import { addressTotals } from "@/server/modules/mail/addresses";
import { setPaymentDelayAction } from "@/server/modules/preferences/actions";
import { getPaymentDelay } from "@/server/modules/preferences/service";
import { getPublicKey } from "@/server/modules/push/service";

export const generateMetadata = pageTitle("Réglages");

export default async function SettingsPage() {
  const { t } = await getI18n();
  const viewer = await requireUser();
  const delay = await getPaymentDelay();
  const isAdmin = viewer.role === "admin";
  return (
    <>
      <PageHeader title={t("Réglages")} description={viewer.email} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {viewer.role === "admin" ? <ClientAddresses /> : (
          <Panel title={t("Votre agence")}>
            <ActionForm action={updateOwnAgencyAction} className="grid gap-5">
              <TextField label={t("Nom de l'agence")} name="name" defaultValue={viewer.agencyName} maxLength={200} />
              <LogoField current={logoUrl(viewer.agencyId, viewer.agencyLogo)} />
              <div><SubmitButton>{t("Enregistrer")}</SubmitButton></div>
            </ActionForm>
          </Panel>
        )}
        <div className="grid gap-6">
          <Panel title={t("Notifications")}><NotificationSettings publicKey={await getPublicKey()} enabled={await isThisDeviceOn(viewer.userId)} role={viewer.role} /></Panel>
          {!isAdmin && <Panel title={t("Alarme sonore")}><AlarmSettings /></Panel>}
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
                <p>{isOnline() ? t("Téléchargez une copie complète de la base. Faites-le régulièrement et gardez-la dans un endroit sûr.") : t("Téléchargez une copie complète de la base. Faites-le régulièrement : les données sont seulement sur ce PC.")} {t("Les passeports n'y sont pas : ils restent seulement sur RdvVisa.")}</p>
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

async function ClientAddresses() {
  const { t, formatDateTime } = await getI18n();
  const missing = missingReception();
  const { total, lastEmailAt } = await addressTotals();
  return (
    <Panel title={t("Adresses des clients")}>
      <div className="grid justify-items-start gap-3">
        <p className="text-ink-soft">{t("Chaque client peut avoir sa propre adresse en @{domain}. Ses emails arrivent dans sa fiche, sans boîte ni mot de passe à gérer.", { domain: CLIENT_MAIL_DOMAIN })}</p>
        {missing.length ? <p className="rounded-lg bg-warning-soft px-3 py-2 text-warning">{t("Pas encore activé. Il manque dans Vercel : {names}.", { names: missing.join(", ") })}</p> : (
          <>
            <p>{t("{total} adresse(s) créée(s).", { total })}{" "}{lastEmailAt ? t("Dernier email reçu le {date}.", { date: formatDateTime(lastEmailAt) }) : t("Aucun email reçu pour l'instant.")}</p>
            <ActionButton action={checkReceptionAction} variant="secondary">{t("Vérifier la réception")}</ActionButton>
          </>
        )}
      </div>
    </Panel>
  );
}
