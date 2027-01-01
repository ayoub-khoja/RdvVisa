import Link from "next/link";
import { ActionButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { DateStub } from "@/components/ui/date-stub";
import { ltr } from "@/i18n/rich";
import { getI18n } from "@/i18n/server";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/constants";
import { today } from "@/lib/dates";
import { setAppointmentStatusAction, setSlotPaidAction } from "@/server/modules/appointments/actions";
import type { AppointmentRow } from "@/server/modules/appointments/service";

export async function AppointmentList({ rows, showAgency }: { rows: AppointmentRow[]; showAgency: boolean }) {
  const { stored } = await getI18n();
  return (
    <ul className="divide-y divide-line">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4">
          <DateStub date={row.date} time={row.time} />
          <div className="min-w-48 flex-1">
            <Link href={`/clients/${row.clientId}`} className="font-semibold hover:underline">{row.client}</Link>
            <p className="text-sm text-ink-soft">{[row.reference, row.center, showAgency && stored(row.agency)].filter(Boolean).join(" · ")}{row.phone && <> · {ltr(row.phone)}</>}</p>
          </div>
          <div className="flex flex-wrap gap-2"><Badge {...APPOINTMENT_STATUS[row.status]} /><PaymentBadge row={row} /></div>
          <AppointmentActions id={row.id} status={row.status} date={row.date} client={row.client} payment={row} />
        </li>
      ))}
    </ul>
  );
}

type SlotPayment = { assignedAt: Date | null; paidAt: Date | null };

/** Paiement chez TLScontact. Rien quand TLScontact n'en attendait pas. */
export function PaymentBadge({ row }: { row: SlotPayment & { status: AppointmentStatus; date: string } }) {
  if (row.paidAt) return <Badge label="Payé" tone="success" />;
  const open = row.assignedAt !== null && (row.status === "to_confirm" || row.status === "confirmed") && row.date >= today();
  return open ? <Badge label="À payer" tone="danger" /> : null;
}

/** Propose seulement l'étape suivante utile, selon le statut et la date. */
export async function AppointmentActions({ id, status, date, client, payment }: { id: number; status: AppointmentStatus; date: string; client: string; payment: SlotPayment }) {
  const { t } = await getI18n();
  if (status !== "to_confirm" && status !== "confirmed") return null;
  const change = (next: AppointmentStatus, label: string, variant: "primary" | "secondary" | "danger", confirm?: string) => (
    <ActionButton key={next} action={setAppointmentStatusAction} fields={{ id, status: next }} variant={variant} size="sm" confirm={confirm}>{label}</ActionButton>
  );
  const toPay = payment.assignedAt !== null && payment.paidAt === null && date >= today();
  const reached = date <= today();
  return (
    <div className="flex flex-wrap gap-2">
      {toPay && <ActionButton action={setSlotPaidAction} fields={{ id, paid: "true" }} size="sm">{t("Payé")}</ActionButton>}
      {!toPay && status === "to_confirm" && date >= today() && change("confirmed", t("Confirmer"), "primary")}
      {reached && change("done", t("Effectué"), "secondary")}
      {reached && change("missed", t("Manqué"), "secondary")}
      {date >= today() && change("cancelled", t("Annuler"), "danger", t("Marquer le rendez-vous de {client} comme annulé ? Cela ne l'annule pas sur le site TLScontact.", { client }))}
    </div>
  );
}
