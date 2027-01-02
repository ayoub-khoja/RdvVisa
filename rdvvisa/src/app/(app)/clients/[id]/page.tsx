import Link from "next/link";
import { notFound } from "next/navigation";
import { AppointmentActions, PaymentBadge } from "@/components/appointment-list";
import { AppointmentForm } from "@/components/forms/appointment-form";
import { ClientForm } from "@/components/forms/client-form";
import { ClientSteps } from "@/components/client-steps";
import { CopyButton } from "@/components/copy-button";
import { MoveToAgency } from "@/components/direct-clients";
import { PassportPanel } from "@/components/passport-panel";
import { ActionButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { DateStub } from "@/components/ui/date-stub";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Panel } from "@/components/ui/page";
import { ltr } from "@/i18n/rich";
import { getI18n, pageTitle } from "@/i18n/server";
import { APPOINTMENT_STATUS, EMAIL_STATUS, WAITLIST_DAYS, clientBadge } from "@/lib/constants";
import { addDays } from "@/lib/dates";
import { readId } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { closeClientAction } from "@/server/modules/clients/actions";
import { listPassports } from "@/server/modules/clients/passports";
import { getClient } from "@/server/modules/clients/service";
import { createClientAddressAction } from "@/server/modules/mail/actions";
import { getClientAddress } from "@/server/modules/mail/addresses";
import { mailboxOptions } from "@/server/modules/mail/mailboxes";
import { isReceptionReady } from "@/server/modules/mail/reception";
import { clientEmails } from "@/server/modules/mail/service";

const EMAILS_SHOWN = 20;

export const generateMetadata = pageTitle("Fiche client");

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, stored, formatDate, formatDateTime } = await getI18n();
  const viewer = await requireUser();
  const data = await getClient(viewer, await readId(params));
  if (!data) notFound();
  const { client, agency, isInternal, mailbox, history, step } = data;
  const closed = client.status === "closed";
  const own = await getClientAddress(viewer, client.id);
  // Les emails d'une agence sont à elle : l'administrateur ne voit que ceux de ses clients directs.
  const readsEmails = viewer.role === "agency" || isInternal;
  const emails = readsEmails ? await clientEmails(viewer, client.id, EMAILS_SHOWN) : [];
  const details: [string, string][] = [
    [t("Référence TLScontact"), client.reference], [t("Téléphone"), client.phone && ltr(client.phone)], [t("Type de visa"), client.visaType], [t("Boîte email"), mailbox ?? ""],
    [t("Inscrit sur la liste le"), client.waitlistedOn ? formatDate(client.waitlistedOn) : ""],
    [t("Fin des {days} jours", { days: WAITLIST_DAYS }), client.waitlistedOn ? formatDate(addDays(client.waitlistedOn, WAITLIST_DAYS)) : ""],
    ...(viewer.role === "admin" ? [[t("Agence"), stored(agency)] as [string, string]] : []),
  ];

  return (
    <>
      <Link href="/clients" className="mb-3 inline-block font-medium text-brand-700 hover:underline">{t("Tous les clients")}</Link>
      <PageHeader title={client.fullName} description={<Badge {...clientBadge({ status: client.status, step })} />}>
        {viewer.role === "admin" && isInternal && <MoveToAgency clientId={client.id} label={t("Confier à une agence")} />}
        <ActionButton action={closeClientAction} fields={{ id: client.id, closed: String(!closed) }} variant="secondary">{closed ? t("Rouvrir le dossier") : t("Fermer le dossier")}</ActionButton>
        <Modal variant="secondary" trigger={t("Modifier")} title={t("Modifier le client")}><ClientForm client={client} mailboxes={await mailboxOptions(viewer, client.agencyId)} /></Modal>
        {!closed && <Modal trigger={t("Ajouter un rendez-vous")} title={t("Rendez-vous de {fullName}", { fullName: client.fullName })}><AppointmentForm clientId={client.id} /></Modal>}
      </PageHeader>
      {!closed && <ClientSteps clientId={client.id} step={step ?? "france_visas"} hasAppointment={client.status !== "waiting"} address={own?.address ?? mailbox} emails={emails} />}
      <PassportPanel client={client} passports={await listPassports(viewer, client.id)} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-6">
        <Panel title={t("Rendez-vous")} flush>
          {history.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {history.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <DateStub date={row.date} time={row.time} />
                  <div className="min-w-32 flex-1">
                    <div className="flex flex-wrap gap-2"><Badge {...APPOINTMENT_STATUS[row.status]} /><PaymentBadge row={row} /></div>
                    <p className="mt-1 text-sm text-ink-soft">{row.center || t("Centre non précisé")}{readsEmails && row.emailId && <> · <Link href={`/emails/${row.emailId}`} className="underline">{t("Voir l'email")}</Link></>}</p>
                  </div>
                  <AppointmentActions id={row.id} status={row.status} date={row.date} client={client.fullName} payment={row} />
                </li>
              ))}
            </ul>
          ) : <EmptyState title={t("Pas encore de rendez-vous")} />}
        </Panel>
        {readsEmails && <Panel title={t("Emails reçus")} flush>
          {emails.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {emails.map((email) => (
                <li key={email.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4">
                  <div className="min-w-0">
                    <Link href={`/emails/${email.id}`} className="font-semibold break-words hover:underline">{stored(email.subject)}</Link>
                    <p className="text-sm break-all text-ink-soft">{email.sender} · {formatDateTime(email.receivedAt)}</p>
                  </div>
                  {email.code ? <CopyButton text={email.code} label={t("Code {code}", { code: email.code })} done={t("Code copié.")} />
                    : email.link ? <a href={email.link} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass({ variant: "secondary", size: "sm" })}>{t("Ouvrir le lien")}</a> : <Badge {...EMAIL_STATUS[email.status]} />}
                </li>
              ))}
            </ul>
          ) : <EmptyState title={t("Aucun email pour ce client")} />}
        </Panel>}
        </div>
        <div className="grid gap-6">
        {(own || isReceptionReady()) && (
          <Panel title={t("Adresse email du client")}>
            {own ? (
              <div className="grid justify-items-start gap-3">
                <p dir="ltr" className="w-full rounded-lg bg-canvas px-3 py-2 font-semibold break-all select-all">{own.address}</p>
                <CopyButton text={own.address} label={t("Copier l'adresse")} done={t("Adresse copiée.")} />
                <p className="text-sm text-ink-soft">{t("Utilisez cette adresse pour ouvrir ses comptes France-Visas et TLScontact. Les codes et les rendez-vous arrivent ici en quelques secondes. Elle reçoit les emails, mais ne permet pas d'y répondre.")}</p>
              </div>
            ) : (
              <div className="grid justify-items-start gap-3">
                <p className="text-ink-soft">{t("Donnez à ce client sa propre adresse. France-Visas et TLScontact y écriront, et tout arrivera directement dans cette fiche.")}</p>
                <ActionButton action={createClientAddressAction} fields={{ clientId: client.id }}>{t("Créer son adresse")}</ActionButton>
              </div>
            )}
          </Panel>
        )}
        <Panel title={t("Dossier")}>
          <dl className="grid gap-3">
            {details.map(([label, value]) => <div key={label}><dt className="text-sm text-ink-soft">{label}</dt><dd className="font-medium break-words">{value || "-"}</dd></div>)}
          </dl>
          {client.notes && <p dir="auto" className="mt-4 border-t border-line pt-4 whitespace-pre-wrap">{client.notes}</p>}
        </Panel>
        </div>
      </div>
    </>
  );
}
