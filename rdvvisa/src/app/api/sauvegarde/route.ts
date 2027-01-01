import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { today } from "@/lib/dates";
import { getViewer } from "@/server/auth/session";
import { dataDir, getDb } from "@/server/db";

/** Copie cohérente de la base, même pendant une écriture. Réservée à l'administrateur. */
export async function GET() {
  const viewer = await getViewer();
  if (viewer?.role !== "admin" || viewer.mustChangePassword) return new Response("Accès refusé", { status: 403 });
  const file = path.join(dataDir(), `sauvegarde-${process.pid}-${Date.now()}.db`);
  try {
    await getDb().$client.backup(file);
    return new Response(await readFile(file), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="rdvvisa-${today()}.db"`,
        "Cache-Control": "no-store",
      },
    });
  } finally {
    await rm(file, { force: true });
  }
}
