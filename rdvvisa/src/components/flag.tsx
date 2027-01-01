import { useId, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";

/** Dessinés ici : Windows n'affiche pas les drapeaux emoji. L'arabe porte le drapeau de la Tunisie, le pays du site. */
const DRAWINGS: Record<Locale, (clip: string) => ReactNode> = {
  fr: () => <><path fill="#fff" d="M0 0h45v30H0z" /><path fill="#000091" d="M0 0h15v30H0z" /><path fill="#e1000f" d="M30 0h15v30H30z" /></>,
  en: (clip) => (
    <g transform="translate(-7.5)">
      <clipPath id={clip}><path d="M30 15h30v15zv15H0zH0V0zV0h30z" /></clipPath>
      <path fill="#012169" d="M0 0h60v30H0z" />
      <path stroke="#fff" strokeWidth="6" d="m0 0 60 30m0-30L0 30" />
      <path stroke="#c8102e" strokeWidth="4" d="m0 0 60 30m0-30L0 30" clipPath={`url(#${clip})`} />
      <path stroke="#fff" strokeWidth="10" d="M30 0v30M0 15h60" />
      <path stroke="#c8102e" strokeWidth="6" d="M30 0v30M0 15h60" />
    </g>
  ),
  ar: () => (
    <>
      <path fill="#e70013" d="M0 0h45v30H0z" /><circle cx="22.5" cy="15" r="7.8" fill="#fff" />
      <circle cx="22.1" cy="15" r="5.8" fill="#e70013" /><circle cx="23.6" cy="15" r="4.6" fill="#fff" />
      <polygon fill="#e70013" points="20.60,15.00 22.74,14.30 22.74,12.05 24.07,13.87 26.21,13.18 24.88,15.00 26.21,16.82 24.07,16.13 22.74,17.95 22.74,15.70" />
    </>
  ),
};

export function Flag({ locale, className = "h-4 w-6" }: { locale: Locale; className?: string }) {
  return <svg viewBox="0 0 45 30" aria-hidden="true" className={`shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgb(7_26_82/0.16)] ${className}`}>{DRAWINGS[locale](useId())}</svg>;
}
