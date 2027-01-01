import { today } from "@/lib/dates";
import { getViewer } from "@/server/auth/session";
import { createBackup } from "@/server/modules/backup/service";

/** Réservée à l'administrateur : le fichier contient toutes les agences. */
export async function GET() {
  const viewer = await getViewer();
  if (viewer?.role !== "admin" || viewer.mustChangePassword) return new Response("Accès refusé", { status: 403 });
  // En flux : Vercel limite la taille des réponses envoyées d'un bloc.
  return new Response(new Blob([new Uint8Array(await createBackup())]).stream(), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="sauvegarde-${today()}.rdvvisa"`,
      "Cache-Control": "no-store",
    },
  });
}
