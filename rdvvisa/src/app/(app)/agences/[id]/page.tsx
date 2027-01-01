import Link from "next/link";
import { notFound } from "next/navigation";
import { AgencyLogo } from "@/components/agency-logo";
import { AgencyForm } from "@/components/forms/agency-form";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { PageHeader, Panel } from "@/components/ui/page";
import { ltr } from "@/i18n/rich";
import { getI18n, pageTitle } from "@/i18n/server";
import { readId } from "@/lib/params";
import { requireAdmin } from "@/server/auth/session";
import { createUserAction, resetPasswordAction, setAgencyActiveAction, setUserActiveAction } from "@/server/modules/agencies/actions";
import { getAgency } from "@/server/modules/agencies/service";

export const generateMetadata = pageTitle("Agence");

export default async function AgencyPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, stored, formatDateTime, formatMoney } = await getI18n();
  await requireAdmin();
  const data = await getAgency(await readId(params));
  if (!data) notFound();
  const { agency, members, logo } = data;
  const links = [
    { href: `/clients?agence=${agency.id}`, label: t("Ses clients") },
    { href: `/rendez-vous?vue=upcoming&agence=${agency.id}`, label: t("Ses rendez-vous") },
    ...(agency.isInternal ? [] : [{ href: `/paiements?vue=all&agence=${agency.id}`, label: t("Ses paiements") }]),
  ];
  return (
    <>
      <Link href="/agences" className="mb-3 inline-block font-medium text-brand-700 hover:underline">{t("Toutes les agences")}</Link>
      <AgencyLogo agencyId={agency.id} version={logo} className="mb-4 max-h-16 max-w-44" />
      <PageHeader title={stored(agency.name)} description={agency.isInternal ? t("Vos propres clients, sans agence cliente.") : <Badge label={agency.active ? "Active" : "Suspendue"} tone={agency.active ? "success" : "danger"} />}>
        {!agency.isInternal && (
          <ActionButton action={setAgencyActiveAction} fields={{ id: agency.id, active: String(!agency.active) }} variant={agency.active ? "danger" : "secondary"}
            confirm={agency.active ? t("Suspendre {name} ? Ses comptes seront déconnectés. Ses données restent enregistrées.", { name: agency.name }) : undefined}>
            {agency.active ? t("Suspendre") : t("Réactiver")}
          </ActionButton>
        )}
        <Modal variant="secondary" trigger={t("Modifier")} title={t("Modifier l'agence")}><AgencyForm agency={agency} logo={logo} /></Modal>
      </PageHeader>
      <div className="mb-6 flex flex-wrap gap-2">{links.map((link) => <Link key={link.href} href={link.href} className={buttonClass({ variant: "secondary" })}>{link.label}</Link>)}</div>
      {!agency.isInternal && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Panel title={t("Comptes de connexion")} flush action={
            <Modal size="sm" variant="secondary" trigger={t("Ajouter un compte")} title={t("Ajouter un compte")}>
              <ActionForm action={createUserAction}>
                <input type="hidden" name="agencyId" value={agency.id} />
                <TextField label={t("Nom")} name="name" />
                <TextField label={t("Email")} name="email" type="email" />
                <div><SubmitButton>{t("Créer le compte")}</SubmitButton></div>
              </ActionForm>
            </Modal>
          }>
            <ul className="divide-y divide-line border-t border-line">
              {members.map((user) => (
                <li key={user.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <div className="min-w-48 flex-1">
                    <p className="font-semibold">{user.name} {!user.active && <Badge label="Désactivé" tone="danger" />}</p>
                    <p className="text-sm break-all text-ink-soft">{user.email}</p>
                    <p className="text-sm text-ink-soft">{user.lastLoginAt ? t("Dernière connexion le {date}", { date: formatDateTime(user.lastLoginAt) }) : t("Jamais connecté")}</p>
                  </div>
                  <Modal size="sm" variant="secondary" trigger={t("Nouveau mot de passe")} title={t("Nouveau mot de passe pour {name}", { name: user.name })}>
                    <ActionForm action={resetPasswordAction}>
                      <input type="hidden" name="id" value={user.id} />
                      <p>{t("L'ancien mot de passe ne marchera plus et le compte sera déconnecté.")}</p>
                      <div><SubmitButton>{t("Créer un mot de passe provisoire")}</SubmitButton></div>
                    </ActionForm>
                  </Modal>
                  <ActionButton size="sm" variant={user.active ? "danger" : "secondary"} action={setUserActiveAction} fields={{ id: user.id, active: String(!user.active) }}>{user.active ? t("Désactiver") : t("Réactiver")}</ActionButton>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title={t("Coordonnées")}>
            <dl className="grid gap-3">
              {[[t("Responsable"), agency.contactName], [t("Téléphone"), agency.phone && ltr(agency.phone)], [t("Ville"), agency.city], [t("Abonnement"), agency.monthlyFee ? t("{amount} / mois", { amount: formatMoney(agency.monthlyFee) }) : t("Aucun")]].map(([label, value]) => (
                <div key={label}><dt className="text-sm text-ink-soft">{label}</dt><dd className="font-medium">{value || "-"}</dd></div>
              ))}
            </dl>
          </Panel>
        </div>
      )}
    </>
  );
}
