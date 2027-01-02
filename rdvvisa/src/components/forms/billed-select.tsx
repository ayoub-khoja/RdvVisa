import { SelectField } from "@/components/ui/fields";
import { getI18n } from "@/i18n/server";
import { getPrices } from "@/server/modules/billing/plans";

/** L'agence paie le tarif commun, ou son accès est gratuit. */
export async function BilledSelect({ billed }: { billed: boolean }) {
  const { t, formatMoney } = await getI18n();
  const { monthly } = await getPrices();
  return (
    <SelectField label={t("Abonnement")} name="billed" defaultValue={billed ? "yes" : "no"}>
      <option value="yes">{t("Payant, {amount} / mois", { amount: formatMoney(monthly) })}</option>
      <option value="no">{t("Gratuit")}</option>
    </SelectField>
  );
}
