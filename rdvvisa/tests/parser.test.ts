import { describe, expect, it } from "vitest";
import { parseEmail } from "@/server/modules/mail/parser";

const read = (body: string, subject = "TLScontact") => parseEmail(subject, body, "2027-01-02");

describe("lecture d'un email de rendez-vous", () => {
  it.each([
    ["Votre rendez-vous est fixé au lundi 1er février 2027 à 9h30.", "2027-02-01", "09:30"],
    ["Date du rendez-vous : 15/02/2027\nHeure : 14:00", "2027-02-15", "14:00"],
    ["Your appointment is on February 3rd, 2027 at 2:15 pm", "2027-02-03", "14:15"],
    ["Appointment: 2027-03-09 08:45", "2027-03-09", "08:45"],
    ["Rendez-vous le 12 août 2027 à 10h", "2027-08-12", "10:00"],
  ])("reconnaît « %s »", (body, date, time) => {
    expect(read(body)).toMatchObject({ date, time, issue: null });
  });

  // Forme d'un vrai email TLScontact de pré-réservation (identité inventée).
  it("lit la date d'un rendez-vous pré-réservé à payer", () => {
    const body = `FRA1TU20271234567\n\nNuméro de passeport : X000000\n\nCher demandeur,\n\nApplicant ID Surname Given Name Passport Number Application Type Appointment Date\nFRA1TU20271234567 EXEMPLE ALI X000000 Tourism / Private visit 2027-01-12 12:30\n\nVous souhaitez réserver votre rendez vous à notre centre TLScontact Tunis pour le : 2027-01-12 12:30\n\nLe rendez-vous préréservé ne sera validé qu’après le paiement des frais de service. Le prépaiement doit être effectué dans les 2 heures suivant la validation de la date de rendez-vous choisie. Au-delà de ce délai, votre rendez-vous sera automatiquement annulé.`;
    expect(read(body, "TLScontact - Paiement requis pour confirmer votre rendez-vous pré-réservé")).toMatchObject({ date: "2027-01-12", time: "12:30", issue: null });
  });

  it("ignore naissance, expiration du passeport et date limite", () => {
    const body = "Né le 04/05/1990. Passeport valable jusqu'au 10/01/2031.\nConfirmez avant le 05/01/2027.\nRendez-vous : 20/01/2027 à 11:00";
    expect(read(body)).toMatchObject({ date: "2027-01-20", time: "11:00", issue: null });
  });

  it("ignore les en-têtes d'un transfert mais garde « Date : » dans le message", () => {
    const body = "De : TLScontact\nEnvoyé : 05/01/2027 08:00\nÀ : moi\nObjet : Rendez-vous\n\nVotre rendez-vous\nDate : 21/01/2027\nHeure : 09:00";
    expect(read(body)).toMatchObject({ date: "2027-01-21", time: "09:00" });
  });

  it("ne devine pas entre deux dates, ni sans date", () => {
    expect(read("Rendez-vous le 10/02/2027 ou rendez-vous le 11/02/2027")).toMatchObject({ date: null, issue: "ambiguous_date" });
    expect(read("Vous êtes inscrit sur la liste d'attente.")).toMatchObject({ date: null, issue: "no_date" });
  });

  it("refuse une date impossible ou passée", () => {
    expect(read("Rendez-vous le 31/02/2027").issue).toBe("no_date");
    expect(read("Rendez-vous le 01/01/2027").issue).toBe("no_date");
  });

  it("distingue une annulation du simple mode d'emploi pour annuler", () => {
    expect(read("Votre rendez-vous du 10/02/2027 a été annulé.").issue).toBe("cancellation");
    expect(read("Rendez-vous le 10/02/2027. Pour annuler votre rendez-vous, connectez-vous.").issue).toBeNull();
  });

  it("lit la référence et le centre", () => {
    expect(read("Référence du dossier : TUN-2027/88\nCentre de dépôt : Tunis Lac\nRDV 10/02/2027")).toMatchObject({ reference: "TUN-2027/88", center: "Tunis Lac" });
  });
});

it("lit la date dans le tableau d'une vraie confirmation TLScontact", () => {
  const body = `Dear applicant,

Your appointment at the TLScontact visa centre is confirmed for:

Applicant ID Surname Given Name Passport Number Application Type Appointment Date
1234567 TEST SAMI X123456 Short stay Tourism (less than 90 days) 2027-03-16 13:00

Complete the online application form and save it successfully within 15 days of account creation.
All duplicate appointments booked by the same individual will be cancelled without exception.
You do not attend your scheduled appointment or arrive more than 15 minutes late`;
  expect(parseEmail("TLScontact - Your appointment has been confirmed", body, "2027-03-01")).toMatchObject({ date: "2027-03-16", time: "13:00", issue: null });
});

it("ne prend pas l'expiration d'un lien pour un rendez-vous", () => {
  expect(parseEmail("TLScontact", "Ce lien expire le 03/01/2027.", "2027-01-02")).toMatchObject({ date: null, issue: "no_date" });
});
