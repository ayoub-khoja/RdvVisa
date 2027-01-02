import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { addDays, today } from "@/lib/dates";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { appointments, clientAddresses, clientSteps, emails, mailboxes, slotPayments } from "@/server/db/schema";
import { deleteClient, getClient, importClients, listClients, setClientStep } from "@/server/modules/clients/service";
import { stepCounts } from "@/server/modules/dashboard/service";
import { createClientAddress } from "@/server/modules/mail/addresses";
import { ingestEmail } from "@/server/modules/mail/ingest";
import { makeAdmin, makeAgency, makeClient, makeEmail } from "./helpers";

let admin: Viewer;
let a: Awaited<ReturnType<typeof makeAgency>>;
let b: Awaited<ReturnType<typeof makeAgency>>;
const day = addDays(today(), 20);
const names = async (viewer: Viewer, filters: Parameters<typeof listClients>[1]) => (await listClients(viewer, filters)).rows.map((row) => row.fullName);

beforeAll(async () => {
  vi.stubEnv("RESEND_API_KEY", "re_test_0123456789");
  vi.stubEnv("RESEND_WEBHOOK_SECRET", "whsec_dGVzdA==");
  admin = await makeAdmin();
  a = await makeAgency("alpha");
  b = await makeAgency("beta");
});

describe("étapes d'un client", () => {
  it("commence par France-Visas, puis avance, pour sa seule agence", async () => {
    const id = await makeClient(a.viewer, "Mohamed Ben Salah");
    expect(await names(a.viewer, { step: "france_visas" })).toEqual(["Mohamed Ben Salah"]);
    await setClientStep(a.viewer, id, "tls");
    await expect(setClientStep(b.viewer, id, "ready")).rejects.toThrow();
    expect((await getClient(a.viewer, id))!.step).toBe("tls");
    expect(await names(a.viewer, { step: "france_visas" })).toEqual([]);
    expect(await names(a.viewer, { step: "tls" })).toEqual(["Mohamed Ben Salah"]);
    expect(await stepCounts(a.viewer)).toEqual({ tls: 1 });
    expect(await stepCounts(b.viewer)).toEqual({});
  });

  it("met un client importé avec sa référence directement en attente", async () => {
    await importClients(b.viewer, null, [["Salma Trabelsi", "TUNB0001"], ["Karim Nouveau"]]);
    expect(await stepCounts(b.viewer)).toEqual({ ready: 1, france_visas: 1 });
  });
});

describe("suppression d'un client", () => {
  it("efface tout ce qui est à lui, et rien d'autre", async () => {
    const db = getDb();
    const id = await makeClient(a.viewer, "Ines Gharbi", { mailboxId: a.mailboxId });
    const brother = await makeClient(a.viewer, "Omar Gharbi");
    const address = await createClientAddress(a.viewer, id);
    await setClientStep(a.viewer, id, "ready");
    expect(await ingestEmail(makeEmail(address, `Rendez-vous : ${day} à 09:00`))).toBe("registered");
    const mail = (await db.select().from(emails).all()).at(-1)!;
    await db.insert(appointments).values({ agencyId: a.id, clientId: brother, emailId: mail.id, date: day }).run();

    await expect(deleteClient(b.viewer, id)).rejects.toThrow();
    expect(await deleteClient(a.viewer, id)).toBe("Ines Gharbi");
    expect(await getClient(admin, id)).toBeNull();
    expect(await db.select().from(clientAddresses).all()).toEqual([]);
    expect(await db.select().from(clientSteps).where(eq(clientSteps.clientId, id)).all()).toEqual([]);
    expect(await db.select().from(slotPayments).all()).toEqual([]);
    expect(await db.select().from(emails).all()).toEqual([]);
    expect(await db.select().from(mailboxes).where(eq(mailboxes.address, address)).all()).toEqual([]);
    expect(await db.select().from(mailboxes).where(eq(mailboxes.id, a.mailboxId)).all()).toHaveLength(1);
    expect((await getClient(a.viewer, brother))!.history).toMatchObject([{ date: day, emailId: null }]);
    expect(await ingestEmail({ ...makeEmail(address, "promo"), messageId: randomUUID(), sender: "pub@exemple.test" })).toBe("skipped");
  });
});
