import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { getI18n } from "@/i18n/server";
import { LanguageSwitcher } from "@/components/language-switcher";
import { HeroScene } from "@/components/vitrine/hero-scene";

/** Deux moitiés sur grand écran : l'illustration de la page d'accueil, puis le formulaire. */
export default async function AccessLayout({ children }: { children: ReactNode }) {
  const { t } = await getI18n();
  return (
    <div data-space="agency" className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1.1fr_1fr]">
      <aside className="flex flex-col bg-europe-900 px-5 py-4 text-white sm:px-8 lg:sticky lg:top-0 lg:h-dvh lg:overflow-hidden lg:p-10">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" aria-label={t("RdvVisa, page d'accueil")} className="rounded-lg focus-visible:outline-white"><Logo className="text-2xl" /></Link>
          <div className="flex items-center gap-1 sm:gap-3">
          <LanguageSwitcher className="h-10 hover:bg-white/10 has-focus-visible:outline-white" />
          <Link href="/" className="inline-flex items-center gap-2 rounded-lg py-2 text-europe-100 hover:text-white focus-visible:outline-white"><ArrowLeft size={18} aria-hidden="true" className="rtl:-scale-x-100" />{t("Retour au site")}</Link>
          </div>
        </div>
        <div className="hidden min-h-0 flex-1 place-items-center py-6 lg:grid"><HeroScene className="h-full max-h-[40rem] max-w-full" /></div>
        <p className="hidden max-w-lg text-3xl leading-tight font-semibold tracking-tight text-balance lg:block">{t("Tous vos rendez-vous de visa, au même endroit.")}</p>
      </aside>
      <main className="grid flex-1 content-center bg-surface px-5 py-10 sm:px-8 lg:py-12"><div className="mx-auto w-full max-w-md">{children}</div></main>
    </div>
  );
}
