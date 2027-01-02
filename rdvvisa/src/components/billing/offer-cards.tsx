import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { getI18n } from "@/i18n/server";
import type { Plan } from "@/lib/constants";
import { yearlyPrice, type Prices } from "@/lib/plans";

/** Les deux offres côte à côte. Sous chacune, `action` : un bouton pour l'agence, rien pour l'administrateur. */
export async function OfferCards({ prices, selected, actions }: { prices: Prices; selected?: Plan; actions?: Partial<Record<Plan, ReactNode>> }) {
  const { t, formatMoney } = await getI18n();
  const yearly = yearlyPrice(prices);
  const perMonth = Math.round(yearly / 12_000) * 1000;
  const saving = prices.yearlyDiscount;
  const mine = (plan: Plan) => selected === plan && (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-semibold ${plan === "year" ? "bg-white text-brand-900" : "bg-brand-50 text-brand-700"}`}><Check size={15} aria-hidden="true" />{t("Votre offre")}</span>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className={`flex flex-col rounded-2xl border bg-surface p-6 ${selected === "month" ? "border-brand-700 ring-1 ring-brand-700" : "border-line"}`}>
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-semibold">{t("Par mois")}</h3>{mine("month")}</div>
        <p className="mt-5 flex flex-wrap items-baseline gap-x-2"><span className="text-5xl font-semibold tracking-tight">{formatMoney(prices.monthly)}</span><span className="text-ink-soft">{t("/ mois")}</span></p>
        <p className="mt-3 mb-6 text-ink-soft">{t("Vous réglez au début de chaque mois.")}</p>
        <div className="mt-auto grid">{actions?.month}</div>
      </section>
      <section className={`relative flex flex-col overflow-hidden rounded-2xl bg-brand-900 p-6 text-white ${selected === "year" ? "ring-2 ring-gold ring-offset-2 ring-offset-canvas" : ""}`}>
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold">{t("Par an")}</h3>
          <span className="flex flex-wrap gap-2">
            {mine("year")}
            {saving > 0 && <span className="rounded-md bg-gold px-2 py-0.5 text-sm font-semibold text-brand-950">{t("{amount} d'économie", { amount: formatMoney(saving) })}</span>}
          </span>
        </div>
        <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-5xl font-semibold tracking-tight">{formatMoney(yearly)}</span><span className="text-brand-100">{t("/ an")}</span>
          {saving > 0 && <s className="text-lg text-brand-100"><span className="sr-only">{t("Au lieu de")} </span>{formatMoney(prices.monthly * 12)}</s>}
        </p>
        <p className="mt-3 mb-6 text-brand-100">{t("Un seul paiement pour douze mois, soit environ {amount} par mois.", { amount: formatMoney(perMonth) })}</p>
        <div className="mt-auto grid">{actions?.year}</div>
      </section>
    </div>
  );
}
