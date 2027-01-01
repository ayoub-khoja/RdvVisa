import { Inbox } from "lucide-react";
import Link from "next/link";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { SelectField, TextArea, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Pagination, Panel, Tabs, withQuery } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { EMAIL_STATUS, REVIEW_REASON, keysOf } from "@/lib/constants";
import { readParams, type SearchParams } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { getCounters } from "@/server/modules/dashboard/service";
import { pasteEmailAction, syncMailAction } from "@/server/modules/mail/actions";
import { mailboxOptions } from "@/server/modules/mail/mailboxes";
import { listEmails } from "@/server/modules/mail/service";
import { getMailStatus } from "@/server/modules/mail/sync";

export const generateMetadata = pageTitle("Emails reçus");

const STATUSES = keysOf(EMAIL_STATUS);

export default async function EmailsPage({ searchParams }: { searchParams: SearchParams }) {
  const { t, stored, formatDate, formatDateTime } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const status = params.oneOf("statut", STATUSES) ?? "review";
  const { rows, total } = await listEmails(viewer, { status, page: params.page });
  const counters = await getCounters(viewer);
  const mail = isAdmin ? await getMailStatus() : null;
  const boxes = await mailboxOptions(viewer);

  return (
    <>
      <PageHeader title={t("Emails reçus")} description={t("RdvVisa enregistre seul les emails clairs. Ceux qui laissent un doute attendent votre vérification.")}>
        {boxes.length > 0 && (
          <Modal variant="secondary" trigger={t("Coller un email")} title={t("Ajouter un email à la main")}>
            <ActionForm action={pasteEmailAction}>
              <SelectField label={t("Boîte qui a reçu l'email")} name="mailboxId">{boxes.map((box) => <option key={box.id} value={box.id}>{box.address}</option>)}</SelectField>
              <TextField label={t("Objet")} name="subject" />
              <TextArea label={t("Texte de l'email")} name="body" rows={9} />
              <div><SubmitButton>{t("Lire cet email")}</SubmitButton></div>
            </ActionForm>
          </Modal>
        )}
        {mail && <ActionButton action={syncMailAction}>{t("Chercher les nouveaux emails")}</ActionButton>}
      </PageHeader>
      {isAdmin && !mail && (
        <p className="mb-4 rounded-lg bg-warning-soft px-4 py-3 text-warning">{t("La boîte centrale n'est pas encore connectée.")}{" "}<Link href="/reglages" className="font-semibold underline">{t("La connecter dans Réglages")}</Link></p>
      )}
      {mail?.lastError && <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">{t("Dernière lecture en échec.")} {stored(mail.lastError)}</p>}
      <div className="mb-4">
        <Tabs label={t("Statut")} items={STATUSES.map((item) => ({ href: withQuery("/emails", { statut: item }), label: t(EMAIL_STATUS[item].label), active: item === status, count: item === "review" ? counters.emails : undefined }))} />
      </div>
      <Panel flush>
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/emails/${row.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 hover:bg-brand-50">
                  <span className="min-w-0">
                    <span className="block font-semibold">{stored(row.subject)}</span>
                    <span className="block text-sm text-ink-soft">{[row.mailbox ?? t("Boîte inconnue"), isAdmin && row.agency && stored(row.agency), formatDateTime(row.receivedAt)].filter(Boolean).join(" · ")}</span>
                  </span>
                  {row.status === "review" && row.reason ? <Badge label={REVIEW_REASON[row.reason]} tone="warning" />
                    : row.foundDate ? <span className="text-ink-soft">{formatDate(row.foundDate)} {row.foundTime}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={Inbox} title={status === "review" ? t("Aucun email à vérifier") : t("Aucun email ici")} />}
        <Pagination path="/emails" query={{ statut: status }} page={params.page} total={total} />
      </Panel>
    </>
  );
}
