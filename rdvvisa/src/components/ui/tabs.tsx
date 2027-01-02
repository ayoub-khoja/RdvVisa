"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

type Tab = { href: string; label: string; active: boolean; count?: number };

/** Onglets : ils défilent au doigt sur petit écran, et celui qui est choisi reste visible. */
export function Tabs({ label, items }: { label: string; items: Tab[] }) {
  const nav = useRef<HTMLElement>(null);
  const active = items.find((item) => item.active)?.href;
  useEffect(() => {
    const strip = nav.current;
    const tab = strip?.querySelector<HTMLElement>("[aria-current]");
    if (!strip || !tab) return;
    const frame = strip.getBoundingClientRect();
    const box = tab.getBoundingClientRect();
    if (box.left < frame.left || box.right > frame.right) strip.scrollLeft += box.left + box.width / 2 - (frame.left + frame.width / 2);
  }, [active]);
  return (
    <nav ref={nav} aria-label={label} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1 [scrollbar-width:none] lg:flex-wrap">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}
          className={`rounded-md px-3 py-2 font-medium whitespace-nowrap lg:py-1.5 ${item.active ? "bg-brand-700 text-white" : "text-ink-soft hover:bg-brand-50 hover:text-ink"}`}>
          {item.label}{item.count ? ` (${item.count})` : ""}
        </Link>
      ))}
    </nav>
  );
}
