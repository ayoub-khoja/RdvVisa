import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppointmentActions } from "@/components/appointment-list";
import { AppointmentForm } from "@/components/forms/appointment-form";
import { ClientForm } from "@/components/forms/client-form";
import { ActionButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { DateStub } from "@/components/ui/date-stub";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Panel } from "@/components/ui/page";
import { APPOINTMENT_STATUS, CLIENT_STATUS, WAITLIST_DAYS } from "@/lib/constants";
import { addDays, formatDate } from "@/lib/dates";
import { readId } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { closeClientAction } from "@/server/modules/clients/actions";
import { getClient } from "@/server/modules/clients/service";
import { mailboxOptions } from "@/server/modules/mail/mailboxes";

export const metadata: Metadata = { title: "Fiche client" };

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const data = await getClient(viewer, await readId(params));
  if (!data) notFound();
  const { client, agency, mailbox, history } = data;
  const closed = client.status === "closed";
  const details: [string, string][] = [
    ["Référence TLScontact", client.reference], ["Téléphone", client.phone], ["Type de visa", client.visaType], ["Boîte email", mailbox ?? ""],
    ["Inscrit sur la liste le", client.waitlistedOn ? formatDate(client.waitlistedOn) : ""],
    [`Fin des ${WAITLIST_DAYS} jours`, client.waitlistedOn ? formatDate(addDays(client.waitlistedOn, WAITLIST_DAYS)) : ""],
    ...(viewer.role === "admin" ? [["Agence", agency] as [string, string]] : []),
  ];

  return (
    <>
      <Link href="/clients" className="mb-3 inline-block font-medium text-brand-700 hover:underline">Tous les clients</Link>
      <PageHeader title={client.fullName} description={<Badge {...CLIENT_STATUS[client.status]} />}>
        <ActionButton action={closeClientAction} fields={{ id: client.id, closed: String(!closed) }} variant="secondary">{closed ? "Rouvrir le dossier" : "Fermer le dossier"}</ActionButton>
        <Modal variant="secondary" trigger="Modifier" title="Modifier le client"><ClientForm client={client} mailboxes={await mailboxOptions(viewer, client.agencyId)} /></Modal>
        {!closed && <Modal trigger="Ajouter un rendez-vous" title={`Rendez-vous de ${client.fullName}`}><AppointmentForm clientId={client.id} /></Modal>}
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Rendez-vous" flush>
          {history.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {history.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                  <DateStub date={row.date} time={row.time} />
                  <div className="min-w-32 flex-1">
                    <Badge {...APPOINTMENT_STATUS[row.status]} />
                    <p className="mt-1 text-sm text-ink-soft">{row.center || "Centre non précisé"}{row.emailId && <> · <Link href={`/emails/${row.emailId}`} className="underline">Voir l&apos;email</Link></>}</p>
                  </div>
                  <AppointmentActions id={row.id} status={row.status} date={row.date} client={client.fullName} />
                </li>
              ))}
            </ul>
          ) : <EmptyState title="Pas encore de rendez-vous" />}
        </Panel>
        <Panel title="Dossier">
          <dl className="grid gap-3">
            {details.map(([label, value]) => <div key={label}><dt className="text-sm text-ink-soft">{label}</dt><dd className="font-medium break-words">{value || "-"}</dd></div>)}
          </dl>
          {client.notes && <p className="mt-4 border-t border-line pt-4 whitespace-pre-wrap">{client.notes}</p>}
        </Panel>
      </div>
    </>
  );
}
