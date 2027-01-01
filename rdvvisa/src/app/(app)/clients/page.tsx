import { ChevronDown, Users } from "lucide-react";
import Link from "next/link";
import { AgencyFilter } from "@/components/agency-filter";
import { AgencyLogo } from "@/components/agency-logo";
import { DirectClientsNotice } from "@/components/direct-clients";
import { ClientForm, ImportClientsForm } from "@/components/forms/client-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, SearchForm, Table, Tabs, withQuery, type Query } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { CLIENT_STATUS, keysOf } from "@/lib/constants";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { clientsByAgency, listClients, type ClientRow } from "@/server/modules/clients/service";
import { clientCounts } from "@/server/modules/dashboard/service";
import { mailboxOptions } from "@/server/modules/mail/mailboxes";
import { isReceptionReady } from "@/server/modules/mail/reception";

export const generateMetadata = pageTitle("Clients");

const STATUSES = keysOf(CLIENT_STATUS);
const PER_AGENCY = 10;
/** Au-delà, les sections arrivent fermées : la liste des agences tient sur un écran. */
const OPEN_GROUPS = 3;

type ClientGroup = Awaited<ReturnType<typeof clientsByAgency>>[number];

export default async function ClientsPage({ searchParams }: { searchParams: SearchParams }) {
  const { t } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const status = params.oneOf("statut", STATUSES);
  const agencyId = isAdmin ? params.integer("agence") : undefined;
  const q = params.text("q");
  // L'administrateur voit ses clients rangés par agence, puis la liste complète de celle qu'il choisit.
  const groups = isAdmin && !agencyId ? await clientsByAgency(viewer, { q, status }, PER_AGENCY) : null;
  const { rows, total } = groups ? { rows: [], total: 0 } : await listClients(viewer, { q, status, agencyId, page: params.page });
  const agencies = isAdmin ? await agencyOptions() : undefined;
  // Un nouveau client a toujours une agence : sans elle, personne ne recevrait ses alertes.
  const owners = agencies?.filter((agency) => !agency.isInternal);
  const counts = agencyId ? {} : await clientCounts(viewer);

  return (
    <>
      <PageHeader title={t("Clients")}>
        {owners?.length === 0 ? <Link href="/agences" className={buttonClass()}>{t("Créer une agence")}</Link> : <>
        <Modal variant="secondary" trigger={t("Importer une liste")} title={t("Importer des clients")}><ImportClientsForm agencies={owners} /></Modal>
        <Modal trigger={t("Ajouter un client")} title={t("Ajouter un client")}><ClientForm agencies={owners} mailboxes={await mailboxOptions(viewer)} ownAddress={isReceptionReady()} /></Modal>
        </>}
      </PageHeader>
      {isAdmin && <DirectClientsNotice />}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs label={t("Statut")} items={[
          { href: withQuery("/clients", { q, agence: agencyId }), label: t("Tous"), active: !status },
          ...STATUSES.map((item) => ({ href: withQuery("/clients", { statut: item, q, agence: agencyId }), label: t(CLIENT_STATUS[item].label), active: item === status, count: counts[item] })),
        ]} />
        <SearchForm label={t("Nom, référence ou téléphone")} value={q} hidden={{ statut: status, agence: agencyId }} />
        {agencies && <AgencyFilter agencies={agencies} value={agencyId} hidden={{ statut: status, q }} />}
      </div>
      {groups ? <Groups groups={groups} query={{ q, statut: status }} /> : (
        <Panel flush>
          {rows.length ? <ClientTable rows={rows} /> : (
            <EmptyState icon={Users} title={q || status || agencyId ? t("Aucun client ne correspond") : t("Aucun client pour l'instant")}>
              {!q && !status && !agencyId && <p>{t("Ajoutez un client, ou importez toute votre liste d'un coup.")}</p>}
            </EmptyState>
          )}
          <Pagination path="/clients" query={{ q, statut: status, agence: agencyId }} page={params.page} total={total} />
        </Panel>
      )}
    </>
  );
}

async function ClientTable({ rows }: { rows: ClientRow[] }) {
  const { t, formatDate } = await getI18n();
  return (
    <Table head={[t("Client"), t("Référence"), t("Boîte email"), t("Inscrit le"), t("Statut")]}>
      {rows.map((row) => (
        <tr key={row.id}>
          <td className="min-w-44"><Link href={`/clients/${row.id}`} className="font-semibold hover:underline">{row.fullName}</Link><span className="block text-sm text-ink-soft">{row.phone}</span></td>
          <td>{row.reference || "-"}</td>
          <td className="break-words">{row.address ?? row.mailbox ?? "-"}</td>
          <td className="whitespace-nowrap">{row.waitlistedOn ? formatDate(row.waitlistedOn) : "-"}</td>
          <td><Badge {...CLIENT_STATUS[row.status]} /></td>
        </tr>
      ))}
    </Table>
  );
}

/** Une section par agence. Une recherche ouvre toutes celles qui ont un résultat. */
async function Groups({ groups, query }: { groups: ClientGroup[]; query: Query }) {
  const { t, stored } = await getI18n();
  const searching = Object.values(query).some(Boolean);
  if (!groups.length) return <Panel flush><EmptyState icon={Users} title={t("Aucun client ne correspond")} /></Panel>;
  return (
    <div className="grid gap-4">
      {groups.map((group) => (
        // La clé change avec la recherche : les sections reprennent alors leur ouverture d'origine.
        <details key={`${group.id} ${JSON.stringify(query)}`} open={group.total > 0 && (searching || groups.length <= OPEN_GROUPS)} className="group min-w-0 overflow-hidden rounded-xl border border-line bg-surface">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 hover:bg-brand-50 [&::-webkit-details-marker]:hidden">
            <AgencyLogo agencyId={group.id} version={group.logo} />
            <h2 className="min-w-0 text-lg font-semibold break-words">{stored(group.name)}</h2>
            <span className="ms-auto shrink-0 rounded-full bg-brand-100 px-3 py-0.5 font-semibold whitespace-nowrap text-brand-800">{group.total > 1 ? t("{count} clients", { count: group.total }) : t("{count} client", { count: group.total })}</span>
            <ChevronDown size={20} aria-hidden="true" className="shrink-0 text-ink-soft transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-line">
            {group.rows.length ? <ClientTable rows={group.rows} /> : <p className="px-5 py-4 text-ink-soft">{t("Aucun client pour l'instant")}</p>}
            {group.total > group.rows.length && <p className="border-t border-line px-5 py-3"><Link href={withQuery("/clients", { ...query, agence: group.id })} className="font-medium text-brand-700 hover:underline">{t("Voir les {count} clients", { count: group.total })}</Link></p>}
          </div>
        </details>
      ))}
    </div>
  );
}
