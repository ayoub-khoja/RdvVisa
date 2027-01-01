import { Mailbox } from "lucide-react";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextArea } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Panel, Table } from "@/components/ui/page";
import { getI18n, pageTitle } from "@/i18n/server";
import { requireAdmin } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { addMailboxesAction, deleteMailboxAction } from "@/server/modules/mail/actions";
import { listMailboxes } from "@/server/modules/mail/mailboxes";

export const generateMetadata = pageTitle("Boîtes email");

export default async function MailboxesPage() {
  const { t, stored, formatDateTime } = await getI18n();
  await requireAdmin();
  const agencies = await agencyOptions();
  const rows = await listMailboxes();
  return (
    <>
      <PageHeader title={t("Boîtes email")} description={t("Les adresses inscrites sur TLScontact. RdvVisa n'a pas besoin de leurs mots de passe : chacune transfère ses emails vers la boîte centrale.")}>
        <Modal trigger={t("Ajouter des boîtes")} title={t("Ajouter des boîtes email")}>
          <ActionForm action={addMailboxesAction}>
            <AgencySelect agencies={agencies} defaultValue={agencies[0]?.id} />
            <TextArea label={t("Adresses")} name="addresses" rows={8} hint={t("Collez toutes les adresses d'un coup, une par ligne.")} />
            <div><SubmitButton>{t("Ajouter")}</SubmitButton></div>
          </ActionForm>
        </Modal>
      </PageHeader>
      <Panel flush>
        {rows.length ? (
          <Table head={[t("Adresse"), t("Agence"), t("Clients"), t("Dernier email"), ""]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="font-semibold">{row.address}</td><td>{stored(row.agency)}</td><td>{row.clients ?? 0}</td>
                <td className="whitespace-nowrap">{row.lastEmailAt ? formatDateTime(row.lastEmailAt) : <span className="text-ink-soft">{t("Jamais reçu")}</span>}</td>
                <td className="text-end"><ActionButton size="sm" variant="danger" action={deleteMailboxAction} fields={{ id: row.id }} confirm={t("Supprimer {address} de RdvVisa ?", { address: row.address })}>{t("Supprimer")}</ActionButton></td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon={Mailbox} title={t("Aucune boîte enregistrée")}><p>{t("Ajoutez vos adresses : elles permettent de savoir à quelle agence appartient chaque email.")}</p></EmptyState>}
      </Panel>
    </>
  );
}
