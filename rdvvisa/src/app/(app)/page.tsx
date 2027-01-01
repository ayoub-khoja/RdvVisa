import Link from "next/link";
import { AppointmentList } from "@/components/appointment-list";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel } from "@/components/ui/page";
import { WAITLIST_DAYS } from "@/lib/constants";
import { addDays, daysBetween, formatLongDate, today } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { requireUser } from "@/server/auth/session";
import { nextAppointments } from "@/server/modules/appointments/service";
import { billingTotals } from "@/server/modules/billing/service";
import { clientCounts, endingWaitlists, getCounters, unresolvedCount } from "@/server/modules/dashboard/service";

export default async function DashboardPage() {
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const counters = getCounters(viewer);
  const clients = clientCounts(viewer);
  const totals = billingTotals(viewer);
  const upcoming = nextAppointments(viewer, 6);
  const waitlists = endingWaitlists(viewer, 6);
  const unresolved = unresolvedCount(viewer);

  const actions = [
    { value: counters.toConfirm, label: "rendez-vous à confirmer", href: "/rendez-vous" },
    { value: counters.emails, label: "emails à vérifier", href: "/emails" },
    { value: unresolved, label: "rendez-vous passés sans résultat", href: "/rendez-vous?vue=past" },
    { value: counters.tickets, label: "tickets qui attendent votre réponse", href: "/tickets" },
  ];
  const figures = [
    { label: "Clients en attente", value: clients.waiting ?? 0, href: "/clients?statut=waiting" },
    { label: "Rendez-vous confirmés", value: clients.confirmed ?? 0, href: "/clients?statut=confirmed" },
    ...(isAdmin ? [{ label: "Encaissé ce mois", value: formatMoney(totals.received), href: "/paiements?vue=paid" }] : []),
    { label: isAdmin ? "Reste à encaisser" : "Reste à payer", value: formatMoney(totals.due), href: "/paiements" },
    ...(totals.late > 0 || !isAdmin ? [{ label: "En retard", value: formatMoney(totals.late), href: "/paiements?vue=late" }] : []),
  ];

  return (
    <>
      <PageHeader title={`Bonjour ${viewer.name.split(" ")[0]}`} description={`Nous sommes ${formatLongDate(today())}.`} />
      <section aria-labelledby="a-faire" className="mb-6 rounded-xl bg-brand-900 p-5 text-white sm:p-6">
        <h2 id="a-faire" className="text-lg font-semibold">À faire maintenant</h2>
        {actions.some((item) => item.value > 0) ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {actions.filter((item) => item.value > 0).map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="flex h-full items-center gap-3 rounded-lg bg-brand-800 p-4 hover:bg-brand-700 focus-visible:outline-white">
                  <span className="text-3xl font-semibold text-[#f4b740]">{item.value}</span>
                  <span className="leading-snug">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-brand-100">Rien en attente. Les nouveaux rendez-vous apparaîtront ici.</p>}
      </section>

      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-4 rounded-xl border border-line bg-surface px-5 py-4">
        {figures.map((figure) => (
          <div key={figure.label}>
            <dt className="text-sm text-ink-soft">{figure.label}</dt>
            <dd className="text-xl font-semibold"><Link href={figure.href} className="hover:underline">{figure.value}</Link></dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6">
        <Panel title="Prochains rendez-vous" flush action={<Link href="/rendez-vous?vue=calendrier" className={buttonClass({ variant: "secondary", size: "sm" })}>Voir le calendrier</Link>}>
          {upcoming.length ? <AppointmentList rows={upcoming} showAgency={isAdmin} /> : <EmptyState title="Aucun rendez-vous à venir" />}
        </Panel>
        {waitlists.length > 0 && (
          <Panel title={`Liste d'attente : fin des ${WAITLIST_DAYS} jours`} flush>
            <p className="px-5 pb-3 text-ink-soft">Ces clients n&apos;ont toujours pas de rendez-vous.</p>
            <ul className="divide-y divide-line border-t border-line">
              {waitlists.map((client) => {
                const left = daysBetween(today(), addDays(client.waitlistedOn!, WAITLIST_DAYS));
                return (
                  <li key={client.id} className="flex flex-wrap justify-between gap-2 px-5 py-3">
                    <span><Link href={`/clients/${client.id}`} className="font-semibold hover:underline">{client.fullName}</Link>{isAdmin && <span className="text-ink-soft"> · {client.agency}</span>}</span>
                    <span className={left < 0 ? "font-medium text-danger" : "font-medium text-warning"}>{left < 0 ? `Dépassé de ${-left} j` : left === 0 ? "Dernier jour" : `${left} j restants`}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>
    </>
  );
}
