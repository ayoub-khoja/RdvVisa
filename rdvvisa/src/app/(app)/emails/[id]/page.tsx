import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/copy-button";
import { EmailText } from "@/components/email-text";
import { ResolveEmailForm } from "@/components/forms/resolve-email-form";
import { ActionButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { ACCOUNT_SITES, EMAIL_STATUS, REVIEW_REASON } from "@/lib/constants";
import { readId } from "@/lib/params";
import { requireUser } from "@/server/auth/session";
import { clientOptions } from "@/server/modules/clients/service";
import { ignoreEmailAction } from "@/server/modules/mail/actions";
import { getEmail } from "@/server/modules/mail/service";

export const generateMetadata = pageTitle("Email");

export default async function EmailPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, stored, formatDate, formatDateTime } = await getI18n();
  const viewer = await requireUser();
  const data = await getEmail(viewer, await readId(params));
  if (!data) notFound();
  const { email, mailbox, agency, agencyId, linked, center, code, link, site, ownerId, owner, suggestedIds } = data;
  const review = email.status === "review";
  // Un seul client probable et aucune autre alerte : il est coché d'avance.
  const preselect = suggestedIds.length === 1 && email.reason !== "cancellation";

  return (
    <>
      <Link href="/emails" className="mb-3 inline-block font-medium text-brand-700 hover:underline">{t("Tous les emails")}</Link>
      <PageHeader title={stored(email.subject)} description={<Badge {...EMAIL_STATUS[email.status]} />}>
        {review && <ActionButton action={ignoreEmailAction} fields={{ id: email.id }} variant="secondary">{t("Ignorer cet email")}</ActionButton>}
      </PageHeader>
      {review && email.reason && <p className="mb-6 rounded-lg bg-warning-soft px-4 py-3 font-medium text-warning">{t(REVIEW_REASON[email.reason])}</p>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title={t("Message")}>
          {code && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-brand-50 px-4 py-3">
              <p>{t("Code reçu")}{" "}<span dir="ltr" className="ms-2 text-2xl font-bold tracking-widest select-all">{code}</span></p>
              <CopyButton text={code} label={t("Copier le code")} done={t("Code copié.")} />
            </div>
          )}
          {link && <p className="mb-4"><a href={link} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass()}><ExternalLink size={17} aria-hidden="true" />{site ? t("Ouvrir le lien {site}", { site: ACCOUNT_SITES[site].name }) : t("Ouvrir le lien")}</a></p>}
          <dl className="mb-4 grid gap-1 text-sm text-ink-soft">
            <div><dt className="inline">{t("De :")}{" "}</dt><dd className="inline break-all">{email.sender}</dd></div>
            {ownerId && <div><dt className="inline">{t("Client :")}{" "}</dt><dd className="inline"><Link href={`/clients/${ownerId}`} className="font-semibold text-brand-700 hover:underline">{owner}</Link></dd></div>}
            <div><dt className="inline">{t("Boîte :")}{" "}</dt><dd className="inline break-all">{mailbox ?? t("inconnue")}{agency && viewer.role === "admin" ? ` (${stored(agency)})` : ""}</dd></div>
            <div><dt className="inline">{t("Reçu le")}{" "}</dt><dd className="inline">{formatDateTime(email.receivedAt)}</dd></div>
          </dl>
          <p dir="auto" className="max-h-[32rem] overflow-y-auto rounded-lg bg-canvas p-4 break-words whitespace-pre-wrap"><EmailText text={email.body} /></p>
        </Panel>
        {review ? (
          <Panel title={t("Enregistrer le rendez-vous")}>
            <ResolveEmailForm emailId={email.id} clients={await clientOptions(viewer, agencyId ?? undefined)} suggestedIds={suggestedIds} preselect={preselect}
              slot={{ date: email.foundDate ?? undefined, time: email.foundTime ?? undefined, center: center ?? undefined }} />
          </Panel>
        ) : email.status === "info" ? (
          <Panel title={t("Information")}><p className="text-ink-soft">{t("Cet email ne semble pas annoncer de rendez-vous. Lisez-le : il peut contenir un code ou un lien à ouvrir.")}</p></Panel>
        ) : (
          <Panel title={t("Rendez-vous liés")}>
            {linked.length ? (
              <ul className="grid gap-2">
                {linked.map((client) => <li key={client.id}><Link href={`/clients/${client.id}`} className="font-semibold hover:underline">{client.fullName}</Link>, {formatDate(client.date)} {client.time}</li>)}
              </ul>
            ) : <p className="text-ink-soft">{email.status === "ignored" ? t("Cet email a été ignoré.") : t("Ce rendez-vous était déjà enregistré.")}</p>}
          </Panel>
        )}
      </div>
    </>
  );
}
