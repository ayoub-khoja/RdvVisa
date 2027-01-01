import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { SelectField, TextField } from "@/components/ui/fields";
import { createAppointmentAction } from "@/server/modules/appointments/actions";

type ClientOption = { id: number; fullName: string; reference: string };

export function SlotFields({ date = "", time = "", center = "" }: { date?: string; time?: string; center?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <TextField label="Date" name="date" type="date" defaultValue={date} />
      <TextField label="Heure" name="time" type="time" defaultValue={time} />
      <TextField label="Centre" name="center" defaultValue={center} placeholder="Tunis" />
    </div>
  );
}

/** Avec `clientId`, le client est fixé ; sinon il se choisit dans `clients`. */
export function AppointmentForm({ clients, clientId }: { clients?: ClientOption[]; clientId?: number }) {
  return (
    <ActionForm action={createAppointmentAction}>
      {clientId ? <input type="hidden" name="clientId" value={clientId} /> : (
        <SelectField label="Client" name="clientId" defaultValue="">
          <option value="" disabled>Choisir un client</option>
          {clients?.map((client) => (
            <option key={client.id} value={client.id}>{client.fullName}{client.reference ? ` (${client.reference})` : ""}</option>
          ))}
        </SelectField>
      )}
      <SlotFields />
      <p className="text-sm text-ink-soft">Si le client a déjà un rendez-vous actif, celui-ci le remplace.</p>
      <div><SubmitButton>Enregistrer le rendez-vous</SubmitButton></div>
    </ActionForm>
  );
}
