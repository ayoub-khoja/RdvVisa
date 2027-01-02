import { Check, ExternalLink } from "lucide-react";
import { OpenAccountSite } from "@/components/client-actions";
import { CopyButton } from "@/components/copy-button";
import { ActionButton } from "@/components/ui/action-form";
import { buttonClass } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { ACCOUNT_SITES, CLIENT_STEP, keysOf, type AccountSite, type ClientStep } from "@/lib/constants";
import { setClientStepAction } from "@/server/modules/clients/actions";

const STEPS = keysOf(CLIENT_STEP);

type Received = { site: AccountSite | null; code: string | null; link: string | null };

/** Les quatre étapes d'un client, de sa fiche à son rendez-vous. Seule l'étape en cours montre ses boutons. */
export async function ClientSteps({ clientId, step, hasAppointment, address, emails }: {
  clientId: number; step: ClientStep; hasAppointment: boolean; address: string | null; emails: Received[];
}) {
  const { t } = await getI18n();
  const site = step === "ready" ? null : step;
  const current = hasAppointment ? 4 : STEPS.indexOf(step) + 1;
  const titles = [t("Client ajouté"), t("Compte France-Visas"), t("Compte TLScontact"), hasAppointment ? t("Rendez-vous reçu") : t("En attente de RDV")];
  const received = site && emails.find((email) => email.site === site && (email.code || email.link));
  const previous = STEPS[STEPS.indexOf(step) - 1];
  return (
    <section aria-label={t("Étapes du client")} className="mb-6 rounded-xl border border-line bg-surface p-5">
      <ol className="grid gap-3 sm:grid-cols-4">
        {titles.map((title, index) => {
          const done = index < current;
          const active = index === current;
          return (
            <li key={title} aria-current={active ? "step" : undefined} className={`flex items-center gap-3 sm:border-t-4 sm:pt-3 ${done ? "sm:border-success" : active ? "sm:border-brand-700" : "sm:border-line"}`}>
              <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${done ? "bg-success text-white" : active ? "bg-brand-700 text-white" : "bg-canvas text-ink-soft"}`}>{done ? <Check size={16} /> : index + 1}</span>
              <span className={active ? "font-semibold" : done ? "" : "text-ink-soft"}>{title}{done && <span className="sr-only"> ({t("Fait")})</span>}</span>
            </li>
          );
        })}
      </ol>
      {!hasAppointment && (
        <div className="mt-5 grid gap-4 border-t border-line pt-5">
          <p className="max-w-3xl text-ink-soft">{site
            ? t("Créez son compte {site} avec son adresse. L'email de vérification arrive ici : ouvrez le lien ou copiez le code, puis cliquez sur « Compte vérifié ».", { site: ACCOUNT_SITES[site].name })
            : t("Ses deux comptes sont prêts. L'alarme sonnera quand TLScontact donnera un rendez-vous à payer.")}</p>
          <div className="flex flex-wrap items-center gap-2 max-sm:grid">
            {site && <OpenAccountSite {...ACCOUNT_SITES[site]} address={address} />}
            {received && (received.code
              ? <CopyButton size="md" text={received.code} label={t("Code {code}", { code: received.code })} done={t("Code copié.")} />
              : <a href={received.link!} target="_blank" rel="noopener noreferrer nofollow" className={buttonClass({ variant: "secondary" })}><ExternalLink size={17} aria-hidden="true" />{t("Ouvrir le lien reçu")}</a>)}
            {site && <ActionButton action={setClientStepAction} fields={{ id: clientId, step: STEPS[STEPS.indexOf(step) + 1]! }}><Check size={17} aria-hidden="true" />{t("Compte vérifié")}</ActionButton>}
            {previous && <ActionButton variant="quiet" action={setClientStepAction} fields={{ id: clientId, step: previous }}>{t("Étape précédente")}</ActionButton>}
          </div>
        </div>
      )}
    </section>
  );
}
