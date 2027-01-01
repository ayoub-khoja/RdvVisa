"use client";

import {
  Building2, CalendarDays, CreditCard, Inbox, LayoutDashboard, Mailbox, MessageSquare, Settings, Users, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Counters } from "@/server/modules/dashboard/service";

type Item = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean; counter?: "toConfirm" | "emails" | "tickets" };

const ITEMS: Item[] = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/rendez-vous", label: "Rendez-vous", icon: CalendarDays, counter: "toConfirm" },
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/emails", label: "Emails reçus", icon: Inbox, counter: "emails" },
  { href: "/agences", label: "Agences", icon: Building2, adminOnly: true },
  { href: "/paiements", label: "Paiements", icon: CreditCard },
  { href: "/tickets", label: "Tickets", icon: MessageSquare, counter: "tickets" },
  { href: "/boites", label: "Boîtes email", icon: Mailbox, adminOnly: true },
  { href: "/reglages", label: "Réglages", icon: Settings },
];

export function Navigation({ isAdmin, counters }: { isAdmin: boolean; counters: Counters }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu principal" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:pb-0">
      {ITEMS.filter((item) => isAdmin || !item.adminOnly).map(({ href, label, icon: Icon, counter }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        const value = counter ? counters[counter] : 0;
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 font-medium transition-colors focus-visible:outline-white ${active ? "bg-white text-brand-900" : "text-brand-100 hover:bg-brand-800 hover:text-white"}`}>
            <Icon size={18} aria-hidden="true" />
            <span className="whitespace-nowrap">{label}</span>
            {value > 0 && <span className="ml-auto rounded-md bg-[#f4b740] px-1.5 text-sm font-semibold text-brand-950">{value}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
