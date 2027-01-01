"use client";

import { useI18n } from "@/i18n/client";
import { SelectField } from "@/components/ui/fields";

export type AgencyOption = { id: number; name: string };

export function AgencySelect({ agencies, defaultValue }: { agencies: AgencyOption[]; defaultValue?: number }) {
  const { t, stored } = useI18n();
  return (
    <SelectField label={t("Agence")} name="agencyId" defaultValue={defaultValue ?? ""}>
      <option value="" disabled>{t("Choisir une agence")}</option>
      {agencies.map((agency) => <option key={agency.id} value={agency.id}>{stored(agency.name)}</option>)}
    </SelectField>
  );
}
