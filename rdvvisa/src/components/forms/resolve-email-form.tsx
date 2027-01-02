"use client";

import { useState } from "react";
import { ActionForm, SubmitButton, useFieldError } from "@/components/ui/action-form";
import { useI18n } from "@/i18n/client";
import { normalize } from "@/lib/text";
import { resolveEmailAction } from "@/server/modules/mail/actions";
import { SlotFields } from "./appointment-form";

type Option = { id: number; fullName: string; reference: string; agency: string };
const VISIBLE = 30;

export function ResolveEmailForm({ emailId, clients, suggestedIds, preselect, slot }: {
  emailId: number; clients: Option[]; suggestedIds: number[]; preselect: boolean; slot: { date?: string; time?: string; center?: string };
}) {
  const { t } = useI18n();
  return (
    <ActionForm action={resolveEmailAction}>
      <input type="hidden" name="id" value={emailId} />
      <ClientPicker clients={clients} suggestedIds={suggestedIds} preselect={preselect} />
      <SlotFields {...slot} />
      <div><SubmitButton>{t("Enregistrer le rendez-vous")}</SubmitButton></div>
    </ActionForm>
  );
}

/** Plusieurs clients possibles : une famille reçoit souvent un seul email. */
function ClientPicker({ clients, suggestedIds, preselect }: { clients: Option[]; suggestedIds: number[]; preselect: boolean }) {
  const { t, stored } = useI18n();
  const [selected, setSelected] = useState(() => new Set(preselect ? suggestedIds : []));
  const [query, setQuery] = useState("");
  const error = useFieldError("clientIds[]");
  const words = normalize(query).split(" ").filter(Boolean);
  const rank = (client: Option) => (selected.has(client.id) ? 0 : suggestedIds.includes(client.id) ? 1 : 2);
  const visible = clients
    .filter((client) => selected.has(client.id) || words.every((word) => normalize(`${client.fullName} ${client.reference}`).includes(word)))
    .sort((a, b) => rank(a) - rank(b)).slice(0, VISIBLE);

  function toggle(id: number) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 font-medium">{t("Client concerné")}</legend>
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t("Chercher un client")} placeholder={t("Chercher un client")}
        className="h-11 lg:h-10 rounded-lg border border-line px-3 text-base sm:text-[0.9375rem]" />
      <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {visible.map((client) => (
          <li key={client.id}>
            <label className="flex items-center gap-3 px-3 py-2 hover:bg-brand-50">
              <input type="checkbox" name="clientIds[]" value={client.id} checked={selected.has(client.id)} onChange={() => toggle(client.id)} className="size-4 accent-brand-700" />
              <span className="min-w-0 flex-1"><span className="font-medium">{client.fullName}</span> <span className="text-sm text-ink-soft">{[client.reference, stored(client.agency)].filter(Boolean).join(" · ")}</span></span>
              {suggestedIds.includes(client.id) && <span className="text-sm font-medium text-brand-700">{t("Probable")}</span>}
            </label>
          </li>
        ))}
        {!visible.length && <li className="px-3 py-3 text-ink-soft">{t("Aucun client trouvé.")}</li>}
      </ul>
      {error && <p className="text-sm text-danger">{error}</p>}
    </fieldset>
  );
}
