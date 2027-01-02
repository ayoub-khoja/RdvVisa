import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getI18n } from "@/i18n/server";
import { PAGE_SIZE } from "@/lib/constants";
import { buttonClass } from "./button";

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-base text-ink-soft">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Panel({ title, action, children, flush = false }: { title?: string; action?: ReactNode; children: ReactNode; flush?: boolean }) {
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-surface">
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className={flush ? "" : `px-5 pb-5 ${title ? "" : "pt-5"}`}>{children}</div>
    </section>
  );
}

export function EmptyState({ title, icon: Icon, children }: { title: string; icon?: LucideIcon; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-2 px-6 py-12 text-center">
      {Icon && <span className="mb-2 grid size-14 place-items-center rounded-full bg-brand-50 text-brand-700"><Icon size={26} aria-hidden="true" /></span>}
      <p className="text-lg font-semibold">{title}</p>
      {children && <div className="max-w-md text-ink-soft">{children}</div>}
    </div>
  );
}

export type Query = Record<string, string | number | undefined>;

export function withQuery(path: string, query: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export function Tabs({ label, items }: { label: string; items: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav aria-label={label} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1">
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.active ? "page" : undefined}
          className={`whitespace-nowrap rounded-md px-3 py-1.5 font-medium ${item.active ? "bg-brand-700 text-white" : "text-ink-soft hover:bg-brand-50 hover:text-ink"}`}>
          {item.label}{item.count ? ` (${item.count})` : ""}
        </Link>
      ))}
    </nav>
  );
}

export async function Pagination({ path, query, page, total }: { path: string; query: Query; page: number; total: number }) {
  const { t } = await getI18n();
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;
  const link = (target: number, label: string, enabled: boolean) => enabled
    ? <Link href={withQuery(path, { ...query, page: target })} className={buttonClass({ variant: "secondary", size: "sm" })}>{label}</Link>
    : <span className={`${buttonClass({ variant: "secondary", size: "sm" })} opacity-50`}>{label}</span>;
  return (
    <nav aria-label={t("Pages")} className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
      {link(page - 1, t("Précédent"), page > 1)}
      <span className="text-sm text-ink-soft">{t("Page {page} sur {pages}", { page, pages })}</span>
      {link(page + 1, t("Suivant"), page < pages)}
    </nav>
  );
}

export async function SearchForm({ label, value, hidden = {} }: { label: string; value?: string; hidden?: Query }) {
  const { t } = await getI18n();
  return (
    <form role="search" className="flex min-w-0 flex-[1_1_18rem] gap-2 sm:max-w-md">
      {Object.entries(hidden).map(([name, content]) => content === undefined ? null : <input key={name} type="hidden" name={name} value={content} />)}
      <input type="search" name="q" defaultValue={value} aria-label={label} placeholder={label}
        className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-base sm:text-[0.9375rem]" />
      <button type="submit" className={buttonClass({ variant: "secondary" })}>{t("Chercher")}</button>
    </form>
  );
}

export type Figure = { label: string; value: ReactNode; href?: string; alert?: boolean };

/** Chiffres clés sur une ligne, avec un lien vers le détail. */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
      {items.map(({ label, value, href, alert }) => (
        <div key={label} className="relative bg-surface px-5 py-4 last:odd:col-span-2 lg:last:odd:col-span-1">
          <dt className="text-sm text-ink-soft">{label}</dt>
          <dd className={`mt-0.5 text-2xl font-semibold tracking-tight sm:text-[1.75rem] ${alert ? "text-danger" : ""}`}>
            {href ? <Link href={href} className="after:absolute after:inset-0 hover:underline">{value}</Link> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Tableau qui défile horizontalement dans son cadre sur petit écran. */
export async function Table({ head, children }: { head: string[]; children: ReactNode }) {
  const { t } = await getI18n();
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-start">
        <thead className="border-b border-line bg-canvas/60 text-sm text-ink-soft">
          <tr>{head.map((label) => <th key={label} scope="col" className="whitespace-nowrap px-5 py-2.5 text-start font-medium">{label || <span className="sr-only">{t("Actions")}</span>}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:px-5 [&_tr]:transition-colors [&_tr:hover]:bg-brand-50/60 [&_td]:py-3 [&_td]:align-middle">{children}</tbody>
      </table>
    </div>
  );
}
