import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { SelectField, TextArea, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, Tabs, withQuery } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { TICKET_PRIORITY, TICKET_STATUS, keysOf } from "@/lib/constants";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { createTicketAction } from "@/server/modules/tickets/actions";
import { listTickets } from "@/server/modules/tickets/service";

export const generateMetadata = pageTitle("Tickets");

const VIEWS = ["open", "closed", "all"] as const;
const LABELS = { open: "En cours", closed: "Résolus", all: "Tous" } as const;

export default async function TicketsPage({ searchParams }: { searchParams: SearchParams }) {
  const { t, stored, formatDateTime } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const view = params.oneOf("vue", VIEWS) ?? "open";
  const { rows, total } = await listTickets(viewer, { view, page: params.page });
  const agencies = isAdmin ? (await agencyOptions()).filter((agency) => !agency.isInternal) : [];
  return (
    <>
      <PageHeader title={t("Tickets")} description={isAdmin ? t("Les demandes des agences et vos réponses.") : t("Une question ou un problème ? Écrivez à l'administrateur.")}>
        {(!isAdmin || agencies.length > 0) && (
          <Modal trigger={t("Ouvrir un ticket")} title={t("Ouvrir un ticket")}>
            <ActionForm action={createTicketAction}>
              {isAdmin && <AgencySelect agencies={agencies} />}
              <TextField label={t("Sujet")} name="subject" />
              <SelectField label={t("Priorité")} name="priority">{keysOf(TICKET_PRIORITY).map((item) => <option key={item} value={item}>{t(TICKET_PRIORITY[item].label)}</option>)}</SelectField>
              <TextArea label={t("Message")} name="body" rows={6} />
              <div><SubmitButton>{t("Envoyer")}</SubmitButton></div>
            </ActionForm>
          </Modal>
        )}
      </PageHeader>
      <div className="mb-4 flex"><Tabs label={t("Vues")} items={VIEWS.map((item) => ({ href: withQuery("/tickets", { vue: item }), label: t(LABELS[item]), active: item === view }))} /></div>
      <Panel flush>
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/tickets/${ticket.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 hover:bg-brand-50">
                  <span>
                    <span className="block font-semibold">{ticket.subject}</span>
                    <span className="block text-sm text-ink-soft">{[isAdmin && stored(ticket.agency), t("n° {id}", { id: ticket.id }), formatDateTime(ticket.updatedAt)].filter(Boolean).join(" · ")}</span>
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
        ) : <EmptyState icon={MessageSquare} title={t("Aucun ticket ici")} />}
        <Pagination path="/tickets" query={{ vue: view }} page={params.page} total={total} />
      </Panel>
    </>
  );
}
