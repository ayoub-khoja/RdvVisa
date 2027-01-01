import { MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { SelectField, TextArea, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, Tabs, withQuery } from "@/components/ui/page";
import { TICKET_PRIORITY, TICKET_STATUS, keysOf } from "@/lib/constants";
import { formatDateTime } from "@/lib/dates";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { createTicketAction } from "@/server/modules/tickets/actions";
import { listTickets } from "@/server/modules/tickets/service";

export const metadata: Metadata = { title: "Tickets" };

const VIEWS = ["open", "closed", "all"] as const;
const LABELS = { open: "En cours", closed: "Résolus", all: "Tous" };

export default async function TicketsPage({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const view = params.oneOf("vue", VIEWS) ?? "open";
  const { rows, total } = await listTickets(viewer, { view, page: params.page });
  const agencies = isAdmin ? (await agencyOptions()).filter((agency) => !agency.isInternal) : [];
  return (
    <>
      <PageHeader title="Tickets" description={isAdmin ? "Les demandes des agences et vos réponses." : "Une question ou un problème ? Écrivez à l'administrateur."}>
        {(!isAdmin || agencies.length > 0) && (
          <Modal trigger="Ouvrir un ticket" title="Ouvrir un ticket">
            <ActionForm action={createTicketAction}>
              {isAdmin && <AgencySelect agencies={agencies} />}
              <TextField label="Sujet" name="subject" />
              <SelectField label="Priorité" name="priority">{keysOf(TICKET_PRIORITY).map((item) => <option key={item} value={item}>{TICKET_PRIORITY[item].label}</option>)}</SelectField>
              <TextArea label="Message" name="body" rows={6} />
              <div><SubmitButton>Envoyer</SubmitButton></div>
            </ActionForm>
          </Modal>
        )}
      </PageHeader>
      <div className="mb-4 flex"><Tabs label="Vues" items={VIEWS.map((item) => ({ href: withQuery("/tickets", { vue: item }), label: LABELS[item], active: item === view }))} /></div>
      <Panel flush>
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/tickets/${ticket.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 hover:bg-brand-50">
                  <span>
                    <span className="block font-semibold">{ticket.subject}</span>
                    <span className="block text-sm text-ink-soft">{[isAdmin && ticket.agency, `n° ${ticket.id}`, formatDateTime(ticket.updatedAt)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {ticket.awaitsReply && <Badge label="Attend votre réponse" tone="warning" />}
                    {ticket.priority === "urgent" && ticket.status !== "closed" && <Badge label="Urgent" tone="danger" />}
                    <Badge {...TICKET_STATUS[ticket.status]} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={MessageSquare} title="Aucun ticket ici" />}
        <Pagination path="/tickets" query={{ vue: view }} page={params.page} total={total} />
      </Panel>
    </>
  );
}
