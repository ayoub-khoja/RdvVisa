import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { SelectField, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Panel } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { CHARGE_STATUS, PAYMENT_METHOD, keysOf } from "@/lib/constants";
import { today } from "@/lib/dates";
import { toDinars } from "@/lib/money";
import { readId } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { addPaymentAction, cancelChargeAction, deletePaymentAction, setChargeAmountAction } from "@/server/modules/billing/actions";
import { getCharge } from "@/server/modules/billing/service";

export const generateMetadata = pageTitle("Échéance");

export default async function ChargePage({ params }: { params: Promise<{ id: string }> }) {
  const { t, stored, formatDate, formatMoney } = await getI18n();
  const viewer = await requireUser();
  const charge = await getCharge(viewer, await readId(params));
  if (!charge) notFound();
  const isAdmin = viewer.role === "admin";
  const remaining = charge.cancelled ? 0 : charge.amount - charge.paid;
  return (
    <>
      <Link href="/abonnement" className="mb-3 inline-block font-medium text-brand-700 hover:underline">{isAdmin ? t("Tous les abonnements") : t("Votre abonnement")}</Link>
      <PageHeader title={stored(charge.label)} description={<Badge {...CHARGE_STATUS[charge.status]} />}>
        {isAdmin && !charge.cancelled && (
          <Modal variant="secondary" trigger={t("Modifier le montant")} title={t("Modifier le montant")}>
            <ActionForm action={setChargeAmountAction}>
              <input type="hidden" name="id" value={charge.id} />
              <TextField label={t("Montant (DT)")} name="amount" inputMode="decimal" defaultValue={toDinars(charge.amount)} />
              <div><SubmitButton>{t("Enregistrer")}</SubmitButton></div>
            </ActionForm>
          </Modal>
        )}
        {isAdmin && !charge.cancelled && charge.history.length === 0 && (
          <ActionButton action={cancelChargeAction} fields={{ id: charge.id }} variant="danger" confirm={t("Annuler cette échéance ?")}>{t("Annuler l'échéance")}</ActionButton>
        )}
      </PageHeader>
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-4 rounded-xl border border-line bg-surface px-5 py-4">
        {[...(isAdmin ? [[t("Agence"), charge.agency]] : []), [t("À payer avant le"), formatDate(charge.dueDate)], [t("Montant"), formatMoney(charge.amount)], [t("Payé"), formatMoney(charge.paid)], [t("Reste"), formatMoney(remaining)]].map(([label, value]) => (
          <div key={label}><dt className="text-sm text-ink-soft">{label}</dt><dd className="text-lg font-semibold">{value}</dd></div>
        ))}
      </dl>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title={t("Paiements reçus")} flush>
          {charge.history.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {charge.history.map((payment) => (
                <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <span><span className="font-semibold">{formatMoney(payment.amount)}</span> <span className="text-ink-soft">{t("{method}, le {date}", { method: t(PAYMENT_METHOD[payment.method]), date: formatDate(payment.paidOn) })}</span></span>
                  {isAdmin && <ActionButton size="sm" variant="danger" action={deletePaymentAction} fields={{ id: payment.id }} confirm={t("Supprimer ce paiement de {amount} ?", { amount: formatMoney(payment.amount) })}>{t("Supprimer")}</ActionButton>}
                </li>
              ))}
            </ul>
          ) : <EmptyState title={t("Aucun paiement reçu")} />}
        </Panel>
        {isAdmin && remaining > 0 && (
          <Panel title={t("Enregistrer un paiement")}>
            <ActionForm key={charge.paid} action={addPaymentAction}>
              <input type="hidden" name="chargeId" value={charge.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label={t("Montant (DT)")} name="amount" inputMode="decimal" defaultValue={toDinars(remaining)} />
                <TextField label={t("Date")} name="paidOn" type="date" defaultValue={today()} />
              </div>
              <SelectField label={t("Moyen de paiement")} name="method">{keysOf(PAYMENT_METHOD).map((method) => <option key={method} value={method}>{t(PAYMENT_METHOD[method])}</option>)}</SelectField>
              <div><SubmitButton>{t("Enregistrer le paiement")}</SubmitButton></div>
            </ActionForm>
          </Panel>
        )}
      </div>
    </>
  );
}
