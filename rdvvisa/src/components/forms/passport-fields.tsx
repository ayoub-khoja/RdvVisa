"use client";

import { Camera, CircleAlert, CircleCheck, LoaderCircle, RotateCw } from "lucide-react";
import { useRef, useState } from "react";
import { useFieldError } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/fields";
import { useI18n } from "@/i18n/client";
import { compareNames } from "@/lib/names";
import { PASSPORT_FIELDS, passportName, type PassportDetails, type PassportField } from "@/lib/passport";
import { PASSPORT_LABELS } from "./passport-labels";

const EMPTY = Object.fromEntries(PASSPORT_FIELDS.map((name) => [name, ""])) as PassportDetails;
const DATES: readonly PassportField[] = ["birthDate", "issueDate", "expiryDate"];
const REQUIRED: readonly PassportField[] = ["surname", "givenNames", "birthDate", "number", "expiryDate"];
const STORED_SIDE = 1600;

type Status = "empty" | "reading" | "read" | "cut" | "unread" | "broken";

const toJpeg = (image: HTMLCanvasElement) => image.toDataURL("image/jpeg", 0.82);

/**
 * Photo du passeport, puis ses informations à comparer. Les codes sont lus dans le navigateur.
 * `optional` : dans le formulaire d'un nouveau client, rien n'est demandé tant qu'aucune photo n'est choisie.
 * `initial` : correction d'un passeport déjà enregistré, `photoUrl` étant sa photo.
 */
