"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { SelectField, TextArea, TextField } from "@/components/ui/fields";
import { createClientAction, importClientsAction, updateClientAction } from "@/server/modules/clients/actions";
import { AgencySelect, type AgencyOption } from "./agency-select";

type MailboxOption = { id: number; address: string; agencyId: number };
export type ClientValues = {
  id: number; agencyId: number; fullName: string; phone: string; reference: string; visaType: string;
  waitlistedOn: string | null; mailboxId: number | null; notes: string;
};

/** `agencies` est fourni à l'administrateur seulement ; une agence travaille toujours pour elle-même. */
export function ClientForm({ client, agencies, mailboxes }: { client?: ClientValues; agencies?: AgencyOption[]; mailboxes: MailboxOption[] }) {
  const [agencyId, setAgencyId] = useState(client?.agencyId ?? agencies?.[0]?.id);
  const boxes = agencyId ? mailboxes.filter((box) => box.agencyId === agencyId) : mailboxes;
  return (
    <ActionForm action={client ? updateClientAction : createClientAction}>
      {client && <input type="hidden" name="id" value={client.id} />}
      {!client && agencies && (
        <SelectField label="Agence" name="agencyId" value={agencyId} onChange={(event) => setAgencyId(Number(event.target.value))}>
          {agencies.map((agency) => <option key={agency.id} value={agency.id}>{agency.name}</option>)}
        </SelectField>
      )}
      <TextField label="Nom complet" name="fullName" defaultValue={client?.fullName} hint="Comme sur le passeport : RdvVisa le cherche dans les emails." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Référence TLScontact" name="reference" defaultValue={client?.reference} />
        <TextField label="Téléphone" name="phone" type="tel" defaultValue={client?.phone} />
        <TextField label="Type de visa" name="visaType" defaultValue={client?.visaType} />
        <TextField label="Inscrit sur la liste le" name="waitlistedOn" type="date" defaultValue={client?.waitlistedOn ?? ""} />
      </div>
      <SelectField key={agencyId} label="Boîte email utilisée" name="mailboxId" defaultValue={client?.mailboxId ?? ""}>
        <option value="">Aucune</option>
        {boxes.map((box) => <option key={box.id} value={box.id}>{box.address}</option>)}
      </SelectField>
      <TextArea label="Notes" name="notes" rows={3} defaultValue={client?.notes} />
      <div><SubmitButton>{client ? "Enregistrer" : "Ajouter le client"}</SubmitButton></div>
    </ActionForm>
  );
}

export function ImportClientsForm({ agencies }: { agencies?: AgencyOption[] }) {
  return (
    <ActionForm action={importClientsAction}>
      {agencies && <AgencySelect agencies={agencies} defaultValue={agencies[0]?.id} />}
      <TextArea label="Liste des clients" name="lines" rows={9} placeholder={"Nom complet ; Référence ; Téléphone ; Boîte email ; Date d'inscription"}
        hint="Une ligne par client, dans cet ordre, avec des points-virgules. Seul le nom est obligatoire. Vous pouvez aussi coller des lignes copiées depuis Excel." />
      <div><SubmitButton>Importer</SubmitButton></div>
    </ActionForm>
  );
}
