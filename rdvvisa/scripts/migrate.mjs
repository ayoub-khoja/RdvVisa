// Met à jour les tables de la base en ligne. Lancé par Vercel avant chaque construction.
import { createClient } from "@libsql/client/web";
import { drizzle } from "drizzle-orm/libsql/web";
import { migrate } from "drizzle-orm/libsql/migrator";

const url = process.env.TURSO_DATABASE_URL;
if (!url) {
  // Le site affichera la page « Il reste un réglage à faire ».
  console.warn("TURSO_DATABASE_URL absente : tables non créées. Connectez la base Turso, puis redéployez.");
  process.exit(0);
}
await migrate(drizzle({ client: createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN }) }), { migrationsFolder: "drizzle" });
console.log("Base en ligne à jour.");
