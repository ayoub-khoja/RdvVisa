import { SelectField } from "@/components/ui/fields";

export type AgencyOption = { id: number; name: string };

export function AgencySelect({ agencies, defaultValue }: { agencies: AgencyOption[]; defaultValue?: number }) {
  return (
    <SelectField label="Agence" name="agencyId" defaultValue={defaultValue ?? ""}>
      <option value="" disabled>Choisir une agence</option>
      {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
    </SelectField>
  );
}
