import { beforeAll, describe, expect, it } from "vitest";
import { checkDigit, readPassportCode } from "@/lib/mrz";
import { compareNames } from "@/lib/names";
import type { Viewer } from "@/server/auth/viewer";
import { getDb } from "@/server/db";
import { clientPassports } from "@/server/db/schema";
import { addPassport, listPassports, readPassportPhoto, updatePassport } from "@/server/modules/clients/passports";
import { deleteClient, getClient, renameClient } from "@/server/modules/clients/service";
import { makeAdmin, makeAgency, makeClient } from "./helpers";

const now = new Date("2027-01-02T12:00:00Z");
// Exemple publié par l'OACI (document 9303).
const OACI = ["P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<", "L898902C36UTO7408122F1204159ZE184226B<<<<<10"];

describe("codes du passeport", () => {
  it("lit l'exemple officiel", () => {
    expect(readPassportCode(OACI.join("\n"), now)).toEqual({
      surname: "ERIKSSON", givenNames: "ANNA MARIA", nameCut: false, number: "L898902C3", nationality: "UTO", sex: "F",
      birthDate: "1974-08-12", expiryDate: "2012-04-15", nationalId: "ZE184226B",
    });
  });

  it("corrige un chiffre lu comme une lettre", () => {
    const read = readPassportCode(`bruit\n${OACI[0]}\n${OACI[1]!.replace("7408122", "74O8I22")}`, now);
    expect(read?.birthDate).toBe("1974-08-12");
  });

  it("remet les « < » oubliés", () => {
    expect(readPassportCode(`${OACI[0]!.slice(0, 41)}\n${OACI[1]!.replace("<<<<<", "<<<")}`, now)?.nationalId).toBe("ZE184226B");
  });

  it("ne rend rien quand un chiffre de contrôle est faux", () => {
    expect(readPassportCode(`${OACI[0]}\n${OACI[1]!.replace("740812", "740813")}`, now)).toBeNull();
    expect(readPassportCode(`${OACI[0]}\n${OACI[1]!.replace("L898902C3", "L898903C3")}`, now)).toBeNull();
    expect(readPassportCode("", now)).toBeNull();
  });

  it("calcule le chiffre de contrôle", () => expect(checkDigit("L898902C<")).toBe("3"));
});

describe("comparaison des noms", () => {
  it("dit quel mot manque", () => {
    expect(compareNames("Ayoub Khouja", "AYOUB RAMEZ KHOUJA")).toEqual({ same: false, stranger: false, missing: ["RAMEZ"], extra: [] });
    expect(compareNames("khouja  Ayoub Ramez", "AYOUB RAMEZ KHOUJA").same).toBe(true);
    expect(compareNames("Ayoub Ramez Khoudja", "AYOUB RAMEZ KHOUJA")).toEqual({ same: false, stranger: false, missing: ["KHOUJA"], extra: ["KHOUDJA"] });
    expect(compareNames("Fatma Trabelsi", "AYOUB RAMEZ KHOUJA").stranger).toBe(true);
  });
});

describe("passeports d'un client", () => {
  let admin: Viewer;
  let a: Awaited<ReturnType<typeof makeAgency>>;
  let b: Awaited<ReturnType<typeof makeAgency>>;
  const details = { surname: "KHOUJA", givenNames: "AYOUB RAMEZ", number: "Z123456", nationality: "TUN", sex: "M" as const, birthDate: "2003-01-15", expiryDate: "2031-01-14", nationalId: "", birthPlace: "", issueDate: "" };
  const photo = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);

  beforeAll(async () => {
    admin = await makeAdmin();
    a = await makeAgency("alpha");
    b = await makeAgency("beta");
  });

  it("restent privés, chiffrés, et l'ancien est gardé", async () => {
    const id = await makeClient(a.viewer, "Ayoub Khouja");
    await addPassport(a.viewer, id, { details, photo });
    await addPassport(a.viewer, id, { details: { ...details, number: "Z999999" }, photo: null });
    const [latest, old] = await listPassports(a.viewer, id);
    expect([latest!.details!.number, latest!.hasPhoto, old!.details!.number, old!.hasPhoto]).toEqual(["Z999999", false, "Z123456", true]);
    expect(await readPassportPhoto(a.viewer, old!.id)).toEqual(photo);
    expect(await readPassportPhoto(admin, old!.id)).toEqual(photo);
    await expect(readPassportPhoto(b.viewer, old!.id)).rejects.toThrow();
    await expect(listPassports(b.viewer, id)).rejects.toThrow();
    await expect(addPassport(b.viewer, id, { details, photo })).rejects.toThrow();
    await expect(updatePassport(b.viewer, old!.id, details)).rejects.toThrow();
    expect(JSON.stringify(await getDb().select().from(clientPassports).all())).not.toContain("KHOUJA");

    await renameClient(a.viewer, id, "AYOUB RAMEZ KHOUJA");
    expect((await getClient(a.viewer, id))!.client.searchText).toContain("ramez");
    await deleteClient(a.viewer, id);
    expect(await getDb().select().from(clientPassports).all()).toEqual([]);
  });
});
