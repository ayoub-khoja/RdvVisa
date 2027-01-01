import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AgencyFilter } from "@/components/agency-filter";
import { ClientForm, ImportClientsForm } from "@/components/forms/client-form";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, SearchForm, Table, Tabs, withQuery } from "@/components/ui/page";
import { CLIENT_STATUS, keysOf } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { listClients } from "@/server/modules/clients/service";
import { clientCounts } from "@/server/modules/dashboard/service";
import { mailboxOptions } from "@/server/modules/mail/mailboxes";

export const metadata: Metadata = { title: "Clients" };

const STATUSES = keysOf(CLIENT_STATUS);

export default async function ClientsPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const status = params.oneOf("statut", STATUSES);
  const agencyId = isAdmin ? params.integer("agence") : undefined;
  const q = params.text("q");
  const { rows, total } = await listClients(viewer, { q, status, agencyId, page: params.page });
  const agencies = isAdmin ? await agencyOptions() : undefined;
  const counts = agencyId ? {} : await clientCounts(viewer);

  return (
    <>
      <PageHeader title="Clients">
        <Modal variant="secondary" trigger="Importer une liste" title="Importer des clients"><ImportClientsForm agencies={agencies} /></Modal>
        <Modal trigger="Ajouter un client" title="Ajouter un client"><ClientForm agencies={agencies} mailboxes={await mailboxOptions(viewer)} /></Modal>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs label="Statut" items={[
          { href: withQuery("/clients", { q, agence: agencyId }), label: "Tous", active: !status },
          ...STATUSES.map((item) => ({ href: withQuery("/clients", { statut: item, q, agence: agencyId }), label: CLIENT_STATUS[item].label, active: item === status, count: counts[item] })),
        ]} />
        <SearchForm label="Nom, référence ou téléphone" value={q} hidden={{ statut: status, agence: agencyId }} />
        {agencies && <AgencyFilter agencies={agencies} value={agencyId} hidden={{ statut: status, q }} />}
      </div>
      <Panel flush>
        {rows.length ? (
          <Table head={["Client", "Référence", ...(isAdmin ? ["Agence"] : []), "Boîte email", "Inscrit le", "Statut"]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="min-w-44"><Link href={`/clients/${row.id}`} className="font-semibold hover:underline">{row.fullName}</Link><span className="block text-sm text-ink-soft">{row.phone}</span></td>
                <td>{row.reference || "-"}</td>
                {isAdmin && <td>{row.agency}</td>}
                <td>{row.mailbox ?? "-"}</td>
                <td className="whitespace-nowrap">{row.waitlistedOn ? formatDate(row.waitlistedOn) : "-"}</td>
                <td><Badge {...CLIENT_STATUS[row.status]} /></td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState icon={Users} title={q || status || agencyId ? "Aucun client ne correspond" : "Aucun client pour l'instant"}>
            {!q && !status && !agencyId && <p>Ajoutez un client, ou importez toute votre liste d&apos;un coup.</p>}
          </EmptyState>
        )}
        <Pagination path="/clients" query={{ q, statut: status, agence: agencyId }} page={params.page} total={total} />
      </Panel>
    </>
  );
}
