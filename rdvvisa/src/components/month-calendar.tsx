import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { withQuery, type Query } from "@/components/ui/page";
import { addMonths, formatLongDate, formatMonth, monthGrid, today } from "@/lib/dates";
import type { AppointmentRow } from "@/server/modules/appointments/service";

const WEEKDAYS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
const TONE: Partial<Record<AppointmentRow["status"], string>> = {
  to_confirm: "bg-warning-soft text-warning", confirmed: "bg-success-soft text-success", done: "bg-info-soft text-info", missed: "bg-danger-soft text-danger",
};

export function MonthCalendar({ month, days, query }: { month: string; days: Map<string, AppointmentRow[]>; query: Query }) {
  const link = (target: string) => withQuery("/rendez-vous", { ...query, mois: target });
  return (
    <section className="rounded-xl border border-line bg-surface">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <h2 className="text-lg font-semibold first-letter:uppercase">{formatMonth(month)}</h2>
        <div className="flex gap-2">
          <Link href={link(addMonths(month, -1))} aria-label="Mois précédent" className={buttonClass({ variant: "secondary", size: "sm" })}><ChevronLeft size={18} /></Link>
          <Link href={link(today().slice(0, 7))} className={buttonClass({ variant: "secondary", size: "sm" })}>Ce mois</Link>
          <Link href={link(addMonths(month, 1))} aria-label="Mois suivant" className={buttonClass({ variant: "secondary", size: "sm" })}><ChevronRight size={18} /></Link>
        </div>
      </div>
      <div className="hidden grid-cols-7 border-y border-line bg-canvas/60 text-sm text-ink-soft md:grid" aria-hidden="true">
        {WEEKDAYS.map((day) => <span key={day} className="px-2 py-1.5">{day}</span>)}
      </div>
      {/* Grille sur grand écran ; sur téléphone, seulement les jours qui ont un rendez-vous. */}
      <ol className="divide-y divide-line border-t border-line md:grid md:grid-cols-7 md:divide-y-0 md:border-t-0">
        {monthGrid(month).map((date) => {
          const rows = days.get(date) ?? [];
          const outside = !date.startsWith(month);
          return (
            <li key={date} className={`gap-1 p-3 md:grid md:min-h-28 md:content-start md:border-r md:border-b md:border-line md:p-1.5 ${rows.length && !outside ? "grid" : "hidden"} ${outside ? "md:bg-canvas/70" : ""}`}>
              <span className="font-medium md:hidden">{formatLongDate(date)}</span>
              <span aria-hidden="true" className={`hidden size-7 place-content-center rounded-md text-sm md:grid ${date === today() ? "bg-brand-700 font-semibold text-white" : "text-ink-soft"}`}>{Number(date.slice(8))}</span>
              {rows.slice(0, 20).map((row) => (
                <Link key={row.id} href={`/clients/${row.clientId}`} title={`${row.client}, ${row.agency}`} className={`truncate rounded-md px-1.5 py-1 text-sm hover:underline ${TONE[row.status] ?? ""}`}>
                  <span className="font-semibold">{row.time}</span> {row.client}
                </Link>
              ))}
              {rows.length > 20 && <span className="text-sm text-ink-soft">+ {rows.length - 20} autres</span>}
            </li>
          );
        })}
      </ol>
      {![...days.keys()].some((date) => date.startsWith(month)) && <p className="px-5 py-4 text-ink-soft">Aucun rendez-vous ce mois-ci.</p>}
    </section>
  );
}
