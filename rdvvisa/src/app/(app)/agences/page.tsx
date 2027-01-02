import Link from "next/link";
import { AgencyForm } from "@/components/forms/agency-form";
import { Badge } from "@/components/ui/badge";
import { AgencyLogo } from "@/components/agency-logo";
import { AgencyRequests } from "@/components/agency-requests";
import { Modal } from "@/components/ui/modal";
import { PageHeader, Panel, Table } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { PLAN } from "@/lib/constants";
import { requireAdmin } from "@/server/auth/session";
import { listRequests } from "@/server/modules/agencies/requests";
import { listAgencies } from "@/server/modules/agencies/service";

export const generateMetadata = pageTitle("Agences");

export default async function AgenciesPage() {
  const { t, stored } = await getI18n();
  await requireAdmin();
  const [requests, all] = await Promise.all([listRequests(), listAgencies()]);
  const agencies = all.filter(({ agency, clients, mailboxes }) => !agency.isInternal || clients + mailboxes > 0);
  return (
    <>
      <PageHeader title={t("Agences")} description={t("Chaque agence voit seulement ses propres clients, rendez-vous, abonnement et tickets.")}>
        <Modal trigger={t("Créer une agence")} title={t("Créer une agence")}><AgencyForm /></Modal>
      </PageHeader>
      <AgencyRequests requests={requests} />
      <Panel flush>
        <Table head={[t("Agence"), t("Clients"), t("Boîtes email"), t("À confirmer"), t("Abonnement"), t("État")]}>
          {agencies.map(({ agency, logo, plan, clients, mailboxes, toConfirm }) => (
            <tr key={agency.id}>
              <td className="min-w-48"><div className="flex items-center gap-3"><AgencyLogo agencyId={agency.id} version={logo} /><div><Link href={`/agences/${agency.id}`} className="font-semibold hover:underline">{stored(agency.name)}</Link><span className="block text-sm text-ink-soft">{[agency.contactName, agency.city].filter(Boolean).join(" · ")}</span></div></div></td>
              <td>{clients}</td><td>{mailboxes}</td><td>{toConfirm}</td>
              <td className="whitespace-nowrap">{agency.isInternal ? "-" : agency.monthlyFee ? t(PLAN[plan ?? "month"]) : t("Gratuit")}</td>
              <td>{agency.isInternal ? <Badge label="Interne" tone="neutral" /> : <Badge label={agency.active ? "Active" : "Suspendue"} tone={agency.active ? "success" : "danger"} />}</td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
