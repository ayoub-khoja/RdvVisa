import "server-only";
import { dispatchAlerts } from "@/server/modules/push/alerts";
import { catchUp } from "@/server/modules/mail/reception";
import { INTERVAL_MS, readDueMailboxes } from "@/server/modules/mail/direct";

/** Travail qui avance sans personne : lire les emails, puis prévenir. Une panne de l'un n'arrête pas l'autre. */
export async function runBackgroundTasks({ catchUpReception = false } = {}) {
  await Promise.all([
    readDueMailboxes().catch((error: unknown) => console.error("[mail]", error)),
    catchUpReception && catchUp().catch((error: unknown) => console.error("[réception]", error)),
  ]);
  await dispatchAlerts().catch((error: unknown) => console.error("[notifications]", error));
}

const state = globalThis as unknown as { rdvvisaTimer?: NodeJS.Timeout };

/** En local : travaille tant que le serveur tourne. */
export async function startScheduler() {
  if (state.rdvvisaTimer) return;
  state.rdvvisaTimer = setInterval(runBackgroundTasks, INTERVAL_MS / 2);
  state.rdvvisaTimer.unref();
  await runBackgroundTasks();
}
