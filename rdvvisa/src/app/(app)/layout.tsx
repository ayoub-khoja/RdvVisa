import { LogOut, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AgencyLogo } from "@/components/agency-logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LiveUpdates } from "@/components/layout/live-updates";
import { Logo } from "@/components/layout/logo";
import { BottomNavigation, SideNavigation } from "@/components/layout/navigation";
import { getI18n } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";
import type { Viewer } from "@/server/auth/viewer";
import { logoutAction } from "@/server/modules/account/actions";
import { getCounters } from "@/server/modules/dashboard/service";
import { pendingAlarms } from "@/server/modules/push/alerts";

/** Même structure pour tous : menu à gauche, ou barre en bas sur téléphone. Vert pour l'administrateur, bleu pour une agence. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const i18n = await getI18n();
  const { t } = i18n;
  const viewer = await requireUser();
  if (viewer.mustChangePassword) redirect("/nouveau-mot-de-passe");
  const [counters, alarms] = await Promise.all([getCounters(viewer), pendingAlarms(viewer, i18n)]);
  const space = viewer.role === "admin"
    ? <p className="inline-flex items-center gap-1.5 rounded-md bg-gold px-2 py-0.5 text-sm font-semibold text-brand-950"><ShieldCheck size={15} aria-hidden="true" />{t("Administration")}</p>
    : <div className="min-w-0 leading-tight"><p title={viewer.agencyName} className="truncate font-semibold lg:line-clamp-3 lg:break-words lg:whitespace-normal">{viewer.agencyName}</p><p className={`text-sm text-brand-100 ${viewer.agencyLogo ? "hidden lg:block" : ""}`}>{t("Espace agence")}</p></div>;

  return (
    <div data-space={viewer.role} className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-ink">{t("Aller au contenu")}</a>
      <header className="flex items-center justify-between gap-6 bg-brand-900 px-4 py-3.5 text-white sm:px-8 lg:hidden">
        <Logo className="text-2xl" />
        <div className="flex min-w-0 items-center gap-3 text-end">{viewer.role === "agency" && <AgencyLogo agencyId={viewer.agencyId} version={viewer.agencyLogo} />}{space}</div>
      </header>
      <aside className="hidden bg-brand-900 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto">
        <div className="grid gap-4 px-5 pt-6 pb-5"><Logo className="text-2xl" /><div className="flex min-w-0 items-center gap-3">{viewer.role === "agency" && <AgencyLogo agencyId={viewer.agencyId} version={viewer.agencyLogo} className="max-h-14 max-w-22" />}{space}</div></div>
        <SideNavigation role={viewer.role} counters={counters} />
        <div className="mt-auto border-t border-brand-800 px-5 py-4"><LanguageSwitcher full className="-ms-2.5 mb-2 h-10 text-brand-100 hover:bg-brand-800 hover:text-white has-focus-visible:outline-white" /><Account viewer={viewer} /></div>
      </aside>
      <div className="min-w-0">
        <main id="contenu" className="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-8 sm:pt-9 lg:pb-9">{children}</main>
        <LiveUpdates counters={counters} alarms={alarms} />
      </div>
      <BottomNavigation role={viewer.role} counters={counters} account={<><LanguageSwitcher full className="-ms-2.5 mb-2 h-11 hover:bg-canvas" /><Account viewer={viewer} /></>} />
    </div>
  );
}

/** Lisible sur le menu coloré comme sur la fenêtre blanche du téléphone : la couleur vient du parent. */
async function Account({ viewer }: { viewer: Viewer }) {
  const { t } = await getI18n();
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate font-medium">{viewer.name}</p>
        <p className="truncate text-sm opacity-80">{viewer.email}</p>
      </div>
      <form action={logoutAction}>
        <button type="submit" aria-label={t("Se déconnecter")} title={t("Se déconnecter")} className="grid size-11 place-items-center rounded-lg opacity-80 hover:bg-current/10 hover:opacity-100 focus-visible:outline-current"><LogOut size={20} className="rtl:-scale-x-100" /></button>
      </form>
    </div>
  );
}
