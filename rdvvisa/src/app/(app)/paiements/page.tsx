import type { Metadata } from "next";
import Link from "next/link";
import { AgencyFilter } from "@/components/agency-filter";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, Table, Tabs, withQuery } from "@/components/ui/page";
import { CHARGE_STATUS } from "@/lib/constants";
import { formatDate, today } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { createChargeAction, createMonthlyChargesAction } from "@/server/modules/billing/actions";
import { billingTotals, listCharges } from "@/server/modules/billing/service";

export const metadata: Metadata = { title: "Paiements" };

const VIEWS = ["open", "late", "paid", "all"] as const;
const LABELS = { open: "À payer", late: "En retard", paid: "Payés", all: "Tous" };

export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const view = params.oneOf("vue", VIEWS) ?? "open";
  const agencyId = isAdmin ? params.integer("agence") : undefined;
  const { rows, total } = await listCharges(viewer, { view, agencyId, page: params.page });
  const totals = await billingTotals(viewer);
  const agencies = isAdmin ? (await agencyOptions()).filter((agency) => !agency.isInternal) : [];
  const figures = [
    [isAdmin ? "Reste à encaisser" : "Reste à payer", totals.due], ["Dont en retard", totals.late], [isAdmin ? "Encaissé ce mois" : "Payé ce mois", totals.received],
  ] as const;

  return (
    <>
      <PageHeader title="Paiements">
        {isAdmin && agencies.length > 0 && (
          <>
            <ActionButton action={createMonthlyChargesAction} variant="secondary">Créer les abonnements du mois</ActionButton>
            <Modal trigger="Ajouter une échéance" title="Ajouter une échéance">
              <ActionForm action={createChargeAction}>
                <AgencySelect agencies={agencies} defaultValue={agencyId} />
                <TextField label="Libellé" name="label" placeholder="Mise en service" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Montant (DT)" name="amount" inputMode="decimal" />
                  <TextField label="À payer avant le" name="dueDate" type="date" defaultValue={today()} />
                </div>
                <div><SubmitButton>Ajouter</SubmitButton></div>
              </ActionForm>
            </Modal>
          </>
        )}
      </PageHeader>
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-4 rounded-xl border border-line bg-surface px-5 py-4">
        {figures.map(([label, value]) => <div key={label}><dt className="text-sm text-ink-soft">{label}</dt><dd className="text-xl font-semibold">{formatMoney(value)}</dd></div>)}
      </dl>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs label="Vues" items={VIEWS.map((item) => ({ href: withQuery("/paiements", { vue: item, agence: agencyId }), label: LABELS[item], active: item === view }))} />
        {isAdmin && <AgencyFilter agencies={agencies} value={agencyId} hidden={{ vue: view }} />}
      </div>
      <Panel flush>
        {rows.length ? (
          <Table head={["Échéance", ...(isAdmin ? ["Agence"] : []), "À payer avant le", "Montant", "Payé", "Statut"]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="min-w-44"><Link href={`/paiements/${row.id}`} className="font-semibold hover:underline">{row.label}</Link></td>
                {isAdmin && <td>{row.agency}</td>}
                <td className="whitespace-nowrap">{formatDate(row.dueDate)}</td>
                <td className="whitespace-nowrap">{formatMoney(row.amount)}</td>
                <td className="whitespace-nowrap">{formatMoney(row.paid)}</td>
                <td><Badge {...CHARGE_STATUS[row.status]} /></td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState title={view === "late" ? "Aucun retard" : view === "open" ? "Rien à payer" : "Aucune échéance ici"} />}
        <Pagination path="/paiements" query={{ vue: view, agence: agencyId }} page={params.page} total={total} />
      </Panel>
    </>
  );
}
