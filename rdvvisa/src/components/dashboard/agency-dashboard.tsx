import { CalendarDays, CalendarPlus, MessageSquare, UserPlus } from "lucide-react";
import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel } from "@/components/ui/page";
import { getI18n } from "@/i18n/server";
import type { I18n } from "@/i18n/translate";
import { APPOINTMENT_STATUS } from "@/lib/constants";
import { daysBetween, today } from "@/lib/dates";
import type { Viewer } from "@/server/auth/viewer";
import { nextAppointments } from "@/server/modules/appointments/service";
import { billingTotals, nextCharge } from "@/server/modules/billing/service";
import { clientCounts, endingWaitlists, getCounters, unresolvedCount } from "@/server/modules/dashboard/service";
import { NotificationReminder, Urgent } from "./urgent";
import { TodoList, Waitlists } from "./shared";

const SHORTCUTS = [
  { href: "/clients", label: "Ajouter un client", icon: UserPlus },
  { href: "/rendez-vous", label: "Ajouter un rendez-vous", icon: CalendarPlus },
  { href: "/tickets", label: "Poser une question", icon: MessageSquare },
] as const;

const countdown = (date: string, { t }: I18n) => {
  const days = daysBetween(today(), date);
  return days === 0 ? t("Aujourd'hui") : days === 1 ? t("Demain") : t("Dans {days} jours", { days });
};

/** L'agence pense à son prochain client : ce rendez-vous passe avant les chiffres. */
export async function AgencyDashboard({ viewer }: { viewer: Viewer }) {
  const { t, formatDate, formatLongDate, formatMoney } = await getI18n();
  const [counters, clients, totals, charge, upcoming, waitlists, unresolved] = await Promise.all([
    getCounters(viewer), clientCounts(viewer), billingTotals(viewer), nextCharge(viewer), nextAppointments(viewer, 7), endingWaitlists(viewer, 6), unresolvedCount(viewer),
  ]);
  const [next, ...following] = upcoming;
  const people = [
    { label: t("En attente"), value: clients.waiting ?? 0, href: "/clients?statut=waiting" },
    { label: t("À confirmer"), value: clients.to_confirm ?? 0, href: "/clients?statut=to_confirm" },
    { label: t("Confirmés"), value: clients.confirmed ?? 0, href: "/clients?statut=confirmed" },
  ];

  return (
    <>
      <PageHeader title={t("Bonjour {name}", { name: viewer.name.split(" ")[0]! })} description={t("Nous sommes {date}.", { date: formatLongDate(today()) })}>
        {SHORTCUTS.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={buttonClass({ variant: "secondary" })}><Icon size={17} aria-hidden="true" />{t(label)}</Link>)}
      </PageHeader>
      <NotificationReminder userId={viewer.userId} />
      <Urgent viewer={viewer} />
      <div className="mb-6 grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        {next ? <NextAppointment row={next} /> : (
          <section className="rounded-2xl border border-line bg-surface">
            <EmptyState icon={CalendarDays} title={t("Aucun rendez-vous à venir")}>
              <p className="mb-4">{t("Ajoutez vos clients : leurs rendez-vous apparaîtront ici dès qu'un email arrive.")}</p>
              <Link href="/clients" className={buttonClass()}>{t("Ajouter un client")}</Link>
            </EmptyState>
          </section>
        )}
        <div className="grid gap-4">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-semibold">{t("Vos clients")}</h2>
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
            <h2 className="font-semibold">{t("Votre abonnement")}</h2>
            {charge ? (
              <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                <p><span className="block text-3xl font-semibold tracking-tight">{formatMoney(totals.due)}</span><span className={totals.late > 0 ? "text-danger" : "text-ink-soft"}>{totals.late > 0 ? t("En retard depuis le {date}", { date: formatDate(charge.dueDate) }) : t("À payer avant le {date}", { date: formatDate(charge.dueDate) })}</span></p>
                <Link href="/paiements" className={buttonClass({ variant: "secondary", size: "sm" })}>{t("Détail")}</Link>
              </div>
            ) : <p className="mt-2 text-ink-soft">{t("Tout est payé.")}</p>}
          </section>
        </div>
      </div>

      <TodoList counters={counters} unresolved={unresolved} />
      <div className="grid gap-6">
        {following.length > 0 && (
          <Panel title={t("Les rendez-vous suivants")} flush action={<Link href="/rendez-vous?vue=calendrier" className={buttonClass({ variant: "secondary", size: "sm" })}>{t("Voir le calendrier")}</Link>}>
            <AppointmentList rows={following} showAgency={false} />
          </Panel>
        )}
        <Waitlists rows={waitlists} showAgency={false} />
      </div>
    </>
  );
}

/** Grand talon de convocation, comme sur la page d'accueil. */
async function NextAppointment({ row }: { row: Awaited<ReturnType<typeof nextAppointments>>[number] }) {
  const i18n = await getI18n();
  const { t, dateParts } = i18n;
  const { day, month, weekday } = dateParts(row.date);
  return (
    <section aria-labelledby="prochain" className="flex overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="grid w-28 shrink-0 content-center justify-items-center bg-brand-800 px-2 py-6 leading-tight text-white sm:w-44">
        <span className="text-brand-100 sm:text-lg">{weekday}</span>
        <span className="text-6xl font-semibold tracking-tight sm:text-7xl">{day}</span>
        <span className="text-lg sm:text-xl">{month}</span>
      </div>
      <div className="grid min-w-0 flex-1 content-center gap-4 border-s-2 border-dashed border-line p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="prochain" className="text-ink-soft">{t("Prochain rendez-vous")}</h2>
          <Badge {...APPOINTMENT_STATUS[row.status]} />
        </div>
        <div>
          <p className="text-2xl leading-tight font-semibold tracking-tight break-words sm:text-3xl">{row.client}</p>
          <p className="mt-2 text-lg">{row.time ? t("{day} à {time}", { day: countdown(row.date, i18n), time: row.time }) : countdown(row.date, i18n)}</p>
          <p className="text-ink-soft">{[row.center, row.reference].filter(Boolean).join(" · ")}</p>
        </div>
        <div><Link href={`/clients/${row.clientId}`} className={buttonClass()}>{t("Ouvrir la fiche")}</Link></div>
      </div>
    </section>
  );
}
