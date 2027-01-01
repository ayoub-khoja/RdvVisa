import { CalendarDays, CalendarPlus, MessageSquare, UserPlus } from "lucide-react";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel } from "@/components/ui/page";
import { APPOINTMENT_STATUS } from "@/lib/constants";
import { dateParts, daysBetween, formatDate, formatLongDate, today } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Viewer } from "@/server/auth/viewer";
import { nextAppointments } from "@/server/modules/appointments/service";
import { billingTotals, nextCharge } from "@/server/modules/billing/service";
import { clientCounts, endingWaitlists, getCounters, unresolvedCount } from "@/server/modules/dashboard/service";
import { TodoList, Waitlists } from "./shared";

const SHORTCUTS = [
  { href: "/clients", label: "Ajouter un client", icon: UserPlus },
  { href: "/rendez-vous", label: "Ajouter un rendez-vous", icon: CalendarPlus },
  { href: "/tickets", label: "Poser une question", icon: MessageSquare },
];

const countdown = (date: string) => {
  const days = daysBetween(today(), date);
  return days === 0 ? "Aujourd'hui" : days === 1 ? "Demain" : `Dans ${days} jours`;
};

/** L'agence pense à son prochain client : ce rendez-vous passe avant les chiffres. */
export async function AgencyDashboard({ viewer }: { viewer: Viewer }) {
  const [counters, clients, totals, charge, upcoming, waitlists, unresolved] = await Promise.all([
    getCounters(viewer), clientCounts(viewer), billingTotals(viewer), nextCharge(viewer), nextAppointments(viewer, 7), endingWaitlists(viewer, 6), unresolvedCount(viewer),
  ]);
  const [next, ...following] = upcoming;
  const people = [
    { label: "En attente", value: clients.waiting ?? 0, href: "/clients?statut=waiting" },
    { label: "À confirmer", value: clients.to_confirm ?? 0, href: "/clients?statut=to_confirm" },
    { label: "Confirmés", value: clients.confirmed ?? 0, href: "/clients?statut=confirmed" },
  ];

  return (
    <>
      <PageHeader title={`Bonjour ${viewer.name.split(" ")[0]}`} description={`Nous sommes ${formatLongDate(today())}.`}>
        {SHORTCUTS.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={buttonClass({ variant: "secondary" })}><Icon size={17} aria-hidden="true" />{label}</Link>)}
      </PageHeader>

      <div className="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        {next ? <NextAppointment row={next} /> : (
          <section className="rounded-2xl border border-line bg-surface">
            <EmptyState icon={CalendarDays} title="Aucun rendez-vous à venir">
              <p className="mb-4">Ajoutez vos clients : leurs rendez-vous apparaîtront ici dès qu&apos;un email arrive.</p>
              <Link href="/clients" className={buttonClass()}>Ajouter un client</Link>
            </EmptyState>
          </section>
        )}
        <div className="grid gap-4">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-semibold">Vos clients</h2>
            <dl className="mt-3 grid grid-cols-3 gap-3">
              {people.map((item) => (
                <div key={item.label} className="flex flex-col-reverse justify-end">
                  <dt className="text-sm text-ink-soft">{item.label}</dt>
                  <dd className="text-3xl font-semibold tracking-tight"><Link href={item.href} aria-label={`${item.label} : ${item.value}`} className="hover:underline">{item.value}</Link></dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={`rounded-2xl border p-5 ${totals.late > 0 ? "border-danger/30 bg-danger-soft" : "border-line bg-surface"}`}>
            <h2 className="font-semibold">Votre abonnement</h2>
            {charge ? (
              <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                <p><span className="block text-3xl font-semibold tracking-tight">{formatMoney(totals.due)}</span><span className={totals.late > 0 ? "text-danger" : "text-ink-soft"}>{totals.late > 0 ? `En retard depuis le ${formatDate(charge.dueDate)}` : `À payer avant le ${formatDate(charge.dueDate)}`}</span></p>
                <Link href="/paiements" className={buttonClass({ variant: "secondary", size: "sm" })}>Détail</Link>
              </div>
            ) : <p className="mt-2 text-ink-soft">Tout est payé.</p>}
          </section>
        </div>
      </div>

      <TodoList counters={counters} unresolved={unresolved} />
      <div className="grid gap-6">
        {following.length > 0 && (
          <Panel title="Les rendez-vous suivants" flush action={<Link href="/rendez-vous?vue=calendrier" className={buttonClass({ variant: "secondary", size: "sm" })}>Voir le calendrier</Link>}>
            <AppointmentList rows={following} showAgency={false} />
          </Panel>
        )}
        <Waitlists rows={waitlists} showAgency={false} />
      </div>
    </>
  );
}

/** Grand talon de convocation, comme sur la page d'accueil. */
function NextAppointment({ row }: { row: Awaited<ReturnType<typeof nextAppointments>>[number] }) {
  const { day, month, weekday } = dateParts(row.date);
  return (
    <section aria-labelledby="prochain" className="flex overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="grid w-28 shrink-0 content-center justify-items-center bg-brand-800 px-2 py-6 leading-tight text-white sm:w-44">
        <span className="text-brand-100 sm:text-lg">{weekday}</span>
        <span className="text-6xl font-semibold tracking-tight sm:text-7xl">{day}</span>
        <span className="text-lg sm:text-xl">{month}</span>
      </div>
      <div className="grid min-w-0 flex-1 content-center gap-4 border-l-2 border-dashed border-line p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="prochain" className="text-ink-soft">Prochain rendez-vous</h2>
          <Badge {...APPOINTMENT_STATUS[row.status]} />
        </div>
        <div>
          <p className="text-2xl leading-tight font-semibold tracking-tight break-words sm:text-3xl">{row.client}</p>
          <p className="mt-2 text-lg">{countdown(row.date)}{row.time && ` à ${row.time}`}</p>
          <p className="text-ink-soft">{[row.center, row.reference].filter(Boolean).join(" · ")}</p>
        </div>
        <div><Link href={`/clients/${row.clientId}`} className={buttonClass()}>Ouvrir la fiche</Link></div>
      </div>
    </section>
  );
}
