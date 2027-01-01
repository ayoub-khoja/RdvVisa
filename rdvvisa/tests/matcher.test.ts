import { describe, expect, it } from "vitest";
import { matchClients, type Candidate } from "@/server/modules/mail/matcher";

const client = (id: number, fullName: string, reference = "", mailboxId: number | null = 1): Candidate => ({ id, agencyId: 1, fullName, reference, mailboxId });
const ids = (match: ReturnType<typeof matchClients>) => match.clients.map((c) => c.id);

describe("reconnaissance du client", () => {
  it("utilise la référence exacte, pas un morceau", () => {
    const match = matchClients("Référence : TUN-12345", "TUN-12345", 1, [client(1, "A B", "TUN1234"), client(2, "C D", "tun 12345")]);
    expect(match.reason).toBeNull();
    expect(ids(match)).toEqual([2]);
  });

  it("enregistre toute une famille qui partage la référence", () => {
    const match = matchClients("Dossier FAM001", null, 1, [client(1, "A B", "FAM001"), client(2, "C B", "FAM001")]);
    expect(match.reason).toBeNull();
    expect(ids(match)).toEqual([1, 2]);
  });

  it("reconnaît le nom sans accents et dans les deux ordres", () => {
    const match = matchClients("Bonjour BEN SALAH Héla,", null, 1, [client(1, "Hela Ben Salah"), client(2, "Hela Ben")]);
    expect(ids(match)).toEqual([1]);
    expect(match.reason).toBeNull();
  });

  it("n'utilise pas le nom si l'email cite une autre référence", () => {
    expect(matchClients("Ali Test, référence : TUN999", "TUN999", 1, [client(1, "Ali Test", "TUN111")]).reason).toBe("unknown_client");
  });

  it("propose les clients de la boîte sans rien décider", () => {
    const match = matchClients("Votre rendez-vous", null, 1, [client(1, "Ali Test"), client(2, "Sami Autre", "", 2)]);
    expect(match.reason).toBe("unknown_client");
    expect(ids(match)).toEqual([1]);
  });
});
