import { MessageCircle } from "lucide-react";
import { ActionButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { CHARGE_STATUS, CONTACT } from "@/lib/constants";
import { yearlyPrice } from "@/lib/plans";
import { whatsappLink } from "@/lib/whatsapp";
import { choosePlanAction } from "@/server/modules/billing/actions";
import { getPrices, getSubscription } from "@/server/modules/billing/plans";
import { OfferCards } from "./offer-cards";

/** Haut de la page Abonnement d'une agence : où elle en est, ce qu'elle doit, et les deux offres. */
export async function AgencySubscription({ agencyId, agencyName, totals }: { agencyId: number; agencyName: string; totals: { due: number; late: number } }) {
  const { t, formatDate, formatMoney } = await getI18n();
  const { isFree, plan, current } = await getSubscription(agencyId);
  const prices = await getPrices();
  const yearly = yearlyPrice(prices);
  const isYear = current ? current.isYear : plan === "year";
  return (
    <>
      <section className="mb-8 grid overflow-hidden rounded-2xl border border-line bg-surface md:grid-cols-2">
        <div className="p-6">
          <h2 className="text-sm text-ink-soft">{t("Votre abonnement")}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">{isFree && !current ? t("Accès gratuit") : isYear ? t("Offre annuelle") : t("Offre mensuelle")}{current && <Badge {...CHARGE_STATUS[current.status]} />}</p>
          <p className="mt-2 text-ink-soft">{current ? t("Période du {from} au {to}", { from: formatDate(current.firstDay), to: formatDate(current.lastDay) }) : isFree ? t("Vous n'avez rien à payer.") : t("Aucune période en cours. Choisissez votre offre ci-dessous.")}</p>
          {current && !isFree && isYear !== (plan === "year") && <p className="mt-1 font-medium">{isYear ? t("Ensuite, vous passez au mois.") : t("Ensuite, vous passez à l'année.")}</p>}
        </div>
        <div className={`border-t border-line p-6 md:border-s md:border-t-0 ${totals.late > 0 ? "bg-danger-soft" : "bg-brand-50"}`}>
          <h2 className="text-sm text-ink-soft">{t("Reste à payer")}</h2>
          <p className={`mt-1 text-2xl font-semibold tracking-tight ${totals.late > 0 ? "text-danger" : ""}`}>{formatMoney(totals.due)}</p>
          {totals.late > 0 && <p className="mt-1 font-medium text-danger">{t("Dont {amount} en retard", { amount: formatMoney(totals.late) })}</p>}
          {totals.due > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <a href={whatsappLink(CONTACT.whatsapp, t("Bonjour, je souhaite régler l'abonnement RdvVisa de {agency} : {amount}.", { agency: agencyName, amount: formatMoney(totals.due) }))} target="_blank" rel="noopener noreferrer" className={buttonClass()}><MessageCircle size={18} aria-hidden="true" />{t("Contacter RdvVisa pour payer")}</a>
              <span className="text-sm text-ink-soft">{t("Votre paiement s'affiche ici dès que RdvVisa l'a reçu.")}</span>
            </div>
          ) : <p className="mt-2 text-ink-soft">{t("Tout est payé.")}</p>}
        </div>
      </section>
      {!isFree && (
        <section className="mb-10">
          <h2 className="mb-1 text-xl font-semibold">{t("Choisissez votre offre")}</h2>
          <p className="mb-4 text-ink-soft">{t("Toutes les fonctions de RdvVisa sont comprises dans les deux.")}</p>
          <OfferCards prices={prices} selected={current || plan === "year" ? plan : undefined} actions={{
            month: (!current || plan === "year") && <ActionButton size="lg" variant="secondary" action={choosePlanAction} fields={{ plan: "month", amount: prices.monthly }} confirm={t("Choisir l'offre mensuelle à {amount} par mois ?", { amount: formatMoney(prices.monthly) })}>{t("Choisir le mois")}</ActionButton>,
            year: (!current || plan === "month") && <ActionButton size="lg" variant="secondary" action={choosePlanAction} fields={{ plan: "year", amount: yearly }} confirm={t("Choisir l'offre annuelle à {amount} ? L'échéance sera ajoutée à votre abonnement.", { amount: formatMoney(yearly) })}>{t("Choisir l'année")}</ActionButton>,
          }} />
        </section>
      )}
    </>
  );
}
