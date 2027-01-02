"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/fields";
import { useI18n } from "@/i18n/client";
import { parseMoney, toDinars } from "@/lib/money";
import { yearlyPrice, type Prices } from "@/lib/plans";
import { setPricesAction } from "@/server/modules/billing/actions";

/** Prix du mois et remise de l'année ; le prix de l'année se calcule pendant la saisie. */
export function PriceForm({ prices }: { prices: Prices }) {
  const { t, formatMoney } = useI18n();
  const [monthly, setMonthly] = useState(toDinars(prices.monthly));
  const [discount, setDiscount] = useState(toDinars(prices.yearlyDiscount));
  const typed = { monthly: parseMoney(monthly), yearlyDiscount: parseMoney(discount) };
  const yearly = typed.monthly !== null && typed.yearlyDiscount !== null ? yearlyPrice(typed as Prices) : null;
  return (
    <ActionForm action={setPricesAction}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t("Prix par mois (DT)")} name="monthly" inputMode="decimal" value={monthly} onChange={(event) => setMonthly(event.target.value)} />
        <TextField label={t("Remise sur l'année (DT)")} name="yearlyDiscount" inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} />
      </div>
      <p aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-brand-50 px-4 py-3">
        <span>{t("Prix pour un an")}</span><span className="text-2xl font-semibold tracking-tight">{yearly !== null && yearly > 0 ? formatMoney(yearly) : "-"}</span>
      </p>
      <p className="text-sm text-ink-soft">{t("Ces tarifs valent pour toutes les agences et pour les prochaines échéances. Celles déjà créées gardent leur montant.")}</p>
      <div><SubmitButton>{t("Enregistrer les tarifs")}</SubmitButton></div>
    </ActionForm>
  );
}
