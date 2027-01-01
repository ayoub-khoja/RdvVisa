import { CalendarDays } from "lucide-react";
import { AgencyFilter } from "@/components/agency-filter";
import { AppointmentList } from "@/components/appointment-list";
import { AppointmentForm } from "@/components/forms/appointment-form";
import { MonthCalendar } from "@/components/month-calendar";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, SearchForm, Tabs, withQuery } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { today } from "@/lib/dates";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { calendarAppointments, listAppointments } from "@/server/modules/appointments/service";
import { clientOptions } from "@/server/modules/clients/service";
import { getCounters } from "@/server/modules/dashboard/service";

export const generateMetadata = pageTitle("Rendez-vous");

const VIEWS = ["to_pay", "to_confirm", "upcoming", "past", "all", "calendrier"] as const;
const LABELS = { to_pay: "À payer", to_confirm: "À confirmer", upcoming: "À venir", past: "Passés", all: "Tous", calendrier: "Calendrier" } as const;
const EMPTY = {
  to_pay: "Aucun rendez-vous à payer",
  to_confirm: "Aucun rendez-vous à confirmer", upcoming: "Aucun rendez-vous à venir", past: "Aucun rendez-vous passé", all: "Aucun rendez-vous",
} as const;

export default async function AppointmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const { t } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const view = params.oneOf("vue", VIEWS) ?? "to_confirm";
  const agencyId = isAdmin ? params.integer("agence") : undefined;
  const q = params.text("q");
  const requestedMonth = params.text("mois");
  const month = requestedMonth && /^20\d{2}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : today().slice(0, 7);
  const list = view === "calendrier" ? null : await listAppointments(viewer, { view, q, agencyId, page: params.page });
  const { toConfirm, toPay } = await getCounters(viewer);

  return (
    <>
      <PageHeader title={t("Rendez-vous")}>
        <Modal trigger={t("Ajouter un rendez-vous")} title={t("Ajouter un rendez-vous")}><AppointmentForm clients={await clientOptions(viewer)} /></Modal>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs label={t("Vues")} items={VIEWS.map((item) => ({
          href: withQuery("/rendez-vous", { vue: item, agence: agencyId }), label: t(LABELS[item]), active: item === view, count: item === "to_confirm" ? toConfirm : item === "to_pay" ? toPay : undefined,
        }))} />
        {list && <SearchForm label={t("Nom, référence ou téléphone")} value={q} hidden={{ vue: view, agence: agencyId }} />}
        {isAdmin && <AgencyFilter agencies={await agencyOptions()} value={agencyId} hidden={{ vue: view, q }} />}
      </div>
      {view === "calendrier" ? (
        <MonthCalendar month={month} days={await calendarAppointments(viewer, month, agencyId)} query={{ vue: view, agence: agencyId }} />
      ) : list && (
        <Panel flush>
          {list.rows.length ? <AppointmentList rows={list.rows} showAgency={isAdmin} /> : (
            <EmptyState icon={CalendarDays} title={q ? t("Aucun résultat pour cette recherche") : t(EMPTY[view])}>
              {!q && <p>{t("Les rendez-vous reconnus dans les emails arrivent ici automatiquement.")}</p>}
            </EmptyState>
          )}
          <Pagination path="/rendez-vous" query={{ vue: view, q, agence: agencyId }} page={params.page} total={list.total} />
        </Panel>
      )}
    </>
  );
}
