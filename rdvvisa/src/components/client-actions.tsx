"use client";

import { ExternalLink, Eye, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { ClientForm, type ClientValues, type MailboxOption } from "@/components/forms/client-form";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Button, buttonClass } from "@/components/ui/button";
import { Modal, useModal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toaster";
import { useI18n } from "@/i18n/client";
import { deleteClientAction } from "@/server/modules/clients/actions";

/** Voir, modifier, supprimer : les trois icônes d'une ligne de la liste. `address` est l'adresse propre du client. */
export function ClientActions({ client, mailboxes, address }: { client: ClientValues; mailboxes: MailboxOption[]; address: string | null }) {
  const { t } = useI18n();
  const name = client.fullName;
  const view = t("Voir la fiche de {name}", { name });
  return (
    <div className="flex justify-end gap-0.5">
      <Link href={`/clients/${client.id}`} aria-label={view} title={view} className={buttonClass({ variant: "quiet", size: "icon" })}><Eye size={19} aria-hidden="true" /></Link>
      <Modal variant="quiet" size="icon" label={t("Modifier {name}", { name })} trigger={<Pencil size={18} aria-hidden="true" />} title={t("Modifier le client")}>
        <ClientForm client={client} mailboxes={mailboxes} />
      </Modal>
      <Modal variant="quietDanger" size="icon" label={t("Supprimer {name}", { name })} trigger={<Trash2 size={18} aria-hidden="true" />} title={t("Supprimer {name} ?", { name })}>
        <DeleteClient id={client.id} address={address} />
      </Modal>
    </div>
  );
}

function DeleteClient({ id, address }: { id: number; address: string | null }) {
  const { t } = useI18n();
  const modal = useModal();
  return (
    <ActionForm action={deleteClientAction}>
      <input type="hidden" name="id" value={id} />
      <p>{t("Sa fiche, ses rendez-vous et les photos de son passeport seront effacés pour toujours.")}</p>
      {address && <p className="rounded-lg bg-warning-soft px-4 py-3 text-warning">{t("Son adresse {address} et ses emails seront effacés aussi. Si un compte France-Visas ou TLScontact l'utilise, vous ne recevrez plus ses emails.", { address })}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={modal?.close}>{t("Annuler")}</Button>
        <SubmitButton variant="delete">{t("Supprimer")}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Ouvre le site du compte, avec l'adresse du client déjà copiée. */
export function OpenAccountSite({ url, name, address }: { url: string; name: string; address: string | null }) {
  const { t } = useI18n();
  const toast = useToast();
  const copy = () => { if (address) void navigator.clipboard.writeText(address).then(() => toast(t("Adresse copiée.")), () => undefined); };
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" onClick={copy} className={`${buttonClass({ variant: "secondary" })} max-sm:h-auto max-sm:min-h-11 max-sm:shrink max-sm:py-2 max-sm:text-center max-sm:whitespace-normal`}>
      <ExternalLink size={17} aria-hidden="true" className="shrink-0" />{address ? t("Copier l'adresse et ouvrir {name}", { name }) : t("Ouvrir {name}", { name })}
    </a>
  );
}
