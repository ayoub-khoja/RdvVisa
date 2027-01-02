"use client";

import { Copy } from "lucide-react";
import { Button, type ButtonStyle } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { useI18n } from "@/i18n/client";

/** Avec `size="icon"`, seule l'icône se voit : `label` est lu à voix haute et affiché au survol. */
export function CopyButton({ text, label, done, size = "sm" }: Pick<ButtonStyle, "size"> & { text: string; label: string; done: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const copy = () => navigator.clipboard.writeText(text).then(() => toast(done), () => toast(t("Copie impossible : sélectionnez le texte.")));
  if (size === "icon") return <Button variant="quiet" size="icon" aria-label={label} title={label} onClick={copy}><Copy aria-hidden className="size-4" /></Button>;
  return <Button variant="secondary" size={size} onClick={copy}><Copy aria-hidden className="size-4" />{label}</Button>;
}