export function PassportFields({ optional = false, initial, photoUrl, onName }: {
  optional?: boolean; initial?: PassportDetails; photoUrl?: string; onName?: (name: string) => void;
}) {
  const { t, formatDate } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>("empty");
  const [photo, setPhoto] = useState("");
  const [values, setValues] = useState(initial ?? EMPTY);
  const [read, setRead] = useState<Partial<PassportDetails>>({});
  const checkedError = useFieldError("checked");
  const photoError = useFieldError("photo");
  const editing = Boolean(initial);
  const open = !optional || Boolean(photo);

  async function choose(file: File | undefined) {
    if (!file) return;
    setStatus("reading");
    try {
      const reader = await import("@/lib/passport-reader");
      const image = await reader.openImage(file);
      setPhoto(toJpeg(await reader.openImage(file, STORED_SIDE)));
      const found = await reader.readPassport(image).catch((error: unknown) => { console.error("[lecture]", error); return null; });
      if (!found) return setStatus("unread");
      const { nameCut, ...code } = found.passport;
      if (found.quarter) setPhoto(toJpeg(reader.turn(await reader.openImage(file, STORED_SIDE), found.quarter)));
      setValues({ ...EMPTY, ...code });
      setRead(code);
      onName?.(passportName(code));
      setStatus(nameCut ? "cut" : "read");
    } catch {
      setPhoto("");
      setStatus("broken");
    }
  }

  async function rotate() {
    const reader = await import("@/lib/passport-reader");
    const blob = await (await fetch(photo)).blob();
    setPhoto(toJpeg(reader.turn(await reader.openImage(blob, STORED_SIDE), 1)));
  }

  /** Une case changée à la main est comparée avec ce que disent les codes du passeport. */
  function difference(name: PassportField) {
    const code = read[name];
    if (!code) return undefined;
    if (name === "surname" || name === "givenNames") {
      const { same, missing } = compareNames(values[name], code);
      return same ? undefined : missing.length ? t("Il manque {words}. Passeport : {value}", { words: missing.join(" "), value: code }) : t("Passeport : {value}", { value: code });
    }
    return values[name].toUpperCase().trim() === code ? undefined : t("Passeport : {value}", { value: DATES.includes(name) ? formatDate(code) : code });
  }

  const busy = status === "reading";
  const notes: Partial<Record<Status, { good?: boolean; text: string }>> = {
    read: { good: true, text: t("Passeport lu : le numéro et les dates sont contrôlés. Comparez surtout le nom et les prénoms.") },
    cut: { text: t("Passeport lu, mais le nom est trop long pour les codes : complétez-le avec la photo.") },
    unread: { text: t("Codes illisibles. Reprenez la photo bien à plat, sans reflet, avec les deux lignes du bas entières. Vous pouvez aussi remplir les cases.") },
    broken: { text: t("Cette image ne s'ouvre pas. Choisissez une photo JPG ou PNG.") },
  };
  const note = notes[status];

  return (
    <fieldset className={`grid gap-4 ${optional ? "rounded-xl border border-line p-4" : ""}`}>
      <legend className={optional ? "px-1 font-semibold" : "sr-only"}>{t("Passeport")}</legend>
      {optional && <input type="hidden" name="passport" value={open ? "yes" : "no"} />}
      <input type="hidden" name="photo" value={photo} />
      {(photo || photoUrl) && (
        // eslint-disable-next-line @next/next/no-img-element -- image privée ou pas encore envoyée : rien à optimiser.
        <img src={photo || photoUrl} alt={t("Photo du passeport")} className="max-h-80 w-full rounded-lg bg-canvas object-contain" />
      )}
      {!editing && (
        <div className="flex flex-wrap items-center gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label={t("Photo du passeport")} className="hidden"
            onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
          <Button variant={photo ? "secondary" : "primary"} disabled={busy} aria-busy={busy} onClick={() => input.current?.click()}>
            {busy ? <LoaderCircle size={18} aria-hidden="true" className="animate-spin" /> : <Camera size={18} aria-hidden="true" />}
            {busy ? t("Lecture du passeport…") : photo ? t("Changer la photo") : t("Photo du passeport")}
          </Button>
          {status === "unread" && <Button variant="secondary" onClick={() => void rotate()}><RotateCw size={17} aria-hidden="true" />{t("Tourner la photo")}</Button>}
        </div>
      )}
      {!photo && !editing && !note && <p className="-mt-2 text-sm text-ink-soft">{t("Prenez la page avec la photo, bien à plat. RdvVisa lit les deux lignes de codes du bas et remplit les cases.")}</p>}
      {(note || photoError) && (
        <p role="status" className={`flex gap-2 rounded-lg px-3 py-2 ${note?.good && !photoError ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`}>
          {note?.good && !photoError ? <CircleCheck size={19} aria-hidden="true" className="mt-0.5 shrink-0" /> : <CircleAlert size={19} aria-hidden="true" className="mt-0.5 shrink-0" />}
          <span>{photoError ?? note?.text}</span>
        </p>
      )}
      {open && !busy && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {PASSPORT_FIELDS.map((name) => {
              const change = (value: string) => {
                const next = { ...values, [name]: value };
                setValues(next);
                if (name === "surname" || name === "givenNames") onName?.(passportName(next));
              };
              const warning = difference(name);
              const common = {
                name, label: t(PASSPORT_LABELS[name]) + (REQUIRED.includes(name) ? "" : ` (${t("facultatif")})`),
                hint: warning && <span className="font-medium text-danger">{warning}</span>,
              };
              return name === "sex" ? (
                <SelectField key={name} {...common} value={values.sex} onChange={(event) => change(event.target.value)}>
                  <option value="">-</option><option value="M">{t("Masculin")}</option><option value="F">{t("Féminin")}</option>
                </SelectField>
              ) : <TextField key={name} {...common} type={DATES.includes(name) ? "date" : "text"} dir={DATES.includes(name) ? undefined : "ltr"} autoComplete="off"
                className="uppercase" value={values[name]} onChange={(event) => change(event.target.value)} />;
            })}
          </div>
          <label className={`flex items-start gap-3 rounded-lg border p-3 ${checkedError ? "border-danger" : "border-line"}`}>
            <input type="checkbox" name="checked" className="mt-1 size-5 shrink-0 accent-brand-700" />
            <span><span className="font-medium">{t("J'ai comparé chaque case : c'est identique au passeport.")}</span>{checkedError && <span className="block text-sm text-danger">{checkedError}</span>}</span>
          </label>
        </>
      )}
    </fieldset>
  );
}
