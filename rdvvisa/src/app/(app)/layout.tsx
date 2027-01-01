import { LogOut } from "lucide-react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LiveUpdates } from "@/components/layout/live-updates";
import { Logo } from "@/components/layout/logo";
import { Navigation } from "@/components/layout/navigation";
import { requireUser } from "@/server/auth/session";
import { logoutAction } from "@/server/modules/account/actions";
import { getCounters } from "@/server/modules/dashboard/service";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireUser();
  if (viewer.mustChangePassword) redirect("/nouveau-mot-de-passe");
  const counters = await getCounters(viewer);
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Aller au contenu</a>
      <aside className="bg-brand-900 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-3 px-5 py-4 lg:py-6">
          <Logo />
          <LogoutButton className="lg:hidden" />
        </div>
        <Navigation isAdmin={viewer.role === "admin"} counters={counters} />
        <div className="mt-auto hidden items-center justify-between gap-2 border-t border-brand-800 px-5 py-4 lg:flex">
          <div className="min-w-0">
            <p className="truncate font-medium">{viewer.name}</p>
            <p className="truncate text-sm text-brand-100">{viewer.role === "admin" ? "Administrateur" : "Agence"}</p>
          </div>
          <LogoutButton />
        </div>
      </aside>
      <main id="contenu" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      <LiveUpdates counters={counters} />
    </div>
  );
}

function LogoutButton({ className = "" }: { className?: string }) {
  return (
    <form action={logoutAction} className={className}>
      <button type="submit" aria-label="Se déconnecter" title="Se déconnecter" className="rounded-lg p-2 text-brand-100 hover:bg-brand-800 hover:text-white">
        <LogOut size={18} />
      </button>
    </form>
  );
}
