import { describe, expect, it } from "vitest";
import { ar } from "@/i18n/messages/ar";
import { en } from "@/i18n/messages/en";
import { createI18n } from "@/i18n/translate";

const marks = (text: string) => (text.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort();

describe("langues", () => {
  it("garde les mêmes valeurs et les mêmes liens dans chaque traduction", () => {
    for (const messages of [en, ar]) {
      for (const [french, translated] of Object.entries(messages)) {
        expect(translated, french).not.toBe("");
        expect(marks(translated), french).toEqual(marks(french));
      }
    }
  });

  it("écrit montants et dates dans la langue choisie", () => {
    const [french, english, arabic] = [createI18n("fr", null), createI18n("en", en), createI18n("ar", ar)];
    expect(french.t("Il ne reste que {amount} à payer.", { amount: { money: 12_500 } })).toBe("Il ne reste que 12,5 DT à payer.");
    expect(english.t("Il ne reste que {amount} à payer.", { amount: { money: 12_500 } })).toBe("Only 12.5 DT is left to pay.");
    expect(arabic.formatMonth("2027-01")).toBe("جانفي 2027");
  });

  it("traduit les textes de RdvVisa venus de la base, jamais ceux d'une personne", () => {
    const english = createI18n("en", en);
    expect(english.stored("Abonnement août 2027")).toBe("August 2027 subscription");
    expect(english.stored("Voyage de Salma")).toBe("Voyage de Salma");
    expect(english.issue("Ville : champ obligatoire.")).toBe("City: this field is required.");
  });
});
