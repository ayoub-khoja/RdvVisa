import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Chaque fichier de test a sa propre base temporaire : la vraie n'est jamais touchée.
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "rdvvisa-test-"));

await (await import("@/server/db")).prepareDatabase();
