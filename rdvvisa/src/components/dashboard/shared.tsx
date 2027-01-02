import { ArrowRight, CircleCheck, Circle } from "lucide-react";
import Link from "next/link";
import { Panel } from "@/components/ui/page";
import { getI18n } from "@/i18n/server";
import { WAITLIST_DAYS, type ClientStep } from "@/lib/constants";
import { addDays, daysBetween, today } from "@/lib/dates";
import type { Counters, endingWaitlists } from "@/server/modules/dashboard/service";

/** Ce qui attend une décision. Absent quand tout est à jour. */
export async function TodoList({ counters, unresolved, steps = {} }: { counters: Counters; unresolved: number; steps?: Partial<Record<ClientStep, number>> }) {
  const { t } = await getI18n();
  const items = [
    { value: counters.requests, label: counters.requests > 1 ? t("agences à valider") : t("agence à valider"), href: "/agences" },
    { value: counters.toConfirm, label: t("rendez-vous à confirmer"), href: "/rendez-vous" },
    { value: counters.emails, label: t("emails à vérifier"), href: "/emails" },
    { value: steps.france_visas ?? 0, label: t("comptes France-Visas à créer"), href: "/clients?statut=france_visas" },
    { value: steps.tls ?? 0, label: t("comptes TLScontact à créer"), href: "/clients?statut=tls" },
    { value: counters.silentBoxes, label: t("boîtes email à reconnecter"), href: "/boites" },
    { value: unresolved, label: t("rendez-vous passés sans résultat"), href: "/rendez-vous?vue=past" },
    { value: counters.tickets, label: t("tickets qui attendent votre réponse"), href: "/tickets" },
  ].filter((item) => item.value > 0);
  if (!items.length) return null;
  return (
    <section aria-labelledby="a-faire" className="mb-6 rounded-xl bg-brand-900 p-5 text-white">
      <h2 id="a-faire" className="text-lg font-semibold">{t("À faire maintenant")}</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="group flex h-full items-center gap-3 rounded-lg bg-brand-800 p-4 hover:bg-brand-700 focus-visible:outline-white">
              <span className="text-3xl font-semibold text-gold">{item.value}</span>
              <span className="leading-snug">{item.label}</span>
              <ArrowRight size={18} aria-hidden="true" className="ms-auto shrink-0 text-brand-100 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type Step = { title: string; text: string; href: string; done: boolean };

/** Guide de démarrage, affiché jusqu'à ce que tout soit fait. */
export async function FirstSteps({ steps }: { steps: Step[] }) {
  const { t } = await getI18n();
  const done = steps.filter((step) => step.done).length;
  if (done === steps.length) return null;
  return (
    <div className="mb-6">
      <Panel title={t("Pour bien démarrer")} flush action={<span className="text-ink-soft">{t("{done} sur {total} faits", { done, total: steps.length })}</span>}>
        <ol className="divide-y divide-line border-t border-line">
          {steps.map((step) => (
            <li key={step.title}>
              <Link href={step.href} className="flex items-center gap-4 px-5 py-3.5 hover:bg-brand-50">
                {step.done ? <CircleCheck size={24} className="shrink-0 text-success" aria-label={t("Fait")} /> : <Circle size={24} className="shrink-0 text-brand-700" aria-label={t("À faire")} />}
                <span className={step.done ? "text-ink-soft" : ""}><span className={`block ${step.done ? "line-through" : "font-semibold"}`}>{step.title}</span>{!step.done && <span className="text-ink-soft">{step.text}</span>}</span>
                {!step.done && <ArrowRight size={18} aria-hidden="true" className="ms-auto shrink-0 text-brand-700 rtl:-scale-x-100" />}
              </Link>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

export async function Waitlists({ rows }: { rows: Awaited<ReturnType<typeof endingWaitlists>> }) {
  const { t } = await getI18n();
  if (!rows.length) return null;
  return (
    <Panel title={t("Liste d'attente : fin des {days} jours", { days: WAITLIST_DAYS })} flush>
      <p className="px-5 pb-3 text-ink-soft">{t("Ces clients n'ont toujours pas de rendez-vous.")}</p>
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((client) => {
          const left = daysBetween(today(), addDays(client.waitlistedOn!, WAITLIST_DAYS));
          return (
            <li key={client.id} className="flex flex-wrap justify-between gap-2 px-5 py-3">
              <span><Link href={`/clients/${client.id}`} className="font-semibold hover:underline">{client.fullName}</Link></span>
              <span className={left < 0 ? "font-medium text-danger" : "font-medium text-warning"}>{left < 0 ? t("Dépassé de {left} j", { left: -left }) : left === 0 ? t("Dernier jour") : t("{left} j restants", { left })}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
