"use client";

import { Languages } from "lucide-react";
import { useTransition } from "react";
import { setLanguageAction } from "@/i18n/actions";
import { useI18n } from "@/i18n/client";
import { LANGUAGES, type Locale } from "@/i18n/config";

const CHOICES = Object.entries(LANGUAGES) as [Locale, (typeof LANGUAGES)[Locale]][];

/** Choix de la langue. La vraie liste du navigateur couvre le bouton : facile à utiliser au doigt comme au clavier. */
export function LanguageSwitcher({ full = false, className = "" }: { full?: boolean; className?: string }) {
  const { locale, t } = useI18n();
  const [pending, start] = useTransition();
  return (
    <span aria-busy={pending} className={`relative inline-flex shrink-0 items-center gap-2 rounded-lg px-2.5 font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${pending ? "opacity-60" : ""} ${className}`}>
      <Languages size={18} aria-hidden="true" className={full ? "" : "max-[374px]:hidden"} />
      <span aria-hidden="true">{full ? LANGUAGES[locale].name : LANGUAGES[locale].short}</span>
      <select value={locale} aria-label={t("Langue")} disabled={pending} onChange={(event) => { const next = event.target.value; start(() => setLanguageAction(next)); }}
        className="absolute inset-0 w-full cursor-pointer text-base text-ink opacity-0">
        {CHOICES.map(([code, { name }]) => <option key={code} value={code} lang={code}>{name}</option>)}
      </select>
    </span>
  );
}
