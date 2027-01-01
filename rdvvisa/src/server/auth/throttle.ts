const WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 8;
const failures = new Map<string, { count: number; until: number }>();

/** Limite les essais de mot de passe par compte. En mémoire : suffisant pour un seul serveur. */
export function isThrottled(key: string) {
  const entry = failures.get(key);
  if (entry && entry.until < Date.now()) failures.delete(key);
  return (failures.get(key)?.count ?? 0) >= MAX_FAILURES;
}

export function recordFailure(key: string) {
  if (failures.size > 5000) failures.clear();
  failures.set(key, { count: (failures.get(key)?.count ?? 0) + 1, until: Date.now() + WINDOW_MS });
}

export const clearFailures = (key: string) => failures.delete(key);
