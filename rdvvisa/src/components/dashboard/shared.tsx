import { ArrowRight, CircleCheck, Circle } from "lucide-react";
import Link from "next/link";
import { Panel } from "@/components/ui/page";
import { WAITLIST_DAYS } from "@/lib/constants";
import { addDays, daysBetween, today } from "@/lib/dates";
import type { Counters, endingWaitlists } from "@/server/modules/dashboard/service";

/** Ce qui attend une décision. Absent quand tout est à jour. */
export function TodoList({ counters, unresolved }: { counters: Counters; unresolved: number }) {
  const items = [
    { value: counters.requests, label: counters.requests > 1 ? "agences à valider" : "agence à valider", href: "/agences" },
    { value: counters.toConfirm, label: "rendez-vous à confirmer", href: "/rendez-vous" },
    { value: counters.emails, label: "emails à vérifier", href: "/emails" },
    { value: unresolved, label: "rendez-vous passés sans résultat", href: "/rendez-vous?vue=past" },
    { value: counters.tickets, label: "tickets qui attendent votre réponse", href: "/tickets" },
  ].filter((item) => item.value > 0);
  if (!items.length) return null;
  return (
    <section aria-labelledby="a-faire" className="mb-6 rounded-xl bg-brand-900 p-5 text-white">
      <h2 id="a-faire" className="text-lg font-semibold">À faire maintenant</h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="group flex h-full items-center gap-3 rounded-lg bg-brand-800 p-4 hover:bg-brand-700 focus-visible:outline-white">
              <span className="text-3xl font-semibold text-gold">{item.value}</span>
              <span className="leading-snug">{item.label}</span>
              <ArrowRight size={18} aria-hidden="true" className="ml-auto shrink-0 text-brand-100 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type Step = { title: string; text: string; href: string; done: boolean };

/** Guide de démarrage, affiché jusqu'à ce que tout soit fait. */
export function FirstSteps({ steps }: { steps: Step[] }) {
  const done = steps.filter((step) => step.done).length;
  if (done === steps.length) return null;
  return (
    <div className="mb-6">
      <Panel title="Pour bien démarrer" flush action={<span className="text-ink-soft">{done} sur {steps.length} fait{done > 1 ? "s" : ""}</span>}>
        <ol className="divide-y divide-line border-t border-line">
          {steps.map((step) => (
            <li key={step.title}>
              <Link href={step.href} className="flex items-center gap-4 px-5 py-3.5 hover:bg-brand-50">
                {step.done ? <CircleCheck size={24} className="shrink-0 text-success" aria-label="Fait" /> : <Circle size={24} className="shrink-0 text-brand-700" aria-label="À faire" />}
                <span className={step.done ? "text-ink-soft" : ""}><span className={`block ${step.done ? "line-through" : "font-semibold"}`}>{step.title}</span>{!step.done && <span className="text-ink-soft">{step.text}</span>}</span>
                {!step.done && <ArrowRight size={18} aria-hidden="true" className="ml-auto shrink-0 text-brand-700" />}
              </Link>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

export function Waitlists({ rows, showAgency }: { rows: Awaited<ReturnType<typeof endingWaitlists>>; showAgency: boolean }) {
  if (!rows.length) return null;
  return (
    <Panel title={`Liste d'attente : fin des ${WAITLIST_DAYS} jours`} flush>
      <p className="px-5 pb-3 text-ink-soft">Ces clients n&apos;ont toujours pas de rendez-vous.</p>
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((client) => {
          const left = daysBetween(today(), addDays(client.waitlistedOn!, WAITLIST_DAYS));
          return (
            <li key={client.id} className="flex flex-wrap justify-between gap-2 px-5 py-3">
              <span><Link href={`/clients/${client.id}`} className="font-semibold hover:underline">{client.fullName}</Link>{showAgency && <span className="text-ink-soft"> · {client.agency}</span>}</span>
              <span className={left < 0 ? "font-medium text-danger" : "font-medium text-warning"}>{left < 0 ? `Dépassé de ${-left} j` : left === 0 ? "Dernier jour" : `${left} j restants`}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
