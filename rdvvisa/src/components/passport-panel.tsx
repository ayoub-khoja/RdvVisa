import { Trash2, TriangleAlert } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { PassportForm } from "@/components/forms/passport-form";
import { PASSPORT_LABELS } from "@/components/forms/passport-labels";
import { ActionButton } from "@/components/ui/action-form";
import { Modal } from "@/components/ui/modal";
import { Panel } from "@/components/ui/page";
import { getI18n } from "@/i18n/server";
import { daysBetween, today } from "@/lib/dates";
import { compareNames } from "@/lib/names";
import { EXPIRY_WARNING_DAYS, PASSPORT_FIELDS, passportName, type PassportDetails, type PassportField } from "@/lib/passport";
import { deletePassportAction, renameClientAction } from "@/server/modules/clients/actions";
import type { ClientPassport } from "@/server/modules/clients/passports";

const photoUrl = (id: number) => `/api/passeport/${id}`;

/** Le passeport d'un client : sa photo, et chaque information à copier dans France-Visas puis TLScontact. */
export async function PassportPanel({ client, passports }: { client: { id: number; fullName: string }; passports: ClientPassport[] }) {
  const { t, formatDate, formatDateTime } = await getI18n();
  const [current, ...older] = passports;
  const details = current?.details;
  const add = (first: boolean) => <Modal size={first ? "md" : "sm"} variant={first ? "primary" : "secondary"} trigger={first ? t("Ajouter le passeport") : t("Nouveau passeport")} title={t("Passeport de {name}", { name: client.fullName })}><PassportForm clientId={client.id} /></Modal>;
  if (!current) {
    return (
      <div className="mb-6">
        <Panel title={t("Passeport")}>
          <div className="grid justify-items-start gap-3">
            <p className="max-w-3xl text-ink-soft">{t("Prenez son passeport en photo : RdvVisa lit les informations, et vous les copiez dans France-Visas et TLScontact sans rien retaper.")}</p>
            {add(true)}
          </div>
        </Panel>
      </div>
    );
  }
  const left = details ? daysBetween(today(), details.expiryDate) : 0;
  const shown = (name: PassportField, value: PassportDetails) =>
    name === "sex" ? (value.sex === "M" ? t("Masculin") : value.sex === "F" ? t("Féminin") : "") : name.endsWith("Date") ? value[name] && formatDate(value[name]) : value[name];
  const warning = (text: string) => <p className="flex gap-2 rounded-lg bg-warning-soft px-4 py-3 text-warning"><TriangleAlert size={19} aria-hidden="true" className="mt-0.5 shrink-0" /><span>{text}</span></p>;
  const passport = details ? passportName(details) : "";
  const names = compareNames(client.fullName, passport);
  return (
    <div className="mb-6">
      <Panel title={t("Passeport")} action={<div className="flex flex-wrap gap-2">
        {details && <Modal size="sm" variant="secondary" trigger={t("Modifier")} title={t("Passeport de {name}", { name: client.fullName })}><PassportForm passport={{ id: current.id, details, photoUrl: current.hasPhoto ? photoUrl(current.id) : undefined }} /></Modal>}
        {add(false)}
      </div>}>
        <div className="grid gap-4">
          {!details && warning(t("Ce passeport n'est plus lisible sur ce serveur. Ajoutez-le de nouveau."))}
          {details && left < EXPIRY_WARNING_DAYS && warning(left < 0
            ? t("Ce passeport a expiré le {date}.", { date: { day: details.expiryDate } })
            : t("Ce passeport expire le {date}. Il doit rester valable au moins 3 mois après le retour du voyage.", { date: { day: details.expiryDate } }))}
          {details && !names.same && (
            <div className="grid justify-items-start gap-2">
              {warning(names.stranger
                ? t("Ce passeport semble être celui d'une autre personne. Nom du client : {name}. Passeport : {passport}", { name: client.fullName, passport })
                : names.missing.length
                ? t("Nom du client : {name}. Il manque {words}. Passeport : {passport}", { name: client.fullName, words: names.missing.join(" "), passport })
                : t("Nom du client : {name}. Passeport : {passport}", { name: client.fullName, passport }))}
              <ActionButton size="sm" variant={names.stranger ? "secondary" : "primary"} action={renameClientAction} fields={{ id: client.id, fullName: passport }}>{t("Utiliser le nom du passeport")}</ActionButton>
            </div>
          )}
          <div className={`grid items-start gap-5 ${current.hasPhoto ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}>
            {current.hasPhoto && (
              <a href={photoUrl(current.id)} target="_blank" title={t("Agrandir la photo")} className="block overflow-hidden rounded-lg border border-line bg-canvas">
                {/* eslint-disable-next-line @next/next/no-img-element -- photo privée, servie sans cache ni copie réduite */}
                <img src={photoUrl(current.id)} alt={t("Photo du passeport")} className="max-h-96 w-full object-contain" />
              </a>
            )}
            {details && (
              <dl className="grid gap-x-6 sm:grid-cols-2">
                {PASSPORT_FIELDS.filter((name) => details[name]).map((name) => {
                  const value = shown(name, details);
                  const label = t(PASSPORT_LABELS[name]);
                  return (
                    <div key={name} className="flex items-center justify-between gap-2 border-b border-line py-1.5">
                      <div className="min-w-0"><dt className="text-sm text-ink-soft">{label}</dt><dd className="font-semibold break-words"><bdi>{value}</bdi></dd></div>
                      <CopyButton size="icon" text={value} label={t("Copier : {label}", { label })} done={t("{label} : copié.", { label })} />
                    </div>
                  );
                })}
              </dl>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
            <p>{t("Ajouté le {moment}. Visible seulement par l'agence et l'administrateur.", { moment: { moment: current.createdAt } })}</p>
            <ActionButton size="sm" variant="quietDanger" action={deletePassportAction} fields={{ id: current.id }} confirm={t("Supprimer ce passeport et sa photo pour toujours ?")}>{t("Supprimer")}</ActionButton>
          </div>
          {older.length > 0 && (
            <details className="border-t border-line pt-4">
              <summary className="cursor-pointer font-medium">{t("Anciens passeports ({count})", { count: older.length })}</summary>
              <ul className="mt-3 grid gap-2">
                {older.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-canvas px-4 py-2">
                    <p><bdi className="font-semibold">{row.details?.number ?? "-"}</bdi> <span className="text-sm text-ink-soft">{t("ajouté le {moment}", { moment: formatDateTime(row.createdAt) })}</span></p>
                    <div className="flex items-center gap-2">
                      {row.hasPhoto && <a href={photoUrl(row.id)} target="_blank" className="font-medium text-brand-700 underline">{t("Voir la photo")}</a>}
                      <ActionButton size="icon" variant="quietDanger" action={deletePassportAction} fields={{ id: row.id }} confirm={t("Supprimer ce passeport et sa photo pour toujours ?")}><Trash2 size={17} aria-hidden="true" /><span className="sr-only">{t("Supprimer")}</span></ActionButton>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </Panel>
    </div>
  );
}
