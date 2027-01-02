import Link from "next/link";
import { AgencyLogo } from "@/components/agency-logo";
import { DirectClientsNotice } from "@/components/direct-clients";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Figures, PageHeader, Panel, Table } from "@/components/ui/page";
import { getI18n } from "@/i18n/server";
import { today } from "@/lib/dates";
import type { Viewer } from "@/server/auth/viewer";
import { listAgencies } from "@/server/modules/agencies/service";
import { billingTotals, dueByAgency } from "@/server/modules/billing/service";
import { clientCounts, getCounters } from "@/server/modules/dashboard/service";
import { isReceptionReady } from "@/server/modules/mail/reception";
import { FirstSteps, TodoList } from "./shared";

/** Vue d'ensemble : ce qui attend l'administrateur, l'argent et les agences. Les alertes de rendez-vous vont aux agences. */
export async function AdminDashboard({ viewer }: { viewer: Viewer }) {
  const { t, stored, formatLongDate, formatMoney } = await getI18n();
  const [counters, clients, totals, agencies, due] = await Promise.all([
    getCounters(viewer), clientCounts(viewer), billingTotals(viewer), listAgencies(), dueByAgency(),
  ]);
  const external = agencies.filter(({ agency }) => !agency.isInternal);

  return (
    <>
      <PageHeader title={t("Vue d'ensemble")} description={t("Bonjour {name}. Nous sommes {date}.", { name: viewer.name, date: formatLongDate(today()) })}>
        <Link href="/abonnement" className={buttonClass({ variant: "secondary" })}>{t("Voir les abonnements")}</Link>
        <Link href="/agences" className={buttonClass()}>{t("Gérer les agences")}</Link>
      </PageHeader>
      <DirectClientsNotice />
      <Figures items={[
        { label: t("Encaissé ce mois"), value: formatMoney(totals.received), href: "/abonnement?vue=paid" },
        { label: t("Reste à encaisser"), value: formatMoney(totals.due), href: "/abonnement" },
        ...(totals.late > 0 ? [{ label: t("En retard"), value: formatMoney(totals.late), href: "/abonnement?vue=late", alert: true }] : []),
        { label: t("Clients en attente"), value: clients.waiting ?? 0, href: "/clients?statut=waiting" },
        { label: t("Rendez-vous confirmés"), value: clients.confirmed ?? 0, href: "/clients?statut=confirmed" },
      ]} />
      <TodoList counters={{ ...counters, toConfirm: 0 }} unresolved={0} />
      <FirstSteps steps={[
        { title: t("Créer votre première agence"), text: t("Son compte et son mot de passe provisoire sont créés en même temps."), href: "/agences", done: external.length > 0 },
        { title: t("Activer les adresses des clients"), text: t("Chaque agence reçoit alors seule les emails de ses clients."), href: "/reglages", done: isReceptionReady() },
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
      </div>
    </>
  );
}
