import "server-only";
import { existsSync, mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Client } from "@libsql/client";
import { createClient } from "@libsql/client/web";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { drizzle } from "drizzle-orm/libsql/web";
import { isOnline, requiredEnv } from "@/server/env";
import * as schema from "./schema";
import { serialize } from "./serialize";

export type Db = LibSQLDatabase<typeof schema> & { $client: Client };
/** Connexion ou transaction : les deux offrent les mêmes requêtes. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

// Conservée sur globalThis : le rechargement à chaud de Next ne rouvre pas la base.
const store = globalThis as unknown as { rdvvisaDb?: Db };

/** Local seulement : en ligne, le disque du serveur est en lecture seule. */
export function dataDir() {
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR ?? "data");
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Le projet s'appelait Convoka : une base créée sous ce nom est reprise, journal compris. */
function adoptFormerDatabase(dir: string) {
  const [former, current] = [path.join(dir, "convoka.db"), path.join(dir, "rdvvisa.db")];
  if (existsSync(/* turbopackIgnore: true */ current) || !existsSync(/* turbopackIgnore: true */ former)) return;
  // Le fichier principal en dernier : une coupure en chemin laisse la reprise recommencer.
  for (const suffix of ["-wal", "-shm", ""]) if (existsSync(/* turbopackIgnore: true */ former + suffix)) renameSync(/* turbopackIgnore: true */ former + suffix, /* turbopackIgnore: true */ current + suffix);
}

/** Ouvre le fichier local et met ses tables à jour. En ligne, `scripts/migrate.mjs` le fait pendant le déploiement. */
export async function prepareDatabase() {
  if (isOnline() || store.rdvvisaDb) return;
  const dir = dataDir();
  adoptFormerDatabase(dir);
  // Chargés ici seulement : le module natif n'existe pas dans la version en ligne.
  const [{ createClient: openFile }, { migrate }] = await Promise.all([import("@libsql/client"), import("drizzle-orm/libsql/migrator")]);
  const client = serialize(openFile({ url: pathToFileURL(path.join(dir, "rdvvisa.db")).href }));
  await client.execute("PRAGMA journal_mode = WAL");
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: path.resolve(/* turbopackIgnore: true */ "drizzle") });
  store.rdvvisaDb = db;
}

export function getDb(): Db {
  if (store.rdvvisaDb) return store.rdvvisaDb;
  if (!isOnline()) throw new Error("La base locale n'est pas encore ouverte.");
  const client = createClient({ url: requiredEnv("TURSO_DATABASE_URL"), authToken: requiredEnv("TURSO_AUTH_TOKEN") });
  return (store.rdvvisaDb = drizzle({ client, schema }));
}
