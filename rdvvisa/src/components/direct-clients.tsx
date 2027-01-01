import { BellOff } from "lucide-react";
import Link from "next/link";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { getI18n } from "@/i18n/server";
import { moveDirectClientsAction } from "@/server/modules/agencies/actions";
import { countDirect } from "@/server/modules/agencies/direct-clients";
import { agencyOptions } from "@/server/modules/agencies/service";

/** Prévient l'administrateur que des clients n'ont aucune agence, donc personne pour recevoir leurs alertes. Absent quand tout est rangé. */
export async function DirectClientsNotice() {
  const { t } = await getI18n();
  const direct = await countDirect();
  if (!direct.clients && !direct.mailboxes && !direct.emails) return null;
  return (
    <section aria-labelledby="sans-agence" className="mb-6 flex flex-wrap items-start gap-x-5 gap-y-4 rounded-xl border border-warning/40 bg-warning-soft p-5">
      <BellOff size={24} aria-hidden="true" className="mt-0.5 shrink-0 text-warning" />
      <div className="min-w-64 flex-1">
        <h2 id="sans-agence" className="text-lg font-semibold text-warning">{t("Sans agence, personne ne reçoit les alertes")}</h2>
        {direct.clients + direct.mailboxes > 0 && <p className="mt-1">{t("{clients} client(s) et {boxes} boîte(s) email n'ont pas d'agence. Confiez-les à une agence : elle recevra leurs rendez-vous à payer.", { clients: direct.clients, boxes: direct.mailboxes })}</p>}
        {direct.emails > 0 && <p className="mt-1"><Link href="/emails" className="font-semibold underline">{t("Voir {count} email(s) sans agence", { count: direct.emails })}</Link></p>}
      </div>
      {direct.clients + direct.mailboxes > 0 && <MoveToAgency label={t("Confier à une agence")} />}
    </section>
  );
}

/** Tous les clients directs, ou un seul avec `clientId`. */
export async function MoveToAgency({ clientId, label }: { clientId?: number; label: string }) {
  const { t } = await getI18n();
  const agencies = (await agencyOptions()).filter((agency) => !agency.isInternal);
  if (!agencies.length) return <Link href="/agences" className={buttonClass()}>{t("Créer une agence")}</Link>;
  return (
    <Modal size="md" trigger={label} title={t("Confier à une agence")}>
      <ActionForm action={moveDirectClientsAction}>
        {clientId && <input type="hidden" name="clientId" value={clientId} />}
        <AgencySelect agencies={agencies} />
        <p>{t("Les rendez-vous, les emails et les adresses suivent. Rien n'est supprimé.")}</p>
        <p className="text-sm text-ink-soft">{t("Pour les suivre vous-même, créez d'abord une agence à votre nom, avec une autre adresse email que celle de l'administrateur.")}</p>
        <div><SubmitButton>{t("Confier")}</SubmitButton></div>
      </ActionForm>
    </Modal>
  );
}
