"use client";

import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toaster";
import { useI18n } from "@/i18n/client";

export function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const copy = () => navigator.clipboard.writeText(text).then(() => toast(done), () => toast(t("Copie impossible : sélectionnez le texte.")));
  return <Button variant="secondary" size="sm" onClick={copy}><Copy aria-hidden className="size-4" />{label}</Button>;
}
