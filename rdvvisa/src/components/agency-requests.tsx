import { MessageCircle } from "lucide-react";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { Panel } from "@/components/ui/page";
import { ltr } from "@/i18n/rich";
import { getI18n } from "@/i18n/server";
import { whatsappLink } from "@/lib/whatsapp";
import { approveRequestAction, refuseRequestAction } from "@/server/modules/agencies/actions";
import type { listRequests } from "@/server/modules/agencies/requests";

/** Inscriptions reçues depuis le site, à valider ou à refuser. Absent quand il n'y en a pas. */
export async function AgencyRequests({ requests }: { requests: Awaited<ReturnType<typeof listRequests>> }) {
  const { t, formatDateTime } = await getI18n();
  if (!requests.length) return null;
  return (
    <div className="mb-6">
      <Panel title={t("Demandes d'inscription")} flush>
        <p className="px-5 pb-4 text-ink-soft">{t("Ces agences n'ont encore aucun accès. Contactez-les pour vérifier qui elles sont avant de valider.")}</p>
        <ul className="divide-y divide-line border-t border-line">
          {requests.map((request) => (
            <li key={request.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <div className="min-w-56 flex-1">
                <p className="font-semibold break-words">{request.agencyName}</p>
                <p className="text-sm break-words text-ink-soft">{request.contactName} · {request.city}</p>
                <p className="text-sm text-ink-soft">{t("Reçue le {date}", { date: formatDateTime(request.createdAt) })}</p>
              </div>
              <div className="min-w-48 flex-1 text-sm">
                <a href={`tel:${request.phone.replace(/[^\d+]/g, "")}`} className="font-medium text-brand-700 hover:underline">{ltr(request.phone)}</a>
                <p className="break-all text-ink-soft">{request.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a href={whatsappLink(request.phone, t("Bonjour {contactName}, nous avons reçu votre demande de compte RdvVisa pour {agencyName}.", { contactName: request.contactName, agencyName: request.agencyName }))} target="_blank" rel="noopener noreferrer"
                  className={buttonClass({ variant: "secondary" })}><MessageCircle size={18} aria-hidden="true" />WhatsApp</a>
                <ActionButton variant="danger" action={refuseRequestAction} fields={{ id: request.id }} confirm={t("Refuser {agencyName} ? La demande sera supprimée.", { agencyName: request.agencyName })}>{t("Refuser")}</ActionButton>
                <Modal size="sm" trigger={t("Valider")} title={t("Valider {agencyName}", { agencyName: request.agencyName })}>
                  <ActionForm action={approveRequestAction}>
                    <input type="hidden" name="id" value={request.id} />
                    <p>{t("L'agence pourra se connecter avec son email et le mot de passe qu'elle a choisi.")}</p>
                    <TextField label={t("Abonnement mensuel (DT)")} name="monthlyFee" inputMode="decimal" defaultValue="0" hint={t("0 si l'agence ne paie pas d'abonnement.")} />
                    <div><SubmitButton>{t("Valider et ouvrir l'accès")}</SubmitButton></div>
                  </ActionForm>
                </Modal>
              </div>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
