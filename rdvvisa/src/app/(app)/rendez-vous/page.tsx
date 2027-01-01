import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";
import { AgencyFilter } from "@/components/agency-filter";
import { AppointmentList } from "@/components/appointment-list";
import { AppointmentForm } from "@/components/forms/appointment-form";
import { MonthCalendar } from "@/components/month-calendar";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, SearchForm, Tabs, withQuery } from "@/components/ui/page";
import { today } from "@/lib/dates";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { calendarAppointments, listAppointments } from "@/server/modules/appointments/service";
import { clientOptions } from "@/server/modules/clients/service";
import { getCounters } from "@/server/modules/dashboard/service";

export const metadata: Metadata = { title: "Rendez-vous" };

const VIEWS = ["to_confirm", "upcoming", "past", "all", "calendrier"] as const;
const LABELS = { to_confirm: "À confirmer", upcoming: "À venir", past: "Passés", all: "Tous", calendrier: "Calendrier" };
const EMPTY = {
  to_confirm: "Aucun rendez-vous à confirmer", upcoming: "Aucun rendez-vous à venir", past: "Aucun rendez-vous passé", all: "Aucun rendez-vous",
};

export default async function AppointmentsPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const view = params.oneOf("vue", VIEWS) ?? "to_confirm";
  const agencyId = isAdmin ? params.integer("agence") : undefined;
  const q = params.text("q");
  const requestedMonth = params.text("mois");
  const month = requestedMonth && /^20\d{2}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : today().slice(0, 7);
  const list = view === "calendrier" ? null : await listAppointments(viewer, { view, q, agencyId, page: params.page });
  const { toConfirm } = await getCounters(viewer);

  return (
    <>
      <PageHeader title="Rendez-vous">
        <Modal trigger="Ajouter un rendez-vous" title="Ajouter un rendez-vous"><AppointmentForm clients={await clientOptions(viewer)} /></Modal>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs label="Vues" items={VIEWS.map((item) => ({
          href: withQuery("/rendez-vous", { vue: item, agence: agencyId }), label: LABELS[item], active: item === view, count: item === "to_confirm" ? toConfirm : undefined,
        }))} />
        {list && <SearchForm label="Nom, référence ou téléphone" value={q} hidden={{ vue: view, agence: agencyId }} />}
        {isAdmin && <AgencyFilter agencies={await agencyOptions()} value={agencyId} hidden={{ vue: view, q }} />}
      </div>
      {view === "calendrier" ? (
        <MonthCalendar month={month} days={await calendarAppointments(viewer, month, agencyId)} query={{ vue: view, agence: agencyId }} />
      ) : list && (
        <Panel flush>
          {list.rows.length ? <AppointmentList rows={list.rows} showAgency={isAdmin} /> : (
            <EmptyState icon={CalendarDays} title={q ? "Aucun résultat pour cette recherche" : EMPTY[view]}>
              {!q && <p>Les rendez-vous reconnus dans les emails arrivent ici automatiquement.</p>}
            </EmptyState>
          )}
          <Pagination path="/rendez-vous" query={{ vue: view, q, agence: agencyId }} page={params.page} total={list.total} />
        </Panel>
      )}
    </>
  );
}
