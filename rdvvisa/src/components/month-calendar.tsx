import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { withQuery, type Query } from "@/components/ui/page";
import { getI18n } from "@/i18n/server";
import { addMonths, monthGrid, today } from "@/lib/dates";
import type { AppointmentRow } from "@/server/modules/appointments/service";

const TONE: Partial<Record<AppointmentRow["status"], string>> = {
  to_confirm: "bg-warning-soft text-warning", confirmed: "bg-success-soft text-success", done: "bg-info-soft text-info", missed: "bg-danger-soft text-danger",
};

export async function MonthCalendar({ month, days, query }: { month: string; days: Map<string, AppointmentRow[]>; query: Query }) {
  const { t, stored, dateParts, formatLongDate, formatMonth } = await getI18n();
  const link = (target: string) => withQuery("/rendez-vous", { ...query, mois: target });
  return (
    <section className="rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <h2 className="text-lg font-semibold first-letter:uppercase">{formatMonth(month)}</h2>
        <div className="flex gap-2">
          <Link href={link(addMonths(month, -1))} aria-label={t("Mois précédent")} className={buttonClass({ variant: "secondary", size: "sm" })}><ChevronLeft size={18} className="rtl:-scale-x-100" /></Link>
          <Link href={link(today().slice(0, 7))} className={buttonClass({ variant: "secondary", size: "sm" })}>{t("Ce mois")}</Link>
          <Link href={link(addMonths(month, 1))} aria-label={t("Mois suivant")} className={buttonClass({ variant: "secondary", size: "sm" })}><ChevronRight size={18} className="rtl:-scale-x-100" /></Link>
        </div>
      </div>
      <div className="hidden grid-cols-7 border-y border-line bg-canvas/60 text-sm text-ink-soft md:grid" aria-hidden="true">
        {monthGrid(month).slice(0, 7).map((date) => <span key={date} className="px-2 py-1.5">{dateParts(date).weekday}</span>)}
      </div>
      {/* Grille sur grand écran ; sur téléphone, seulement les jours qui ont un rendez-vous. */}
      <ol className="divide-y divide-line border-t border-line md:grid md:grid-cols-7 md:divide-y-0 md:border-t-0">
        {monthGrid(month).map((date) => {
          const rows = days.get(date) ?? [];
          const outside = !date.startsWith(month);
          return (
            <li key={date} className={`gap-1 p-3 md:grid md:min-h-28 md:content-start md:border-e md:border-b md:border-line md:p-1.5 ${rows.length && !outside ? "grid" : "hidden"} ${outside ? "md:bg-canvas/70" : ""}`}>
              <span className="font-medium md:hidden">{formatLongDate(date)}</span>
              <span aria-hidden="true" className={`hidden size-7 place-content-center rounded-md text-sm md:grid ${date === today() ? "bg-brand-700 font-semibold text-white" : "text-ink-soft"}`}>{Number(date.slice(8))}</span>
              {rows.slice(0, 20).map((row) => (
                <Link key={row.id} href={`/clients/${row.clientId}`} title={`${row.client}, ${stored(row.agency)}`} className={`truncate rounded-md px-1.5 py-1 text-sm hover:underline ${TONE[row.status] ?? ""}`}>
                  <span className="font-semibold">{row.time}</span> {row.client}
                </Link>
              ))}
              {rows.length > 20 && <span className="text-sm text-ink-soft">{t("+ {length} autres", { length: rows.length - 20 })}</span>}
            </li>
          );
        })}
      </ol>
      {![...days.keys()].some((date) => date.startsWith(month)) && <p className="px-5 py-4 text-ink-soft">{t("Aucun rendez-vous ce mois-ci.")}</p>}
    </section>
  );
}
