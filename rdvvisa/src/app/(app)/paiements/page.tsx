import { CreditCard } from "lucide-react";
import Link from "next/link";
import { AgencyFilter } from "@/components/agency-filter";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Figures, PageHeader, Pagination, Panel, Table, Tabs, withQuery } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { CHARGE_STATUS } from "@/lib/constants";
import { today } from "@/lib/dates";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { createChargeAction, createMonthlyChargesAction } from "@/server/modules/billing/actions";
import { billingTotals, listCharges } from "@/server/modules/billing/service";

export const generateMetadata = pageTitle("Paiements");

const VIEWS = ["open", "late", "paid", "all"] as const;
const LABELS = { open: "À payer", late: "En retard", paid: "Payés", all: "Tous" } as const;

export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const { t, stored, formatDate, formatMoney } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const view = params.oneOf("vue", VIEWS) ?? "open";
  const agencyId = isAdmin ? params.integer("agence") : undefined;
  const { rows, total } = await listCharges(viewer, { view, agencyId, page: params.page });
  const totals = await billingTotals(viewer);
  const agencies = isAdmin ? (await agencyOptions()).filter((agency) => !agency.isInternal) : [];
  const figures = [
    [isAdmin ? t("Reste à encaisser") : t("Reste à payer"), totals.due], [t("Dont en retard"), totals.late], [isAdmin ? t("Encaissé ce mois") : t("Payé ce mois"), totals.received],
  ] as const;

  return (
    <>
      <PageHeader title={t("Paiements")}>
        {isAdmin && agencies.length > 0 && (
          <>
            <ActionButton action={createMonthlyChargesAction} variant="secondary">{t("Créer les abonnements du mois")}</ActionButton>
            <Modal trigger={t("Ajouter une échéance")} title={t("Ajouter une échéance")}>
              <ActionForm action={createChargeAction}>
                <AgencySelect agencies={agencies} defaultValue={agencyId} />
                <TextField label={t("Libellé")} name="label" placeholder={t("Mise en service")} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label={t("Montant (DT)")} name="amount" inputMode="decimal" />
                  <TextField label={t("À payer avant le")} name="dueDate" type="date" defaultValue={today()} />
                </div>
                <div><SubmitButton>{t("Ajouter")}</SubmitButton></div>
              </ActionForm>
            </Modal>
          </>
        )}
      </PageHeader>
      <Figures items={figures.map(([label, value]) => ({ label, value: formatMoney(value), alert: label === t("Dont en retard") && value > 0 }))} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs label={t("Vues")} items={VIEWS.map((item) => ({ href: withQuery("/paiements", { vue: item, agence: agencyId }), label: t(LABELS[item]), active: item === view }))} />
        {isAdmin && <AgencyFilter agencies={agencies} value={agencyId} hidden={{ vue: view }} />}
      </div>
      <Panel flush>
        {rows.length ? (
          <Table head={[t("Échéance"), ...(isAdmin ? [t("Agence")] : []), t("À payer avant le"), t("Montant"), t("Payé"), t("Statut")]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="min-w-44"><Link href={`/paiements/${row.id}`} className="font-semibold hover:underline">{stored(row.label)}</Link></td>
                {isAdmin && <td>{row.agency}</td>}
                <td className="whitespace-nowrap">{formatDate(row.dueDate)}</td>
                <td className="whitespace-nowrap">{formatMoney(row.amount)}</td>
                <td className="whitespace-nowrap">{formatMoney(row.paid)}</td>
                <td><Badge {...CHARGE_STATUS[row.status]} /></td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon={CreditCard} title={view === "late" ? t("Aucun retard") : view === "open" ? t("Rien à payer") : t("Aucune échéance ici")} />}
        <Pagination path="/paiements" query={{ vue: view, agence: agencyId }} page={params.page} total={total} />
      </Panel>
    </>
  );
}
