import type { Client, Transaction } from "@libsql/client";

/**
 * Un fichier SQLite n'accepte qu'une écriture à la fois et refuse aussitôt les autres.
 * Ce client met donc les requêtes en file : une transaction garde la main jusqu'à sa fin.
 * Dans une transaction, n'utiliser que `tx` : un appel à `getDb()` y attendrait sans fin.
 */
export function serialize(client: Client): Client {
  let tail: Promise<void> = Promise.resolve();

  async function acquire() {
    let release!: () => void;
    const turn = tail;
    tail = new Promise((resolve) => { release = resolve; });
    await turn;
    return release;
  }

  const queued = <A extends unknown[], R>(run: (...args: A) => Promise<R>) => async (...args: A) => {
    const release = await acquire();
    try {
      return await run(...args);
    } finally {
      release();
    }
  };

  async function transaction(...args: Parameters<Client["transaction"]>): Promise<Transaction> {
    const release = await acquire();
    try {
      const tx = await client.transaction(...args);
      const ending = (run: () => Promise<void>) => () => run.call(tx).finally(release);
      return new Proxy(tx, {
        get(target, key) {
          if (key === "commit") return ending(target.commit);
          if (key === "rollback") return ending(target.rollback);
          if (key === "close") return () => { target.close(); release(); };
          const value: unknown = Reflect.get(target, key, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    } catch (error) {
      release();
      throw error;
    }
  }

  const overrides: Partial<Client> = {
    execute: queued(client.execute.bind(client) as (...args: unknown[]) => ReturnType<Client["execute"]>) as Client["execute"],
    batch: queued(client.batch.bind(client)),
    migrate: queued(client.migrate.bind(client)),
    executeMultiple: queued(client.executeMultiple.bind(client)),
    transaction: transaction as Client["transaction"],
  };
  return new Proxy(client, {
    get(target, key) {
      if (key in overrides) return overrides[key as keyof Client];
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
