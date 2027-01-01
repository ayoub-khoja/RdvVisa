import Link from "next/link";
import { ActionButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { DateStub } from "@/components/ui/date-stub";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/constants";
import { today } from "@/lib/dates";
import { setAppointmentStatusAction } from "@/server/modules/appointments/actions";
import type { AppointmentRow } from "@/server/modules/appointments/service";

export function AppointmentList({ rows, showAgency }: { rows: AppointmentRow[]; showAgency: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
          <DateStub date={row.date} time={row.time} />
          <div className="min-w-48 flex-1">
            <Link href={`/clients/${row.clientId}`} className="font-semibold hover:underline">{row.client}</Link>
            <p className="text-sm text-ink-soft">{[row.reference, row.center, showAgency && row.agency, row.phone].filter(Boolean).join(" · ")}</p>
          </div>
          <Badge {...APPOINTMENT_STATUS[row.status]} />
          <AppointmentActions id={row.id} status={row.status} date={row.date} client={row.client} />
        </li>
      ))}
    </ul>
  );
}

/** Propose seulement l'étape suivante utile, selon le statut et la date. */
export function AppointmentActions({ id, status, date, client }: { id: number; status: AppointmentStatus; date: string; client: string }) {
  if (status !== "to_confirm" && status !== "confirmed") return null;
  const change = (next: AppointmentStatus, label: string, variant: "primary" | "secondary" | "danger", confirm?: string) => (
    <ActionButton key={next} action={setAppointmentStatusAction} fields={{ id, status: next }} variant={variant} size="sm" confirm={confirm}>{label}</ActionButton>
  );
  const reached = date <= today();
  return (
    <div className="flex flex-wrap gap-2">
      {status === "to_confirm" && date >= today() && change("confirmed", "Confirmer", "primary")}
      {reached && change("done", "Effectué", "secondary")}
      {reached && change("missed", "Manqué", "secondary")}
      {date >= today() && change("cancelled", "Annuler", "danger", `Marquer le rendez-vous de ${client} comme annulé ? Cela ne l'annule pas sur le site TLScontact.`)}
    </div>
  );
}
