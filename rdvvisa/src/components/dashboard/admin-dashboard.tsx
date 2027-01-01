import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { AgencyLogo } from "@/components/agency-logo";
import { AppointmentList } from "@/components/appointment-list";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { EmptyState, Figures, PageHeader, Panel, Table } from "@/components/ui/page";
import { getI18n } from "@/i18n/server";
import { today } from "@/lib/dates";
import type { Viewer } from "@/server/auth/viewer";
import { listAgencies } from "@/server/modules/agencies/service";
import { nextAppointments } from "@/server/modules/appointments/service";
import { billingTotals, dueByAgency } from "@/server/modules/billing/service";
import { clientCounts, endingWaitlists, getCounters, unresolvedCount } from "@/server/modules/dashboard/service";
import { addressTotals } from "@/server/modules/mail/addresses";
import { countConnected } from "@/server/modules/mail/direct";
import { NotificationReminder, Urgent } from "./urgent";
import { FirstSteps, TodoList, Waitlists } from "./shared";

/** Vue d'ensemble : l'argent, les agences, puis les rendez-vous de tout le monde. */
export async function AdminDashboard({ viewer }: { viewer: Viewer }) {
  const { t, stored, formatLongDate, formatMoney } = await getI18n();
  const [counters, clients, totals, upcoming, waitlists, unresolved, agencies, due, connected, addresses] = await Promise.all([
    getCounters(viewer), clientCounts(viewer), billingTotals(viewer), nextAppointments(viewer, 6), endingWaitlists(viewer, 6), unresolvedCount(viewer),
    listAgencies(), dueByAgency(), countConnected(viewer), addressTotals(),
  ]);
  const external = agencies.filter(({ agency }) => !agency.isInternal);
  const sum = (key: "clients" | "mailboxes") => agencies.reduce((total, row) => total + row[key], 0);

  return (
    <>
      <PageHeader title={t("Vue d'ensemble")} description={t("Bonjour {name}. Nous sommes {date}.", { name: viewer.name, date: formatLongDate(today()) })}>
        <Link href="/agences" className={buttonClass({ variant: "secondary" })}>{t("Gérer les agences")}</Link>
        <Link href="/rendez-vous?vue=calendrier" className={buttonClass()}>{t("Voir le calendrier")}</Link>
      </PageHeader>
      <NotificationReminder userId={viewer.userId} />
      <Urgent viewer={viewer} />
      <Figures items={[
        { label: t("Encaissé ce mois"), value: formatMoney(totals.received), href: "/paiements?vue=paid" },
        { label: t("Reste à encaisser"), value: formatMoney(totals.due), href: "/paiements" },
        ...(totals.late > 0 ? [{ label: t("En retard"), value: formatMoney(totals.late), href: "/paiements?vue=late", alert: true }] : []),
        { label: t("Clients en attente"), value: clients.waiting ?? 0, href: "/clients?statut=waiting" },
        { label: t("Rendez-vous confirmés"), value: clients.confirmed ?? 0, href: "/clients?statut=confirmed" },
      ]} />
      <TodoList counters={counters} unresolved={unresolved} />
      <FirstSteps steps={[
        { title: t("Créer votre première agence"), text: t("Son compte et son mot de passe provisoire sont créés en même temps."), href: "/agences", done: external.length > 0 },
        { title: t("Ajouter vos boîtes email"), text: t("Elles indiquent à quelle agence appartient chaque email."), href: "/boites", done: sum("mailboxes") > 0 },
        { title: t("Recevoir les emails automatiquement"), text: t("Connectez vos boîtes, ou donnez une adresse à chaque client."), href: "/boites", done: connected + addresses.total > 0 },
        { title: t("Ajouter vos clients"), text: t("Un par un, ou toute une liste en une fois."), href: "/clients", done: sum("clients") > 0 },
      ]} />
      <div className="grid gap-6">
        {external.length > 0 && (
          <Panel title={t("Vos agences")} flush action={<Link href="/agences" className={buttonClass({ variant: "secondary", size: "sm" })}>{t("Toutes les agences")}</Link>}>
            <Table head={[t("Agence"), t("Clients"), t("À confirmer"), t("Reste à payer"), t("État")]}>
              {external.slice(0, 6).map(({ agency, logo, clients: total, toConfirm }) => (
                <tr key={agency.id}>
                  <td className="min-w-44"><div className="flex items-center gap-3"><AgencyLogo agencyId={agency.id} version={logo} /><div><Link href={`/agences/${agency.id}`} className="font-semibold hover:underline">{stored(agency.name)}</Link><span className="block text-sm text-ink-soft">{[agency.contactName, agency.city].filter(Boolean).join(" · ")}</span></div></div></td>
                  <td>{total}</td><td>{toConfirm}</td>
                  <td className="whitespace-nowrap">{formatMoney(due.get(agency.id) ?? 0)}</td>
                  <td><Badge label={agency.active ? "Active" : "Suspendue"} tone={agency.active ? "success" : "danger"} /></td>
                </tr>
              ))}
            </Table>
          </Panel>
        )}
        <Panel title={t("Prochains rendez-vous")} flush>
          {upcoming.length ? <AppointmentList rows={upcoming} showAgency /> : <EmptyState icon={CalendarDays} title={t("Aucun rendez-vous à venir")}><p>{t("Les rendez-vous reconnus dans les emails arrivent ici automatiquement.")}</p></EmptyState>}
        </Panel>
        <Waitlists rows={waitlists} showAgency />
      </div>
    </>
  );
}
