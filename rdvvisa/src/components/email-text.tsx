const LINK = /(https:\/\/[^\s<>"\]]+)/g;

/** Texte d'un email avec ses liens cliquables. L'adresse reste affichée en entier : on voit où mène le lien. */
export function EmailText({ text }: { text: string }) {
  return text.split(LINK).map((part, index) => index % 2
    ? <a key={index} dir="ltr" href={part} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-brand-700 underline">{part}</a>
    : part);
}
