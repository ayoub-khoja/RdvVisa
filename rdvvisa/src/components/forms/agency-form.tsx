import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { TextField } from "@/components/ui/fields";
import { LogoField } from "./logo-field";
import { getI18n } from "@/i18n/server";
import { logoUrl } from "@/lib/logo";
import { toDinars } from "@/lib/money";
import { createAgencyAction, updateAgencyAction } from "@/server/modules/agencies/actions";

type AgencyValues = { id: number; name: string; contactName: string; phone: string; city: string; monthlyFee: number };

export async function AgencyForm({ agency, logo = null }: { agency?: AgencyValues; logo?: number | null }) {
  const { t } = await getI18n();
  return (
    <ActionForm action={agency ? updateAgencyAction : createAgencyAction}>
      {agency && <input type="hidden" name="id" value={agency.id} />}
      <TextField label={t("Nom de l'agence")} name="name" defaultValue={agency?.name} />
      {agency && <LogoField current={logoUrl(agency.id, logo)} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={t("Responsable")} name="contactName" defaultValue={agency?.contactName} />
        <TextField label={t("Téléphone")} name="phone" type="tel" defaultValue={agency?.phone} />
        <TextField label={t("Ville")} name="city" defaultValue={agency?.city} />
        <TextField label={t("Abonnement mensuel (DT)")} name="monthlyFee" inputMode="decimal" defaultValue={agency ? toDinars(agency.monthlyFee) : "0"} hint={t("0 si l'agence ne paie pas d'abonnement.")} />
      </div>
      {!agency && <TextField label={t("Email de connexion")} name="email" type="email" hint={t("Un mot de passe provisoire s'affichera juste après.")} />}
      <div><SubmitButton>{agency ? t("Enregistrer") : t("Créer l'agence et son compte")}</SubmitButton></div>
    </ActionForm>
  );
}
