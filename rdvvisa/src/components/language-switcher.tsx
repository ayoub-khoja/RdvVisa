"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { Flag } from "@/components/flag";
import { setLanguageAction } from "@/i18n/actions";
import { useI18n } from "@/i18n/client";
import { LANGUAGES, type Locale } from "@/i18n/config";

const CHOICES = Object.keys(LANGUAGES) as Locale[];

function useLanguage() {
  const { locale, t } = useI18n();
  const [pending, start] = useTransition();
  const choose = (next: Locale) => { if (next !== locale) start(() => setLanguageAction(next)); };
  return { locale, t, pending, choose };
}

/** Bouton et menu déroulant des pages publiques, sur fond foncé. */
export function LanguageMenu() {
  const { locale, t, pending, choose } = useLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus();
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function close() {
    setOpen(false);
    button.current?.focus();
  }

  function move(event: KeyboardEvent) {
    if (event.key === "Escape") return close();
    if (event.key === "Tab") return setOpen(false);
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitemradio]")];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const target = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: -1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    items.at(target % items.length)?.focus();
  }

  return (
    <div ref={root} className="relative shrink-0">
      <button ref={button} type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={menuId} aria-label={`${t("Langue")} : ${LANGUAGES[locale].name}`} aria-busy={pending} disabled={pending}
        onClick={() => setOpen(!open)}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/25 px-2.5 font-medium max-[389px]:px-1.5 transition-colors hover:bg-white/10 focus-visible:outline-white disabled:opacity-60 aria-expanded:bg-white/10">
        <Flag locale={locale} />
        <span className="max-sm:hidden">{LANGUAGES[locale].short}</span>
        <ChevronDown size={16} aria-hidden="true" className={`opacity-80 max-[389px]:hidden transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={menuId} role="menu" aria-label={t("Langue")} hidden={!open} onKeyDown={move}
        className="absolute end-0 top-full z-50 mt-2 w-48 rounded-xl border border-line bg-surface p-1.5 text-ink shadow-xl">
        {CHOICES.map((code) => (
          <button key={code} type="button" role="menuitemradio" aria-checked={code === locale} tabIndex={-1} lang={code} onClick={() => { close(); choose(code); }}
            className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-start -outline-offset-2 hover:bg-europe-100/50 focus-visible:outline-europe-900 aria-checked:bg-europe-100/50 aria-checked:font-semibold">
            <Flag locale={code} className="h-[1.125rem] w-[1.6875rem]" />
            {LANGUAGES[code].name}
            {code === locale && <Check size={18} aria-hidden="true" className="ms-auto text-europe-900" />}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Les trois langues côte à côte, pour le menu de l'application. Les couleurs suivent le texte autour. */
export function LanguageTabs() {
  const { locale, t, pending, choose } = useLanguage();
  return (
    <div role="group" aria-label={t("Langue")} aria-busy={pending} className={`mb-4 grid grid-cols-3 gap-1 rounded-xl bg-current/10 p-1 ${pending ? "opacity-60" : ""}`}>
      {CHOICES.map((code) => (
        <button key={code} type="button" lang={code} aria-pressed={code === locale} aria-label={LANGUAGES[code].name} title={LANGUAGES[code].name} disabled={pending} onClick={() => choose(code)}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium hover:bg-current/10 focus-visible:outline-current aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-sm">
          <Flag locale={code} />{LANGUAGES[code].short}
        </button>
      ))}
    </div>
  );
}
