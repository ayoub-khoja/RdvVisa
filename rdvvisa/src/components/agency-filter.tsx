import { buttonClass } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import type { Query } from "@/components/ui/page";

/** Filtre par agence de l'administrateur. Un simple formulaire GET : l'adresse reste partageable. */
export async function AgencyFilter({ agencies, value, hidden }: { agencies: { id: number; name: string }[]; value?: number; hidden: Query }) {
  const { t, stored } = await getI18n();
  return (
    <form className="flex min-w-0 gap-2">
      {Object.entries(hidden).map(([name, content]) => content === undefined ? null : <input key={name} type="hidden" name={name} value={content} />)}
      <select name="agence" defaultValue={value ?? ""} aria-label={t("Filtrer par agence")} className="h-11 lg:h-10 min-w-0 rounded-lg border border-line bg-surface px-3 text-base sm:text-[0.9375rem]">
        <option value="">{t("Toutes les agences")}</option>
        {agencies.map((agency) => <option key={agency.id} value={agency.id}>{stored(agency.name)}</option>)}
      </select>
      <button type="submit" className={buttonClass({ variant: "secondary" })}>{t("Filtrer")}</button>
    </form>
  );
}
