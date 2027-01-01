import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-[60dvh] place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Cette page n&apos;existe pas</h1>
      <p className="text-ink-soft">L&apos;élément a été supprimé, ou vous n&apos;y avez pas accès.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/tableau-de-bord" className={buttonClass()}>Tableau de bord</Link>
        <Link href="/" className={buttonClass({ variant: "secondary" })}>Page d&apos;accueil</Link>
      </div>
    </main>
  );
}
