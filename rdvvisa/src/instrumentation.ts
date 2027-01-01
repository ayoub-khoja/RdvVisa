/** Exécuté une fois au démarrage du serveur, avant la première page. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { isOnline } = await import("@/server/env");
  if (isOnline()) return;
  const { prepareDatabase } = await import("@/server/db");
  await prepareDatabase();
  const { startMailScheduler } = await import("@/server/modules/mail/sync");
  startMailScheduler();
}
