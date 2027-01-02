"use client";

import { ExternalLink, MailCheck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { playDrops } from "@/lib/alarm-sound";
import { ACCOUNT_SITES } from "@/lib/constants";
import type { AccountEmail } from "@/server/modules/mail/service";

/** Dernier email déjà entendu, et dernier fermé, sur cet appareil : plusieurs onglets ne sonnent qu'une fois. */
const HEARD_KEY = "rdvvisa-compte-entendu";
const CLOSED_KEY = "rdvvisa-compte-ferme";
const CHANGED = "rdvvisa-compte";

const read = (key: string) => Number(localStorage.getItem(key) ?? 0);
function watch(changed: () => void) {
  window.addEventListener("storage", changed);
  window.addEventListener(CHANGED, changed);
  return () => { window.removeEventListener("storage", changed); window.removeEventListener(CHANGED, changed); };
}

/** Lien d'activation ou code reçu : une carte et un son doux, joué une fois. Rien à payer, donc ni alarme ni compte à rebours. */
export function AccountEmailNotice({ emails, ringing }: { emails: AccountEmail[]; ringing: boolean }) {
  const { t } = useI18n();
  const closed = useSyncExternalStore(watch, () => read(CLOSED_KEY), () => Infinity);
  const latest = emails[0]?.id ?? 0;
  useEffect(() => {
    if (latest <= read(HEARD_KEY)) return;
    localStorage.setItem(HEARD_KEY, String(latest));
    // Pendant une alarme, la carte suffit : jamais deux sons à la fois, ni l'un juste après l'autre.
    if (!ringing) void playDrops().catch(() => undefined);
  }, [latest, ringing]);

  const email = emails[0];
  if (!email || email.id <= closed) return null;
  const site = email.site && ACCOUNT_SITES[email.site].name;
  const title = !site ? t("Email de compte reçu") : email.code ? t("Code {site} reçu", { site }) : email.link ? t("Compte {site} à activer", { site }) : t("Email de compte {site}", { site });
  const close = () => { localStorage.setItem(CLOSED_KEY, String(email.id)); window.dispatchEvent(new Event(CHANGED)); };
  return (
    <section role="status" className="fixed inset-x-4 top-4 z-40 rounded-2xl border border-brand-700/30 bg-surface p-4 shadow-2xl sm:start-auto sm:end-6 sm:top-6 sm:w-96">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700"><MailCheck size={20} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          <p className="break-words text-ink-soft">{email.client}</p>
        </div>
        <button type="button" onClick={close} aria-label={t("Fermer")} className="-m-1 rounded-lg p-2 text-ink-soft hover:bg-canvas"><X size={18} /></button>
      </div>
      {email.code && <p dir="ltr" className="mt-3 rounded-lg bg-brand-50 py-2 text-center text-2xl font-bold tracking-widest select-all">{email.code}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {email.code && <CopyButton text={email.code} label={t("Copier le code")} done={t("Code copié.")} />}
        {email.link && <a href={email.link} target="_blank" rel="noopener noreferrer nofollow" onClick={close} className={buttonClass({ size: "sm" })}><ExternalLink size={16} aria-hidden="true" />{t("Ouvrir le lien")}</a>}
        <Link href={`/emails/${email.id}`} onClick={close} className={buttonClass({ variant: "secondary", size: "sm" })}>{t("Voir l'email")}</Link>
      </div>
    </section>
  );
}
