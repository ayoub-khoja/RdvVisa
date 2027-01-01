import { buttonClass } from "@/components/ui/button";
import type { Query } from "@/components/ui/page";

/** Filtre par agence de l'administrateur. Un simple formulaire GET : l'adresse reste partageable. */
export function AgencyFilter({ agencies, value, hidden }: { agencies: { id: number; name: string }[]; value?: number; hidden: Query }) {
  return (
    <form className="flex min-w-0 gap-2">
      {Object.entries(hidden).map(([name, content]) => content === undefined ? null : <input key={name} type="hidden" name={name} value={content} />)}
      <select name="agence" defaultValue={value ?? ""} aria-label="Filtrer par agence" className="h-10 min-w-0 rounded-lg border border-line bg-surface px-3 text-base sm:text-[0.9375rem]">
        <option value="">Toutes les agences</option>
        {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
      </select>
      <button type="submit" className={buttonClass({ variant: "secondary" })}>Filtrer</button>
    </form>
  );
}
