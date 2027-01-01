import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { AgencyLogo } from "@/components/agency-logo";
import { AppointmentList } from "@/components/appointment-list";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, Figures, PageHeader, Panel, Table } from "@/components/ui/page";
import { formatLongDate, today } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Viewer } from "@/server/auth/viewer";
import { listAgencies } from "@/server/modules/agencies/service";
import { nextAppointments } from "@/server/modules/appointments/service";
import { billingTotals, dueByAgency } from "@/server/modules/billing/service";
import { clientCounts, endingWaitlists, getCounters, unresolvedCount } from "@/server/modules/dashboard/service";
import { getMailStatus } from "@/server/modules/mail/sync";
import { FirstSteps, TodoList, Waitlists } from "./shared";

/** Vue d'ensemble : l'argent, les agences, puis les rendez-vous de tout le monde. */
export async function AdminDashboard({ viewer }: { viewer: Viewer }) {
  const [counters, clients, totals, upcoming, waitlists, unresolved, agencies, due, mail] = await Promise.all([
    getCounters(viewer), clientCounts(viewer), billingTotals(viewer), nextAppointments(viewer, 6), endingWaitlists(viewer, 6), unresolvedCount(viewer),
    listAgencies(), dueByAgency(), getMailStatus(),
  ]);
  const external = agencies.filter(({ agency }) => !agency.isInternal);
  const sum = (key: "clients" | "mailboxes") => agencies.reduce((total, row) => total + row[key], 0);

  return (
    <>
      <PageHeader title="Vue d'ensemble" description={`Bonjour ${viewer.name}. Nous sommes ${formatLongDate(today())}.`}>
        <Link href="/agences" className={buttonClass({ variant: "secondary" })}>Gérer les agences</Link>
        <Link href="/rendez-vous?vue=calendrier" className={buttonClass()}>Voir le calendrier</Link>
      </PageHeader>
      <Figures items={[
        { label: "Encaissé ce mois", value: formatMoney(totals.received), href: "/paiements?vue=paid" },
        { label: "Reste à encaisser", value: formatMoney(totals.due), href: "/paiements" },
        ...(totals.late > 0 ? [{ label: "En retard", value: formatMoney(totals.late), href: "/paiements?vue=late", alert: true }] : []),
        { label: "Clients en attente", value: clients.waiting ?? 0, href: "/clients?statut=waiting" },
        { label: "Rendez-vous confirmés", value: clients.confirmed ?? 0, href: "/clients?statut=confirmed" },
      ]} />
      <TodoList counters={counters} unresolved={unresolved} />
      <FirstSteps steps={[
        { title: "Créer votre première agence", text: "Son compte et son mot de passe provisoire sont créés en même temps.", href: "/agences", done: external.length > 0 },
        { title: "Ajouter vos boîtes email", text: "Elles indiquent à quelle agence appartient chaque email.", href: "/boites", done: sum("mailboxes") > 0 },
        { title: "Connecter la boîte centrale", text: "RdvVisa y lit les emails TLScontact.", href: "/reglages", done: mail !== null },
        { title: "Ajouter vos clients", text: "Un par un, ou toute une liste en une fois.", href: "/clients", done: sum("clients") > 0 },
      ]} />
      <div className="grid gap-6">
        {external.length > 0 && (
          <Panel title="Vos agences" flush action={<Link href="/agences" className={buttonClass({ variant: "secondary", size: "sm" })}>Toutes les agences</Link>}>
            <Table head={["Agence", "Clients", "À confirmer", "Reste à payer", "État"]}>
              {external.slice(0, 6).map(({ agency, logo, clients: total, toConfirm }) => (
                <tr key={agency.id}>
                  <td className="min-w-44"><div className="flex items-center gap-3"><AgencyLogo agencyId={agency.id} version={logo} /><div><Link href={`/agences/${agency.id}`} className="font-semibold hover:underline">{agency.name}</Link><span className="block text-sm text-ink-soft">{[agency.contactName, agency.city].filter(Boolean).join(" · ")}</span></div></div></td>
                  <td>{total}</td><td>{toConfirm}</td>
                  <td className="whitespace-nowrap">{formatMoney(due.get(agency.id) ?? 0)}</td>
                  <td><Badge label={agency.active ? "Active" : "Suspendue"} tone={agency.active ? "success" : "danger"} /></td>
                </tr>
              ))}
            </Table>
          </Panel>
        )}
        <Panel title="Prochains rendez-vous" flush>
          {upcoming.length ? <AppointmentList rows={upcoming} showAgency /> : <EmptyState icon={CalendarDays} title="Aucun rendez-vous à venir"><p>Les rendez-vous reconnus dans les emails arrivent ici automatiquement.</p></EmptyState>}
        </Panel>
        <Waitlists rows={waitlists} showAgency />
      </div>
    </>
  );
}
