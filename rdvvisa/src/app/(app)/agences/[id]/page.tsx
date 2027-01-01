import type { Metadata } from "next";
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
import { formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { readId } from "@/lib/params";
import { requireAdmin } from "@/server/auth/session";
import { createUserAction, resetPasswordAction, setAgencyActiveAction, setUserActiveAction } from "@/server/modules/agencies/actions";
import { getAgency } from "@/server/modules/agencies/service";

export const metadata: Metadata = { title: "Agence" };

export default async function AgencyPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const data = await getAgency(await readId(params));
  if (!data) notFound();
  const { agency, members, logo } = data;
  const links = [
    { href: `/clients?agence=${agency.id}`, label: "Ses clients" },
    { href: `/rendez-vous?vue=upcoming&agence=${agency.id}`, label: "Ses rendez-vous" },
    ...(agency.isInternal ? [] : [{ href: `/paiements?vue=all&agence=${agency.id}`, label: "Ses paiements" }]),
  ];
  return (
    <>
      <Link href="/agences" className="mb-3 inline-block font-medium text-brand-700 hover:underline">Toutes les agences</Link>
      <AgencyLogo agencyId={agency.id} version={logo} className="mb-4 max-h-16 max-w-44" />
      <PageHeader title={agency.name} description={agency.isInternal ? "Vos propres clients, sans agence cliente." : <Badge label={agency.active ? "Active" : "Suspendue"} tone={agency.active ? "success" : "danger"} />}>
        {!agency.isInternal && (
          <ActionButton action={setAgencyActiveAction} fields={{ id: agency.id, active: String(!agency.active) }} variant={agency.active ? "danger" : "secondary"}
            confirm={agency.active ? `Suspendre ${agency.name} ? Ses comptes seront déconnectés. Ses données restent enregistrées.` : undefined}>
            {agency.active ? "Suspendre" : "Réactiver"}
          </ActionButton>
        )}
        <Modal variant="secondary" trigger="Modifier" title="Modifier l'agence"><AgencyForm agency={agency} logo={logo} /></Modal>
      </PageHeader>
      <div className="mb-6 flex flex-wrap gap-2">{links.map((link) => <Link key={link.href} href={link.href} className={buttonClass({ variant: "secondary" })}>{link.label}</Link>)}</div>
      {!agency.isInternal && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Panel title="Comptes de connexion" flush action={
            <Modal size="sm" variant="secondary" trigger="Ajouter un compte" title="Ajouter un compte">
              <ActionForm action={createUserAction}>
                <input type="hidden" name="agencyId" value={agency.id} />
                <TextField label="Nom" name="name" />
                <TextField label="Email" name="email" type="email" />
                <div><SubmitButton>Créer le compte</SubmitButton></div>
              </ActionForm>
            </Modal>
          }>
            <ul className="divide-y divide-line border-t border-line">
              {members.map((user) => (
                <li key={user.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <div className="min-w-48 flex-1">
                    <p className="font-semibold">{user.name} {!user.active && <Badge label="Désactivé" tone="danger" />}</p>
                    <p className="text-sm break-all text-ink-soft">{user.email}</p>
                    <p className="text-sm text-ink-soft">{user.lastLoginAt ? `Dernière connexion le ${formatDateTime(user.lastLoginAt)}` : "Jamais connecté"}</p>
                  </div>
                  <Modal size="sm" variant="secondary" trigger="Nouveau mot de passe" title={`Nouveau mot de passe pour ${user.name}`}>
                    <ActionForm action={resetPasswordAction}>
                      <input type="hidden" name="id" value={user.id} />
                      <p>L&apos;ancien mot de passe ne marchera plus et le compte sera déconnecté.</p>
                      <div><SubmitButton>Créer un mot de passe provisoire</SubmitButton></div>
                    </ActionForm>
                  </Modal>
                  <ActionButton size="sm" variant={user.active ? "danger" : "secondary"} action={setUserActiveAction} fields={{ id: user.id, active: String(!user.active) }}>{user.active ? "Désactiver" : "Réactiver"}</ActionButton>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Coordonnées">
            <dl className="grid gap-3">
              {[["Responsable", agency.contactName], ["Téléphone", agency.phone], ["Ville", agency.city], ["Abonnement", agency.monthlyFee ? `${formatMoney(agency.monthlyFee)} / mois` : "Aucun"]].map(([label, value]) => (
                <div key={label}><dt className="text-sm text-ink-soft">{label}</dt><dd className="font-medium">{value || "-"}</dd></div>
              ))}
            </dl>
          </Panel>
        </div>
      )}
    </>
  );
}
