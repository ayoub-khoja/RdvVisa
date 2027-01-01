import "server-only";

const REQUIRED = {
  TURSO_DATABASE_URL: 1,
  TURSO_AUTH_TOKEN: 1,
  APP_SECRET: 32,
  SETUP_CODE: 10,
  CRON_SECRET: 16,
} as const;

/** En ligne : base Turso et réglages dans l'environnement. En local : un fichier dans `data`. */
export const isOnline = () => Boolean(process.env.VERCEL ?? process.env.TURSO_DATABASE_URL);

/** Variables absentes ou trop courtes. Toujours vide en local, qui n'a besoin de rien. */
export function missingSettings() {
  if (!isOnline()) return [];
  return Object.entries(REQUIRED).filter(([name, length]) => (process.env[name]?.trim().length ?? 0) < length).map(([name]) => name);
}

export function requiredEnv(name: keyof typeof REQUIRED) {
  const value = process.env[name]?.trim();
  if (!value || value.length < REQUIRED[name]) throw new Error(`Variable d'environnement manquante ou trop courte : ${name}`);
  return value;
}
