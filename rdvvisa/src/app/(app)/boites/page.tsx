import { Mailbox } from "lucide-react";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { PasswordField, TextArea, TextField } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Panel, Table } from "@/components/ui/page";
import { rich } from "@/i18n/rich";
import { getI18n, pageTitle } from "@/i18n/server";
import { requireUser } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { addMailboxesAction, addOwnMailboxAction, connectMailboxAction, deleteMailboxAction, disconnectMailboxAction, readMailboxesAction } from "@/server/modules/mail/actions";
import { listMailboxes } from "@/server/modules/mail/mailboxes";

export const generateMetadata = pageTitle("Boîtes email");
/** Lire toutes les boîtes peut durer. */
export const maxDuration = 60;

const APP_PASSWORDS = "https://myaccount.google.com/apppasswords";

export default async function MailboxesPage() {
  const { t, stored, formatDateTime } = await getI18n();
  const viewer = await requireUser();
  const isAdmin = viewer.role === "admin";
  const agencies = isAdmin ? await agencyOptions() : [];
  const rows = await listMailboxes(viewer);
  return (
    <>
      <PageHeader title={t("Boîtes email")} description={t("Les adresses déjà utilisées sur TLScontact. Connectez-les une fois : RdvVisa y cherche les emails TLScontact toutes les 2 minutes, sans rien modifier.")}>
        {rows.some((row) => row.connected) && <ActionButton variant="secondary" action={readMailboxesAction}>{t("Lire maintenant")}</ActionButton>}
        {isAdmin ? <Modal trigger={t("Ajouter des boîtes")} title={t("Ajouter des boîtes email")}>
          <ActionForm action={addMailboxesAction}>
            <AgencySelect agencies={agencies} defaultValue={agencies[0]?.id} />
            <TextArea label={t("Adresses")} name="addresses" rows={8} hint={t("Collez toutes les adresses d'un coup, une par ligne.")} />
            <div><SubmitButton>{t("Ajouter")}</SubmitButton></div>
          </ActionForm>
        </Modal> : <Modal trigger={t("Connecter une boîte")} title={t("Connecter une boîte")}>
          <ActionForm action={addOwnMailboxAction}>
            <TextField label={t("Adresse email")} name="address" type="email" placeholder="agence@gmail.com" />
            <AccessFields />
            <div><SubmitButton>{t("Connecter la boîte")}</SubmitButton></div>
          </ActionForm>
        </Modal>}
      </PageHeader>
      <Panel flush>
        {rows.length ? (
          <Table head={[t("Adresse"), t("Clients"), t("Dernier email"), t("État"), ""]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><span className="font-semibold">{row.address}</span>{isAdmin && <span className="block text-sm text-ink-soft">{stored(row.agency)}</span>}</td><td>{row.clients ?? 0}</td>
                <td className="whitespace-nowrap">{row.lastEmailAt ? formatDateTime(row.lastEmailAt) : <span className="text-ink-soft">{t("Jamais reçu")}</span>}</td>
                <td className="min-w-44">
                  {!row.connected ? <Badge label="Pas connectée" tone="muted" /> : row.lastError
                    ? <><Badge label="Ne répond plus" tone="danger" /><span className="mt-1 block text-sm text-danger">{stored(row.lastError)}</span></>
                    : <><Badge label="Connectée" tone="success" />{row.lastReadAt && <span className="mt-1 block text-sm text-ink-soft">{t("Lue le {date}", { date: formatDateTime(row.lastReadAt) })}</span>}</>}
                </td>
                <td>
                  <div className="flex justify-end gap-2">
                    <Modal size="sm" variant={row.connected ? "secondary" : "primary"} trigger={row.connected ? t("Reconnecter") : t("Connecter")} title={t("Connecter {address}", { address: row.address })}>
                      <ActionForm action={connectMailboxAction}>
                        <input type="hidden" name="id" value={row.id} />
                        <AccessFields />
                        <div><SubmitButton>{t("Connecter la boîte")}</SubmitButton></div>
                      </ActionForm>
                    </Modal>
                    {row.connected ? <ActionButton size="sm" variant="danger" action={disconnectMailboxAction} fields={{ id: row.id }} confirm={t("Déconnecter {address} ? Ses nouveaux emails n'arriveront plus.", { address: row.address })}>{t("Déconnecter")}</ActionButton>
                      : <ActionButton size="sm" variant="danger" action={deleteMailboxAction} fields={{ id: row.id }} confirm={t("Supprimer {address} de RdvVisa ?", { address: row.address })}>{t("Supprimer")}</ActionButton>}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon={Mailbox} title={t("Aucune boîte enregistrée")}><p>{isAdmin ? t("Ajoutez vos adresses : elles permettent de savoir à quelle agence appartient chaque email.") : t("Connectez ici les boîtes de vos clients déjà inscrits. Pour un nouveau client, son adresse RdvVisa suffit.")}</p></EmptyState>}
      </Panel>
    </>
  );
}

/** Étapes chez Google et champs d'accès, pour une nouvelle boîte ou une reconnexion. */
async function AccessFields() {
  const { t } = await getI18n();
  return (
    <>
      <ol className="grid list-decimal gap-2 ps-5">
        <li>{t("Ouvrez ce compte Google et activez la validation en deux étapes.")}</li>
        <li>{rich(t("Créez un <a>mot de passe d'application</a> nommé RdvVisa."), { a: (content) => <a href={APP_PASSWORDS} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">{content}</a> })}</li>
        <li>{t("Collez ici les 16 lettres affichées par Google.")}</li>
      </ol>
      <PasswordField label={t("Mot de passe d'application")} name="password" autoComplete="off" hint={t("Il est enregistré chiffré. Changer le mot de passe du compte Google l'annule : il faudra alors reconnecter la boîte.")} />
      <details>
        <summary className="cursor-pointer font-medium text-brand-700">{t("Autre messagerie que Gmail")}</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-[2fr_1fr]">
          <TextField label={t("Serveur IMAP")} name="host" placeholder="imap.exemple.com" />
          <TextField label={t("Port")} name="port" inputMode="numeric" defaultValue="993" />
        </div>
      </details>
    </>
  );
}
