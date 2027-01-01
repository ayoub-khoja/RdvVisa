import { Mailbox } from "lucide-react";
import type { Metadata } from "next";
import { AgencySelect } from "@/components/forms/agency-select";
import { ActionButton, ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextArea } from "@/components/ui/fields";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageHeader, Panel, Table } from "@/components/ui/page";
import { formatDateTime } from "@/lib/dates";
import { requireAdmin } from "@/server/auth/session";
import { agencyOptions } from "@/server/modules/agencies/service";
import { addMailboxesAction, deleteMailboxAction } from "@/server/modules/mail/actions";
import { listMailboxes } from "@/server/modules/mail/mailboxes";

export const metadata: Metadata = { title: "Boîtes email" };

export default async function MailboxesPage() {
  await requireAdmin();
  const agencies = await agencyOptions();
  const rows = await listMailboxes();
  return (
    <>
      <PageHeader title="Boîtes email" description="Les adresses inscrites sur TLScontact. RdvVisa n'a pas besoin de leurs mots de passe : chacune transfère ses emails vers la boîte centrale.">
        <Modal trigger="Ajouter des boîtes" title="Ajouter des boîtes email">
          <ActionForm action={addMailboxesAction}>
            <AgencySelect agencies={agencies} defaultValue={agencies[0]?.id} />
            <TextArea label="Adresses" name="addresses" rows={8} hint="Collez toutes les adresses d'un coup, une par ligne." />
            <div><SubmitButton>Ajouter</SubmitButton></div>
          </ActionForm>
        </Modal>
      </PageHeader>
      <Panel flush>
        {rows.length ? (
          <Table head={["Adresse", "Agence", "Clients", "Dernier email", ""]}>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="font-semibold">{row.address}</td><td>{row.agency}</td><td>{row.clients ?? 0}</td>
                <td className="whitespace-nowrap">{row.lastEmailAt ? formatDateTime(row.lastEmailAt) : <span className="text-ink-soft">Jamais reçu</span>}</td>
                <td className="text-right"><ActionButton size="sm" variant="danger" action={deleteMailboxAction} fields={{ id: row.id }} confirm={`Supprimer ${row.address} de RdvVisa ?`}>Supprimer</ActionButton></td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon={Mailbox} title="Aucune boîte enregistrée"><p>Ajoutez vos adresses : elles permettent de savoir à quelle agence appartient chaque email.</p></EmptyState>}
      </Panel>
    </>
  );
}
