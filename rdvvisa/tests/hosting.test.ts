import { gzipSync } from "node:zlib";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { agencies, clients, mailSettings, sessions, users } from "@/server/db/schema";
import { guardAttempts } from "@/server/auth/throttle";
import { missingSettings } from "@/server/env";
import { createBackup, restoreBackup } from "@/server/modules/backup/service";
import { loadDemo } from "@/server/modules/demo/service";
import { syncMail } from "@/server/modules/mail/sync";
import { sameSecret } from "@/server/secrets";
import { makeAdmin, makeAgency, makeClient } from "./helpers";

const emptyDatabase = async () => {
  await getDb().delete(agencies).run();
  await getDb().delete(users).run();
};

describe("sauvegarde et reprise", () => {
  let backup: Buffer;

  beforeAll(async () => {
    await makeAdmin();
    const agency = await makeAgency("sfax");
    await makeClient(agency.viewer, "Élodie Ben Salah", { reference: "REF1" });
    await loadDemo();
    backup = await createBackup();
  });

  it("refuse une base déjà remplie", async () => {
    await expect(restoreBackup(backup)).rejects.toThrow("contient déjà des données");
  });

  it("retrouve exactement les mêmes données", async () => {
    await emptyDatabase();
    await restoreBackup(backup);
    expect(await createBackup()).toEqual(backup);
  });

  it("n'emporte pas les comptes d'exemple en ligne", async () => {
    await emptyDatabase();
    const left = async (table: string) => Number((await getDb().$client.execute(`SELECT count(*) AS n FROM ${table}`)).rows[0]!.n);
    vi.stubEnv("VERCEL", "1");
    // Certaines bases Turso n'appliquent pas les suppressions en cascade.
    await getDb().$client.execute("PRAGMA foreign_keys = OFF");
    try {
      await restoreBackup(backup);
    } finally {
      vi.unstubAllEnvs();
      await getDb().$client.execute("PRAGMA foreign_keys = ON");
    }
    for (const table of ["tickets", "ticket_messages", "payments", "appointments", "emails"]) expect(await left(table), table).toBe(0);
    expect(await left("charges")).toBe(1); // Celle de la vraie agence.
    expect((await getDb().select().from(agencies).all()).map((agency) => agency.name)).toEqual(["Mes clients directs", "sfax"]);
    expect((await getDb().select().from(clients).all()).map((client) => client.fullName)).toEqual(["Élodie Ben Salah"]);
    expect((await getDb().select().from(users).all()).map((user) => user.email)).not.toContain("tunis@exemple.test");
  });

  it("refuse un fichier étranger sans rien écrire", async () => {
    await emptyDatabase();
    await expect(restoreBackup(Buffer.from("bonjour"))).rejects.toThrow("n'est pas une sauvegarde");
    const noAdmin = gzipSync(JSON.stringify({ app: "rdvvisa", format: 1, tables: { agencies: [] } }));
    await expect(restoreBackup(noAdmin)).rejects.toThrow("compte administrateur");
    expect(await getDb().select().from(users).all()).toHaveLength(0);
    expect(await getDb().select().from(sessions).all()).toHaveLength(0);
  });
});

describe("protection", () => {
  it("bloque après trop d'essais, même avec le bon code", async () => {
    const attempt = (given: string) => guardAttempts([{ key: "test", max: 3 }], async () => sameSecret(given, "bon-code"), "Le code d'installation est incorrect.");
    for (let index = 0; index < 3; index++) await expect(attempt("faux")).rejects.toThrow("Le code d'installation est incorrect.");
    await expect(attempt("bon-code")).rejects.toThrow("Trop d'essais");
  });

  it("signale les réglages absents ou trop courts en ligne", () => {
    expect(missingSettings()).toEqual([]);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("SETUP_CODE", "court");
    expect(missingSettings()).toEqual(["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN", "APP_SECRET", "SETUP_CODE", "CRON_SECRET"]);
    vi.unstubAllEnvs();
  });

  it("ne lance pas deux lectures de la boîte en même temps", async () => {
    await getDb().insert(mailSettings).values({
      id: 1, host: "127.0.0.1", port: 1, secure: false, username: "x@exemple.test", passwordEncrypted: "x", lockedUntil: new Date(Date.now() + 60_000),
    }).run();
    expect(await syncMail()).toBeNull();
  });
});
