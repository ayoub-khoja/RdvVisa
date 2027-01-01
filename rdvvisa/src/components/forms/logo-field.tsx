"use client";

import { ImageUp } from "lucide-react";
import { useRef, useState } from "react";
import { useFieldError } from "@/components/ui/action-form";
import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";

const MAX_WIDTH = 480;
const MAX_HEIGHT = 192;

/**
 * Réduit l'image avant l'envoi. Un logo transparent reçoit un fond qui le garde lisible partout :
 * clair sous un logo foncé, foncé sous un logo clair.
 */
async function prepareLogo(file: File) {
  const source = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  const fit = (padding: number) => {
    const scale = Math.min((MAX_WIDTH - 2 * padding) / source.width, (MAX_HEIGHT - 2 * padding) / source.height, 1);
    const [width, height] = [Math.max(1, Math.round(source.width * scale)), Math.max(1, Math.round(source.height * scale))];
    canvas.width = width + 2 * padding;
    canvas.height = height + 2 * padding;
    return () => context.drawImage(source, padding, padding, width, height);
  };
  fit(0)();

  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let [opacity, light] = [0, 0];
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!;
    opacity += alpha;
    light += alpha * (0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!);
  }
  if (!opacity) throw new Error("image vide");
  if (opacity / (data.length / 4) < 250) {
    const draw = fit(16);
    context.fillStyle = light / opacity > 150 ? "#0b2470" : "#eff4fe";
    context.fillRect(0, 0, canvas.width, canvas.height);
    draw();
  }
  return canvas.toDataURL("image/webp", 0.92);
}

export function LogoField({ current }: { current: string | null }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState("");
  const error = useFieldError("logo") ?? problem;
  // Après l'enregistrement, `current` change : le choix en cours est alors déjà en place.
  const [saved, setSaved] = useState(current);
  if (saved !== current) {
    setSaved(current);
    setValue("");
  }
  const preview = value === "retirer" ? null : value || current;

  async function choose(file: File | undefined) {
    if (input.current) input.current.value = "";
    if (!file) return;
    try {
      setValue(await prepareLogo(file));
      setProblem("");
    } catch {
      setProblem(t("Cette image ne s'ouvre pas. Choisissez un fichier PNG, JPG ou WebP."));
    }
  }

  return (
    <div className="grid gap-1.5">
      <p className="font-medium">{t("Logo")}</p>
      <div className="flex flex-wrap items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local, pas encore sur le serveur */}
        {preview ? <img src={preview} alt={t("Logo choisi")} className="max-h-16 max-w-44 rounded-md" />
          : <span className="grid h-16 w-24 place-items-center rounded-md bg-brand-50 text-brand-700"><ImageUp size={24} aria-hidden="true" /></span>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => input.current?.click()}>{preview ? t("Changer le logo") : t("Choisir un logo")}</Button>
          {preview && <Button variant="danger" onClick={() => setValue(current ? "retirer" : "")}>{t("Retirer")}</Button>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" aria-label={t("Fichier du logo")} className="hidden" onChange={(event) => choose(event.target.files?.[0])} />
      <input type="hidden" name="logo" value={value} readOnly />
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : <p className="text-sm text-ink-soft">{value ? t("N'oubliez pas d'enregistrer.") : t("PNG, JPG ou WebP. La taille est ajustée automatiquement.")}</p>}
    </div>
  );
}
