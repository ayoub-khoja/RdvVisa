import "server-only";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { getDb } from "@/server/db";
import {
  agencies, agencyLogos, agencyRequests, appointments, charges, clientAddresses, clientSteps, clients, emails, mailboxes, payments, planPrices, preferences, slotPayments, subscriptions, ticketMessages, tickets, users,
} from "@/server/db/schema";
import { isOnline } from "@/server/env";
import { DEMO_REMOVAL } from "@/server/modules/demo/service";
import { UserError } from "@/server/errors";

const compress = promisify(gzip);
const decompress = promisify(gunzip);
const FORMAT = 1;
const MAX_UNPACKED = 200 * 1024 * 1024;

/**
 * Ordre d'écriture : une table vient après celles dont elle dépend.
 * Exclus : sessions, essais ratés, suivi de la réception, notifications (liées à l'adresse du site) et connexions aux boîtes,
 * dont les mots de passe sont chiffrés avec la clé de l'ancien serveur. Exclus aussi : les passeports, chiffrés de la même façon,
 * dont les photos rendraient le fichier trop lourd et trop sensible.
 */
const TABLES: SQLiteTable[] = [agencies, users, mailboxes, clients, emails, appointments, charges, payments, tickets, ticketMessages, agencyRequests, agencyLogos, slotPayments, preferences, clientAddresses, planPrices, subscriptions, clientSteps];

const describe = (table: SQLiteTable) => {
  const config = getTableConfig(table);
  return { name: config.name, columns: config.columns.map((column) => column.name) };
};

const cell = z.union([z.string(), z.number(), z.null()]);
const backupSchema = z.object({ app: z.literal("rdvvisa"), format: z.literal(FORMAT), tables: z.record(z.string(), z.array(z.array(cell))) });

/** Toute la base en un fichier, lisible par la version locale comme par la version en ligne. */
export async function createBackup() {
  const described = TABLES.map(describe);
  // Une seule lecture groupée : le fichier correspond à un instant précis.
  const results = await getDb().$client.batch(described.map(({ name, columns }) => `SELECT ${columns.join(", ")} FROM ${name}`), "read");
  const tables = Object.fromEntries(described.map(({ name, columns }, index) =>
    [name, results[index]!.rows.map((row) => columns.map((column) => row[column]))]));
  return compress(JSON.stringify({ app: "rdvvisa", format: FORMAT, tables }));
}

async function parseBackup(file: Buffer) {
  try {
    return backupSchema.parse(JSON.parse((await decompress(file, { maxOutputLength: MAX_UNPACKED })).toString("utf8")));
  } catch {
    throw new UserError("Ce fichier n'est pas une sauvegarde RdvVisa. Il doit finir par .rdvvisa.");
  }
}

/** Remplit une base vide. Tout passe ou rien ne passe. */
export async function restoreBackup(file: Buffer) {
  const { tables } = await parseBackup(file);
  const db = getDb();
  if (await db.select({ id: users.id }).from(users).limit(1).get()) throw new UserError("RdvVisa contient déjà des données : la reprise est impossible.");

  const roleIndex = describe(users).columns.indexOf("role");
  if (!tables.users?.some((row) => row[roleIndex] === "admin")) throw new UserError("Cette sauvegarde ne contient pas de compte administrateur.");

  const statements = TABLES.map(describe).flatMap(({ name, columns }) => (tables[name] ?? []).map((row) => {
    if (row.length !== columns.length) throw new UserError("Cette sauvegarde vient d'une autre version de RdvVisa.");
    return { sql: `INSERT INTO ${name} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, args: row };
  }));
  // Le mot de passe des comptes d'exemple est public : ils ne passent pas en ligne.
  const withoutDemo = isOnline() ? DEMO_REMOVAL : [];
  await db.$client.batch([...statements, ...withoutDemo], "write");
}
