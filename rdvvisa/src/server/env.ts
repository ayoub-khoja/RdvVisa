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

/** Réception directe des emails. Facultative : sans ces deux clés, le reste du site fonctionne. */
const RECEPTION = { RESEND_API_KEY: 10, RESEND_WEBHOOK_SECRET: 10 } as const;

export const optionalEnv = (name: keyof typeof RECEPTION) => {
  const value = process.env[name]?.trim();
  return value && value.length >= RECEPTION[name] ? value : null;
};
export const missingReception = () => (Object.keys(RECEPTION) as (keyof typeof RECEPTION)[]).filter((name) => !optionalEnv(name));

export function requiredEnv(name: keyof typeof REQUIRED) {
  const value = process.env[name]?.trim();
  if (!value || value.length < REQUIRED[name]) throw new Error(`Variable d'environnement manquante ou trop courte : ${name}`);
  return value;
}
