import "server-only";
import { existsSync, mkdirSync, renameSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };
/** Connexion ou transaction : les deux offrent les mêmes requêtes. */
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export function dataDir() {
  const dir = path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR ?? "data");
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Le projet s'appelait Convoka : une base créée sous ce nom est reprise, journal compris. */
function adoptFormerDatabase(dir: string) {
  const [former, current] = [path.join(dir, "convoka.db"), path.join(dir, "rdvvisa.db")];
  if (existsSync(current) || !existsSync(former)) return;
  // Le fichier principal en dernier : une coupure en chemin laisse la reprise recommencer.
  for (const suffix of ["-wal", "-shm", ""]) if (existsSync(former + suffix)) renameSync(former + suffix, current + suffix);
}

function open(): Db {
  const dir = dataDir();
  adoptFormerDatabase(dir);
  const client = new Database(path.join(dir, "rdvvisa.db"));
  client.pragma("journal_mode = WAL");
  client.pragma("synchronous = NORMAL");
  client.pragma("foreign_keys = ON");
  client.pragma("busy_timeout = 5000");
  const db = drizzle(client, { schema });
  migrate(db, { migrationsFolder: path.resolve(/* turbopackIgnore: true */ "drizzle") });
  return db;
}

// Conservée sur globalThis : le rechargement à chaud de Next ne rouvre pas la base.
const store = globalThis as unknown as { rdvvisaDb?: Db };

export function getDb() {
  return (store.rdvvisaDb ??= open());
}
