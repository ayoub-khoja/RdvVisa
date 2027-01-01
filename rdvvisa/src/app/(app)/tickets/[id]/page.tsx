import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { TextArea } from "@/components/ui/fields";
import { PageHeader, Panel } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { TICKET_STATUS } from "@/lib/constants";
import { readId } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { replyAction, setTicketStatusAction } from "@/server/modules/tickets/actions";
import { getTicket } from "@/server/modules/tickets/service";

export const generateMetadata = pageTitle("Ticket");

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, stored, formatDateTime } = await getI18n();
  const viewer = await requireUser();
  const ticket = await getTicket(viewer, await readId(params));
  if (!ticket) notFound();
  const closed = ticket.status === "closed";
  return (
    <div className="max-w-3xl">
      <Link href="/tickets" className="mb-3 inline-block font-medium text-brand-700 hover:underline">{t("Tous les tickets")}</Link>
      <PageHeader title={ticket.subject} description={
        <span className="flex flex-wrap items-center gap-2"><Badge {...TICKET_STATUS[ticket.status]} />{ticket.priority === "urgent" && <Badge label="Urgent" tone="danger" />}{viewer.role === "admin" && <span>{stored(ticket.agency)}</span>}</span>
      }>
        <ActionButton action={setTicketStatusAction} fields={{ id: ticket.id, status: closed ? "open" : "closed" }} variant="secondary">{closed ? t("Rouvrir") : t("Marquer comme résolu")}</ActionButton>
      </PageHeader>
      <ol className="mb-6 grid gap-3">
        {ticket.messages.map((message) => {
          const mine = message.authorRole === viewer.role;
          return (
            <li key={message.id} className={`max-w-[85%] rounded-xl px-4 py-3 ${mine ? "ms-auto bg-brand-100" : "me-auto border border-line bg-surface"}`}>
              <p className="text-sm text-ink-soft"><span className="font-semibold text-ink">{message.author ?? t("Compte supprimé")}</span>, {formatDateTime(message.createdAt)}</p>
              <p dir="auto" className="mt-1 break-words whitespace-pre-wrap">{message.body}</p>
            </li>
          );
        })}
      </ol>
      <Panel>
        <ActionForm action={replyAction}>
          <input type="hidden" name="id" value={ticket.id} />
          <TextArea label={t("Votre réponse")} name="body" rows={4} hint={closed ? t("Répondre rouvrira ce ticket.") : undefined} />
          <div><SubmitButton>{t("Envoyer la réponse")}</SubmitButton></div>
        </ActionForm>
      </Panel>
    </div>
  );
}
