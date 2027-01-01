"use client";

import {
  Building2, CalendarDays, CreditCard, Inbox, LayoutDashboard, Mailbox, MessageSquare, Settings, Users, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Counters } from "@/server/modules/dashboard/service";

type Item = { href: string; label: string; icon: LucideIcon; counter?: "toConfirm" | "emails" | "tickets" | "requests" };

const HOME: Item = { href: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard };
const APPOINTMENTS: Item = { href: "/rendez-vous", label: "Rendez-vous", icon: CalendarDays, counter: "toConfirm" };
const CLIENTS: Item = { href: "/clients", label: "Clients", icon: Users };
const EMAILS: Item = { href: "/emails", label: "Emails reçus", icon: Inbox, counter: "emails" };
const PAYMENTS: Item = { href: "/paiements", label: "Paiements", icon: CreditCard };
const TICKETS: Item = { href: "/tickets", label: "Tickets", icon: MessageSquare, counter: "tickets" };
const SETTINGS: Item = { href: "/reglages", label: "Réglages", icon: Settings };

const ADMIN_GROUPS: { title: string; items: Item[] }[] = [
  { title: "Suivi", items: [HOME, APPOINTMENTS, CLIENTS, EMAILS] },
  { title: "Agences", items: [
    { href: "/agences", label: "Agences", icon: Building2, counter: "requests" }, PAYMENTS, TICKETS, { href: "/boites", label: "Boîtes email", icon: Mailbox },
  ] },
  { title: "Système", items: [SETTINGS] },
];
const AGENCY_ITEMS = [HOME, APPOINTMENTS, CLIENTS, EMAILS, PAYMENTS, TICKETS, SETTINGS];

function NavLink({ item, counters, className, activeClass, idleClass }: { item: Item; counters: Counters; className: string; activeClass: string; idleClass: string }) {
  const active = usePathname().startsWith(item.href);
  const value = item.counter ? counters[item.counter] : 0;
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined}
      className={`flex shrink-0 items-center font-medium whitespace-nowrap transition-colors focus-visible:outline-white ${className} ${active ? activeClass : idleClass}`}>
      <item.icon size={18} aria-hidden="true" />
      {item.label}
      {value > 0 && <span className="ml-auto rounded-md bg-gold px-1.5 text-sm font-semibold text-brand-950">{value}</span>}
    </Link>
  );
}

/** Administrateur : menu vertical, groupé par type de travail. */
export function AdminNavigation({ counters }: { counters: Counters }) {
  return (
    <nav aria-label="Menu principal" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:gap-5 lg:overflow-visible lg:pb-4">
      {ADMIN_GROUPS.map((group) => (
        <div key={group.title} className="flex gap-1 lg:grid">
          <p className="hidden px-3 pb-1 text-sm text-brand-100/80 lg:block">{group.title}</p>
          {group.items.map((item) => (
            <NavLink key={item.href} item={item} counters={counters} className="gap-3 rounded-lg px-3 py-2" activeClass="bg-white text-brand-900" idleClass="text-brand-100 hover:bg-brand-800 hover:text-white" />
          ))}
        </div>
      ))}
    </nav>
  );
}

/** Agence : onglets en haut de la page. */
export function AgencyNavigation({ counters }: { counters: Counters }) {
  return (
    <nav aria-label="Menu principal" className="-mx-3 flex gap-1 overflow-x-auto">
      {AGENCY_ITEMS.map((item) => (
        <NavLink key={item.href} item={item} counters={counters} className="gap-2 border-b-[3px] px-3 pt-2 pb-2.5" activeClass="border-gold text-white" idleClass="border-transparent text-brand-100 hover:border-brand-600 hover:text-white" />
      ))}
    </nav>
  );
}
