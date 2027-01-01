"use client";

import {
  Building2, CalendarDays, CreditCard, Ellipsis, Inbox, LayoutDashboard, Mailbox, MessageSquare, Settings, Users, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import type { Message } from "@/i18n/translate";
import type { Viewer } from "@/server/auth/viewer";
import type { Counters } from "@/server/modules/dashboard/service";

type Item = { href: string; label: Message; shortLabel?: Message; icon: LucideIcon; counter?: "toConfirm" | "emails" | "tickets" | "requests" | "silentBoxes" };

const HOME: Item = { href: "/tableau-de-bord", label: "Tableau de bord", shortLabel: "Accueil", icon: LayoutDashboard };
const APPOINTMENTS: Item = { href: "/rendez-vous", label: "Rendez-vous", icon: CalendarDays, counter: "toConfirm" };
const CLIENTS: Item = { href: "/clients", label: "Clients", icon: Users };
const EMAILS: Item = { href: "/emails", label: "Emails reçus", shortLabel: "Emails", icon: Inbox, counter: "emails" };
const PAYMENTS: Item = { href: "/paiements", label: "Paiements", icon: CreditCard };
const TICKETS: Item = { href: "/tickets", label: "Tickets", icon: MessageSquare, counter: "tickets" };
const SETTINGS: Item = { href: "/reglages", label: "Réglages", icon: Settings };

const AGENCIES: Item = { href: "/agences", label: "Agences", icon: Building2, counter: "requests" };
const MAILBOXES: Item = { href: "/boites", label: "Boîtes email", icon: Mailbox, counter: "silentBoxes" };

type Role = Viewer["role"];

/** Menu complet, à gauche sur grand écran. */
const MENU: Record<Role, { title?: Message; items: Item[] }[]> = {
  admin: [
    { title: "Suivi", items: [HOME, APPOINTMENTS, CLIENTS, EMAILS] },
    { title: "Agences", items: [AGENCIES, PAYMENTS, TICKETS, MAILBOXES] },
    { title: "Système", items: [SETTINGS] },
  ],
  agency: [{ items: [HOME, APPOINTMENTS, CLIENTS, EMAILS, MAILBOXES, PAYMENTS, TICKETS, SETTINGS] }],
};

/** Téléphone : les pages les plus ouvertes restent sous le pouce, les autres sont dans « Plus ». */
const TABS: Record<Role, Item[]> = {
  admin: [HOME, APPOINTMENTS, AGENCIES, CLIENTS],
  agency: [HOME, APPOINTMENTS, CLIENTS, EMAILS],
};

const countOf = (item: Item, counters: Counters) => (item.counter ? counters[item.counter] : 0);

export function SideNavigation({ role, counters }: { role: Role; counters: Counters }) {
  const { t } = useI18n();
  const path = usePathname();
  return (
    <nav aria-label={t("Menu principal")} className="grid gap-5 px-3 pb-4">
      {MENU[role].map((group) => (
        <div key={group.title ?? "menu"} className="grid gap-1">
          {group.title && <p className="px-3 text-sm text-brand-100/80">{t(group.title)}</p>}
          {group.items.map((item) => {
            const active = path.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 font-medium transition-colors focus-visible:outline-white ${active ? "bg-white text-brand-900" : "text-brand-100 hover:bg-brand-800 hover:text-white"}`}>
                <item.icon size={18} aria-hidden="true" />
                {t(item.label)}
                <Count value={countOf(item, counters)} className="ms-auto" />
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Barre fixée en bas de l'écran. `account` : nom de la personne et bouton de déconnexion, dans « Plus ». */
export function BottomNavigation({ role, counters, account }: { role: Role; counters: Counters; account: ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const others = MENU[role].flatMap((group) => group.items).filter((item) => !TABS[role].includes(item));
  const inOthers = others.some((item) => path.startsWith(item.href));
  const close = () => sheet.current?.close();
  const tab = (active: boolean) =>
    `relative grid w-full justify-items-center gap-1 border-t-[3px] px-1 pt-2 pb-2.5 text-[0.8125rem] leading-tight font-medium whitespace-nowrap focus-visible:outline-white ${active ? "border-gold text-white" : "border-transparent text-brand-100"}`;

  return (
    <nav aria-label={t("Menu principal")} className="fixed inset-x-0 bottom-0 z-40 bg-brand-900 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto flex max-w-xl">
        {TABS[role].map((item) => {
          const active = path.startsWith(item.href);
          return (
            <li key={item.href} className="flex-auto">
              <Link href={item.href} aria-current={active ? "page" : undefined} className={tab(active)}>
                <item.icon size={22} aria-hidden="true" />
                {t(item.shortLabel ?? item.label)}
                <Count value={countOf(item, counters)} className="absolute top-0.5 start-1/2 ms-2" />
              </Link>
            </li>
          );
        })}
        <li className="flex-auto">
          <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()} className={tab(inOthers)}>
            <Ellipsis size={22} aria-hidden="true" />
            {t("Plus")}
            <Count value={others.reduce((total, item) => total + countOf(item, counters), 0)} className="absolute top-0.5 start-1/2" />
          </button>
        </li>
      </ul>
      {/* Un clic sur le fond touche la fenêtre elle-même : tout son contenu est dans le bloc intérieur. */}
      <dialog ref={sheet} aria-label={t("Autres pages")} onClick={(event) => event.target === event.currentTarget && close()}
        className="mx-auto mt-auto mb-0 w-full max-w-xl rounded-t-2xl bg-surface text-ink">
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="mb-2 flex items-center justify-between ps-3">
            <p className="text-lg font-semibold">{t("Plus")}</p>
            <button type="button" onClick={close} aria-label={t("Fermer")} className="grid size-11 place-items-center rounded-lg text-ink-soft hover:bg-canvas"><X size={22} /></button>
          </div>
          <ul>
            {others.map((item) => {
              const active = path.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link href={item.href} onClick={close} aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-4 rounded-lg px-3 py-3.5 text-base font-medium ${active ? "bg-brand-50 text-brand-700" : "hover:bg-canvas"}`}>
                    <item.icon size={22} aria-hidden="true" className="text-brand-700" />
                    {t(item.label)}
                    <Count value={countOf(item, counters)} className="ms-auto" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 border-t border-line pt-3 ps-3">{account}</div>
        </div>
      </dialog>
    </nav>
  );
}

function Count({ value, className }: { value: number; className: string }) {
  if (!value) return null;
  return <span className={`rounded-md bg-gold px-1.5 text-sm leading-5 font-semibold text-brand-950 ${className}`}>{value > 99 ? "99+" : value}</span>;
}
