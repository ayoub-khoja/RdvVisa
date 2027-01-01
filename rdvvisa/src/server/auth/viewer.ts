import { eq, type SQL } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";

/** La personne connectée. Une agence n'existe jamais sans `agencyId`. */
export type Viewer = { userId: number; name: string; email: string; mustChangePassword: boolean } & (
  | { role: "admin"; agencyId: null }
  | { role: "agency"; agencyId: number; agencyName: string; agencyLogo: number | null }
);

/**
 * Cloisonnement entre agences. Toute requête sur des données d'agence passe par ce filtre :
 * l'administrateur voit tout, une agence ne voit que ses propres lignes.
 */
export function scopeTo(viewer: Viewer, column: AnySQLiteColumn): SQL | undefined {
  return viewer.role === "admin" ? undefined : eq(column, viewer.agencyId);
}
