"use client";

import { useI18n } from "@/i18n/client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useI18n();
  return (
    <main className="grid min-h-[60dvh] place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">{t("La page n'a pas pu s'afficher")}</h1>
      <p className="text-ink-soft">{t("Vos données sont intactes. Réessayez dans un instant.")}</p>
      <Button onClick={reset}>{t("Réessayer")}</Button>
    </main>
  );
}
