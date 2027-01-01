/** Exécuté une fois au démarrage du serveur. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startMailScheduler } = await import("@/server/modules/mail/sync");
    startMailScheduler();
  }
}
