import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-[60dvh] place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Cette page n&apos;existe pas</h1>
      <p className="text-ink-soft">L&apos;élément a été supprimé, ou vous n&apos;y avez pas accès.</p>
      <Link href="/" className={buttonClass()}>Retour au tableau de bord</Link>
    </main>
  );
}
