import { Inbox } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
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
import { pasteEmailAction, readMailboxesAction } from "@/server/modules/mail/actions";
import { countConnected } from "@/server/modules/mail/direct";
import { mailboxOptions } from "@/server/modules/mail/mailboxes";
import { isReceptionReady } from "@/server/modules/mail/reception";
import { listEmails } from "@/server/modules/mail/service";

export const generateMetadata = pageTitle("Emails reçus");
/** Lire toutes les boîtes peut durer. */
export const maxDuration = 60;

const STATUSES = keysOf(EMAIL_STATUS);

export default async function EmailsPage({ searchParams }: { searchParams: SearchParams }) {
  const { t, stored, formatDate, formatDateTime } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const params = await readParams(searchParams);
  const status = params.oneOf("statut", STATUSES) ?? "review";
  const { rows, total } = await listEmails(viewer, { status, page: params.page });
  // L'administrateur n'a ici que les emails sans agence. Sans eux, la page n'existe pas pour lui.
  if (isAdmin && !(await listEmails(viewer, {})).total) redirect("/tableau-de-bord");
  const counters = await getCounters(viewer);
  const connected = await countConnected(viewer);
  const boxes = isAdmin ? [] : await mailboxOptions(viewer);

  return (
    <>
      <PageHeader title={isAdmin ? t("Emails sans agence") : t("Emails reçus")} description={isAdmin ? t("Ces emails n'appartiennent à aucune agence. Ceux des agences arrivent seulement chez elles.") : t("RdvVisa enregistre seul les emails clairs. Ceux qui laissent un doute attendent votre vérification.")}>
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
        {!isAdmin && connected > 0 && <ActionButton action={readMailboxesAction}>{t("Chercher les nouveaux emails")}</ActionButton>}
      </PageHeader>
      {!isAdmin && !connected && !isReceptionReady() && (
        <p className="mb-4 rounded-lg bg-warning-soft px-4 py-3 text-warning">{t("Aucune boîte n'est connectée : les emails n'arrivent pas encore seuls.")}{" "}<Link href="/boites" className="font-semibold underline">{t("Connecter une boîte")}</Link></p>
      )}
      {counters.silentBoxes > 0 && <p role="alert" className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-danger">{t("{count} boîte(s) ne répondent plus.", { count: counters.silentBoxes })}{" "}<Link href="/boites" className="font-semibold underline">{t("Voir les boîtes")}</Link></p>}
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
