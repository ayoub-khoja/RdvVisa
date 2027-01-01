"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-[60dvh] place-content-center justify-items-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">La page n&apos;a pas pu s&apos;afficher</h1>
      <p className="text-ink-soft">Vos données sont intactes. Le détail est dans la fenêtre du serveur.</p>
      <Button onClick={reset}>Réessayer</Button>
    </main>
  );
}
