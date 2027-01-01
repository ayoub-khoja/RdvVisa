import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { buttonClass } from "@/components/ui/button";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className="grid min-h-[60dvh] place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">{t("Cette page n'existe pas")}</h1>
      <p className="text-ink-soft">{t("L'élément a été supprimé, ou vous n'y avez pas accès.")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/tableau-de-bord" className={buttonClass()}>{t("Tableau de bord")}</Link>
        <Link href="/" className={buttonClass({ variant: "secondary" })}>{t("Page d'accueil")}</Link>
      </div>
    </main>
  );
}
