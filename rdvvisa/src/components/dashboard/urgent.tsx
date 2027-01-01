import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { NotificationPrompt } from "@/components/notifications";
import { ActionButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { REVIEW_REASON, payDeadline } from "@/lib/constants";
import { whatsappLink } from "@/lib/whatsapp";
import { isThisDeviceOn } from "@/server/auth/device";
import type { Viewer } from "@/server/auth/viewer";
import { setAppointmentStatusAction, setSlotPaidAction } from "@/server/modules/appointments/actions";
import { slotsToPay } from "@/server/modules/appointments/service";
import { urgentEmails } from "@/server/modules/mail/service";
import { getPaymentDelay } from "@/server/modules/preferences/service";
import { getPublicKey } from "@/server/modules/push/service";

const LIMIT = 6;

export async function NotificationReminder({ userId }: { userId: number }) {
  return await isThisDeviceOn(userId) ? null : <NotificationPrompt publicKey={await getPublicKey()} />;
}

/** Ce que TLScontact peut annuler dans les heures qui viennent. Toujours en premier, absent quand rien ne presse. */
export async function Urgent({ viewer }: { viewer: Viewer }) {
  const { t, stored, formatClock, formatDate, formatDateTime } = await getI18n();
  const [slots, emails, delay] = await Promise.all([slotsToPay(viewer, LIMIT + 1), urgentEmails(viewer, LIMIT), getPaymentDelay()]);
  if (!slots.length && !emails.length) return null;
  const now = new Date();
  const agencyOf = (agency: string | null) => viewer.role === "admin" && agency && stored(agency);

  return (
    <section aria-labelledby="urgent" className="mb-6 overflow-hidden rounded-2xl border-2 border-danger/40 bg-surface">
      <div className="bg-danger-soft px-5 py-4">
        <h2 id="urgent" className="text-lg font-semibold text-danger">{slots.length ? t("À payer maintenant chez TLScontact") : t("Emails TLScontact à vérifier vite")}</h2>
        <p>{t("Sans paiement à temps, TLScontact peut annuler le rendez-vous.")}</p>
      </div>
      <ul className="divide-y divide-line">
        {slots.slice(0, LIMIT).map((row) => {
          const deadline = payDeadline(row.assignedAt!, delay);
          const late = deadline <= now;
          const slot = [formatDate(row.date), row.time].filter(Boolean).join(" ");
          return (
            <li key={row.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-56 flex-1">
                <Link href={`/clients/${row.clientId}`} className="font-semibold hover:underline">{row.client}</Link>
                <p className="text-sm text-ink-soft">{[t("Rendez-vous du {slot}", { slot }), row.center, agencyOf(row.agency)].filter(Boolean).join(" · ")}</p>
                <p className={`text-sm ${late ? "font-medium text-danger" : "text-ink-soft"}`}>{late ? t("À vérifier sur TLScontact : il est peut-être annulé.") : t("À payer avant {time}", { time: formatClock(deadline) })}</p>
              </div>
              <Countdown deadline={deadline.getTime()} now={now.getTime()} />
              <div className="flex flex-wrap gap-2">
                <ActionButton action={setSlotPaidAction} fields={{ id: row.id, paid: "true" }} size="sm">{t("Payé")}</ActionButton>
                {row.phone && !late && (
                  <a href={whatsappLink(row.phone, t("Bonjour {client}, TLScontact vous a attribué un rendez-vous le {slot}. Il doit être payé avant {time}, sinon il peut être annulé. Répondez-nous vite, merci.", { client: row.client, slot, time: formatClock(deadline) }))}
                    target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "secondary", size: "sm" })}><MessageCircle size={16} aria-hidden="true" />{t("Prévenir le client")}</a>
                )}
                {late && <ActionButton action={setAppointmentStatusAction} fields={{ id: row.id, status: "cancelled" }} variant="danger" size="sm" confirm={t("Marquer le rendez-vous de {client} comme annulé ? Cela ne l'annule pas sur le site TLScontact.", { client: row.client })}>{t("Annulé par TLScontact")}</ActionButton>}
              </div>
            </li>
          );
        })}
        {emails.map((email) => (
          <li key={`email-${email.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
            <div className="min-w-56 flex-1">
              <p className="font-semibold">{t("Email à vérifier")}<span className="font-normal"> · {stored(email.subject)}</span></p>
              <p className="text-sm text-ink-soft">{[email.reason && t(REVIEW_REASON[email.reason]), agencyOf(email.agency)].filter(Boolean).join(" · ")}</p>
              <p className="text-sm text-ink-soft">{t("Reçu le {date}. Il contient peut-être un rendez-vous à payer.", { date: formatDateTime(email.receivedAt) })}</p>
            </div>
            <Countdown deadline={payDeadline(email.receivedAt, delay).getTime()} now={now.getTime()} />
            <Link href={`/emails/${email.id}`} className={buttonClass({ size: "sm" })}>{t("Vérifier")}</Link>
          </li>
        ))}
      </ul>
      {slots.length > LIMIT && <p className="border-t border-line px-5 py-3"><Link href="/rendez-vous?vue=to_pay" className="font-medium text-brand-700 underline">{t("Voir tous les rendez-vous à payer")}</Link></p>}
    </section>
  );
}
