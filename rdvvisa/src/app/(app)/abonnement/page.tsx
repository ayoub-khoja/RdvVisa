import { CreditCard } from "lucide-react";
import Link from "next/link";
import { AgencyFilter } from "@/components/agency-filter";
import { AgencySubscription } from "@/components/billing/agency-subscription";
import { OfferCards } from "@/components/billing/offer-cards";
import { PriceForm } from "@/components/billing/price-form";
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
import { createChargeAction, createSubscriptionChargesAction } from "@/server/modules/billing/actions";
import { getPrices } from "@/server/modules/billing/plans";
import { billingTotals, listCharges } from "@/server/modules/billing/service";

export const generateMetadata = pageTitle("Abonnement");

const VIEWS = ["open", "late", "paid", "all"] as const;
const LABELS = { open: "À payer", late: "En retard", paid: "Payés", all: "Tous" } as const;

export default async function SubscriptionPage({ searchParams }: { searchParams: SearchParams }) {
  const { t, stored, formatDate, formatMoney } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const view = params.oneOf("vue", VIEWS) ?? "open";
  const agencyId = isAdmin ? params.integer("agence") : undefined;
  const { rows, total } = await listCharges(viewer, { view, agencyId, page: params.page });
  const totals = await billingTotals(viewer);
  const agencies = isAdmin ? (await agencyOptions()).filter((agency) => !agency.isInternal) : [];
  const prices = await getPrices();
  const figures = [
    [t("Reste à encaisser"), totals.due], [t("Dont en retard"), totals.late], [t("Encaissé ce mois"), totals.received],
  ] as const;

  return (
    <>
      <PageHeader title={isAdmin ? t("Abonnements") : t("Abonnement")}>
        {isAdmin && agencies.length > 0 && (
          <>
            <ActionButton action={createSubscriptionChargesAction} variant="secondary">{t("Créer les abonnements du mois")}</ActionButton>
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
      {viewer.role === "agency" ? (
        <AgencySubscription agencyId={viewer.agencyId} agencyName={viewer.agencyName} totals={totals} />
      ) : (
        <>
          <Figures items={figures.map(([label, value]) => ({ label, value: formatMoney(value), alert: label === t("Dont en retard") && value > 0 }))} />
          <section className="mb-10">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div><h2 className="text-xl font-semibold">{t("Vos tarifs")}</h2><p className="text-ink-soft">{t("C'est ce que chaque agence voit dans sa page Abonnement.")}</p></div>
              <Modal trigger={t("Modifier les tarifs")} title={t("Modifier les tarifs")}><PriceForm prices={prices} /></Modal>
            </div>
            <OfferCards prices={prices} />
          </section>
        </>
      )}
      <h2 className="mb-4 text-xl font-semibold">{isAdmin ? t("Échéances des agences") : t("Vos échéances")}</h2>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs label={t("Vues")} items={VIEWS.map((item) => ({ href: withQuery("/abonnement", { vue: item, agence: agencyId }), label: t(LABELS[item]), active: item === view }))} />
        {isAdmin && <AgencyFilter agencies={agencies} value={agencyId} hidden={{ vue: view }} />}
      </div>
      <Panel flush>
        {rows.length ? (
          <Table head={[t("Échéance"), ...(isAdmin ? [t("Agence")] : []), t("À payer avant le"), t("Montant"), t("Payé"), t("Statut")]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="min-w-44"><Link href={`/abonnement/${row.id}`} className="font-semibold hover:underline">{stored(row.label)}</Link></td>
                {isAdmin && <td>{row.agency}</td>}
                <td className="whitespace-nowrap">{formatDate(row.dueDate)}</td>
                <td className="whitespace-nowrap">{formatMoney(row.amount)}</td>
                <td className="whitespace-nowrap">{formatMoney(row.paid)}</td>
                <td><Badge {...CHARGE_STATUS[row.status]} /></td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon={CreditCard} title={view === "late" ? t("Aucun retard") : view === "open" ? t("Rien à payer") : t("Aucune échéance ici")} />}
        <Pagination path="/abonnement" query={{ vue: view, agence: agencyId }} page={params.page} total={total} />
      </Panel>
    </>
  );
}
