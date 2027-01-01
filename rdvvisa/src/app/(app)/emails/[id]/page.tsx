import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ResolveEmailForm } from "@/components/forms/resolve-email-form";
import { ActionButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Panel } from "@/components/ui/page";
import { EMAIL_STATUS, REVIEW_REASON } from "@/lib/constants";
import { formatDate, formatDateTime } from "@/lib/dates";
import { readId } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { clientOptions } from "@/server/modules/clients/service";
import { ignoreEmailAction } from "@/server/modules/mail/actions";
import { getEmail } from "@/server/modules/mail/service";

export const metadata: Metadata = { title: "Email" };

export default async function EmailPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireUser();
  const data = await getEmail(viewer, await readId(params));
  if (!data) notFound();
  const { email, mailbox, agency, agencyId, linked, center, suggestedIds } = data;
  const review = email.status === "review";
  // Un seul client probable et aucune autre alerte : il est coché d'avance.
  const preselect = suggestedIds.length === 1 && email.reason !== "cancellation";

  return (
    <>
      <Link href="/emails" className="mb-3 inline-block font-medium text-brand-700 hover:underline">Tous les emails</Link>
      <PageHeader title={email.subject} description={<Badge {...EMAIL_STATUS[email.status]} />}>
        {review && <ActionButton action={ignoreEmailAction} fields={{ id: email.id }} variant="secondary">Ignorer cet email</ActionButton>}
      </PageHeader>
      {review && email.reason && <p className="mb-6 rounded-lg bg-warning-soft px-4 py-3 font-medium text-warning">{REVIEW_REASON[email.reason]}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Message">
          <dl className="mb-4 grid gap-1 text-sm text-ink-soft">
            <div><dt className="inline">De : </dt><dd className="inline break-all">{email.sender}</dd></div>
            <div><dt className="inline">Boîte : </dt><dd className="inline break-all">{mailbox ?? "inconnue"}{agency && viewer.role === "admin" ? ` (${agency})` : ""}</dd></div>
            <div><dt className="inline">Reçu le </dt><dd className="inline">{formatDateTime(email.receivedAt)}</dd></div>
          </dl>
          <p className="max-h-[32rem] overflow-y-auto rounded-lg bg-canvas p-4 break-words whitespace-pre-wrap">{email.body}</p>
        </Panel>
        {review ? (
          <Panel title="Enregistrer le rendez-vous">
            <ResolveEmailForm emailId={email.id} clients={await clientOptions(viewer, agencyId ?? undefined)} suggestedIds={suggestedIds} preselect={preselect}
              slot={{ date: email.foundDate ?? undefined, time: email.foundTime ?? undefined, center: center ?? undefined }} />
          </Panel>
        ) : (
          <Panel title="Rendez-vous liés">
            {linked.length ? (
              <ul className="grid gap-2">
                {linked.map((client) => <li key={client.id}><Link href={`/clients/${client.id}`} className="font-semibold hover:underline">{client.fullName}</Link>, {formatDate(client.date)} {client.time}</li>)}
              </ul>
            ) : <p className="text-ink-soft">{email.status === "ignored" ? "Cet email a été ignoré." : "Ce rendez-vous était déjà enregistré."}</p>}
          </Panel>
        )}
      </div>
    </>
  );
}
