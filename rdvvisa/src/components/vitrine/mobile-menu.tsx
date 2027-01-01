"use client";

import { Menu, X } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { useState } from "react";

/** Liens de la page sur petit écran. Se referme dès qu'un lien est choisi, ou avec Échap. */
export function MobileMenu({ links }: { links: { href: string; label: string }[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden" onKeyDown={(event) => event.key === "Escape" && setOpen(false)}>
      <button type="button" aria-expanded={open} aria-controls="menu-mobile" aria-label={open ? t("Fermer le menu") : t("Ouvrir le menu")} onClick={() => setOpen(!open)}
        className="grid size-11 place-items-center rounded-lg hover:bg-white/10 focus-visible:outline-white">
        {open ? <X size={24} /> : <Menu size={24} />}
      </button>
      <nav id="menu-mobile" aria-label={t("Menu")} hidden={!open} className="absolute inset-x-0 top-16 border-t border-white/15 bg-europe-950 px-5 pb-4 shadow-lg sm:px-8">
        {links.map((link) => (
          <a key={link.href} href={link.href} onClick={() => setOpen(false)} className="block border-b border-white/10 py-3.5 text-lg last:border-0 focus-visible:outline-white">{link.label}</a>
        ))}
      </nav>
    </div>
  );
}
