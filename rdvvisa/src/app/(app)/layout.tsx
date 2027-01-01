import { LogOut, ShieldCheck } from "lucide-react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LiveUpdates } from "@/components/layout/live-updates";
import { Logo } from "@/components/layout/logo";
import { AdminNavigation, AgencyNavigation } from "@/components/layout/navigation";
import { requireUser } from "@/server/auth/session";
import { logoutAction } from "@/server/modules/account/actions";
import { getCounters } from "@/server/modules/dashboard/service";

/** Deux habillages bien distincts : console verte à menu latéral, ou espace agence bleu à onglets. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireUser();
  if (viewer.mustChangePassword) redirect("/nouveau-mot-de-passe");
  const counters = await getCounters(viewer);
  const content = (
    <>
      <main id="contenu" className={`mx-auto w-full px-4 py-6 sm:px-8 sm:py-9 ${viewer.role === "admin" ? "max-w-7xl" : "max-w-6xl"}`}>{children}</main>
      <LiveUpdates counters={counters} />
    </>
  );

  if (viewer.role === "admin") {
    return (
      <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        <SkipLink />
        <aside className="bg-brand-900 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto">
          <div className="flex items-center justify-between gap-3 px-5 py-4 lg:block lg:pt-6 lg:pb-5">
            <Logo className="text-2xl" />
            <p className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-gold px-2 py-0.5 text-sm font-semibold text-brand-950 lg:mt-3 lg:ml-0"><ShieldCheck size={15} aria-hidden="true" />Administration</p>
            <LogoutButton className="lg:hidden" />
          </div>
          <AdminNavigation counters={counters} />
          <div className="mt-auto hidden items-center justify-between gap-2 border-t border-brand-800 px-5 py-4 lg:flex">
            <div className="min-w-0">
              <p className="truncate font-medium">{viewer.name}</p>
              <p className="truncate text-sm text-brand-100">{viewer.email}</p>
            </div>
            <LogoutButton />
          </div>
        </aside>
        <div className="min-w-0">{content}</div>
      </div>
    );
  }

  return (
    <div data-space="agency" className="min-h-dvh">
      <SkipLink />
      <header className="bg-brand-900 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-8">
          <div className="flex items-center gap-4 py-4">
            <Logo className="text-2xl" />
            <div className="ml-auto min-w-0 text-right leading-tight">
              <p className="truncate font-semibold">{viewer.agencyName}</p>
              <p className="truncate text-sm text-brand-100">Espace agence<span className="hidden sm:inline"> · {viewer.name}</span></p>
            </div>
            <LogoutButton />
          </div>
          <AgencyNavigation counters={counters} />
        </div>
      </header>
      {content}
    </div>
  );
}

function SkipLink() {
  return <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-ink">Aller au contenu</a>;
}

function LogoutButton({ className = "" }: { className?: string }) {
  return (
    <form action={logoutAction} className={className}>
      <button type="submit" aria-label="Se déconnecter" title="Se déconnecter" className="grid size-10 place-items-center rounded-lg text-brand-100 hover:bg-brand-800 hover:text-white focus-visible:outline-white">
        <LogOut size={18} />
      </button>
    </form>
  );
}
