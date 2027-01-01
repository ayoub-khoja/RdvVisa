/** Lien WhatsApp. Un numéro de 8 chiffres est tunisien : l'indicatif 216 est ajouté. */
export function whatsappLink(phone: string, message: string) {
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  return `https://wa.me/${digits.length === 8 ? `216${digits}` : digits}?text=${encodeURIComponent(message)}`;
}
