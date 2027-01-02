"use client";

import { useState } from "react";
import { PassportFields } from "@/components/forms/passport-fields";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { SelectField, TextArea, TextField } from "@/components/ui/fields";
import { useI18n } from "@/i18n/client";
import { createClientAction, importClientsAction, updateClientAction } from "@/server/modules/clients/actions";
import { AgencySelect, type AgencyOption } from "./agency-select";

export type MailboxOption = { id: number; address: string; agencyId: number };
export type ClientValues = {
  id: number; agencyId: number; fullName: string; phone: string; reference: string; visaType: string;
  waitlistedOn: string | null; mailboxId: number | null; notes: string;
};

/** `ownAddress` : sans boîte choisie, le nouveau client reçoit sa propre adresse. `agencies` est fourni à l'administrateur seulement ; une agence travaille toujours pour elle-même. */
export function ClientForm({ client, agencies, mailboxes, ownAddress = false }: { client?: ClientValues; agencies?: AgencyOption[]; mailboxes: MailboxOption[]; ownAddress?: boolean }) {
  const { t, stored } = useI18n();
  const [agencyId, setAgencyId] = useState(client?.agencyId ?? agencies?.[0]?.id);
  const [fullName, setFullName] = useState(client?.fullName ?? "");
  const boxes = agencyId ? mailboxes.filter((box) => box.agencyId === agencyId) : mailboxes;
  return (
    <ActionForm action={client ? updateClientAction : createClientAction}>
      {client && <input type="hidden" name="id" value={client.id} />}
      {!client && agencies && (
        <SelectField label={t("Agence")} name="agencyId" value={agencyId} onChange={(event) => setAgencyId(Number(event.target.value))}>
          {agencies.map((agency) => <option key={agency.id} value={agency.id}>{stored(agency.name)}</option>)}
        </SelectField>
      )}
      {!client && <PassportFields optional onName={setFullName} />}
      <TextField label={t("Nom complet")} name="fullName" value={fullName} onChange={(event) => setFullName(event.target.value)} hint={t("Comme sur le passeport : RdvVisa le cherche dans les emails.")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t("Référence TLScontact")} name="reference" defaultValue={client?.reference} />
        <TextField label={t("Téléphone")} name="phone" type="tel" defaultValue={client?.phone} />
        <TextField label={t("Type de visa")} name="visaType" defaultValue={client?.visaType} />
        <TextField label={t("Inscrit sur la liste le")} name="waitlistedOn" type="date" defaultValue={client?.waitlistedOn ?? ""} />
      </div>
      <SelectField key={agencyId} label={t("Boîte email utilisée")} hint={ownAddress ? t("Son adresse RdvVisa sert à ouvrir ses comptes France-Visas et TLScontact : ses codes et ses rendez-vous arrivent seuls.") : undefined} name="mailboxId" defaultValue={client?.mailboxId ?? ""}>
        <option value="">{ownAddress ? t("Créer son adresse RdvVisa") : t("Aucune")}</option>
        {boxes.map((box) => <option key={box.id} value={box.id}>{box.address}</option>)}
      </SelectField>
      <TextArea label={t("Notes")} name="notes" rows={3} defaultValue={client?.notes} />
      <div><SubmitButton>{client ? t("Enregistrer") : t("Ajouter le client")}</SubmitButton></div>
    </ActionForm>
  );
}

export function ImportClientsForm({ agencies }: { agencies?: AgencyOption[] }) {
  const { t } = useI18n();
  return (
    <ActionForm action={importClientsAction}>
      {agencies && <AgencySelect agencies={agencies} defaultValue={agencies[0]?.id} />}
      <TextArea label={t("Liste des clients")} name="lines" rows={9} placeholder={t("Nom complet ; Référence ; Téléphone ; Boîte email ; Date d'inscription")}
        hint={t("Une ligne par client, dans cet ordre, avec des points-virgules. Seul le nom est obligatoire. Vous pouvez aussi coller des lignes copiées depuis Excel.")} />
      <div><SubmitButton>{t("Importer")}</SubmitButton></div>
    </ActionForm>
  );
}
