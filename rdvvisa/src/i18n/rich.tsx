import { Fragment, type ReactNode } from "react";

/** Place un élément autour d'une partie d'un texte traduit : « Écrivez-nous sur <a>WhatsApp</a>. » */
export function rich(text: string, tags: Record<string, (content: string) => ReactNode>) {
  return text.split(/(<\w+>.*?<\/\w+>)/).map((part, index) => {
    const [, tag = "", content = ""] = /^<(\w+)>(.*)<\/\1>$/.exec(part) ?? [];
    return <Fragment key={index}>{tags[tag]?.(content) ?? part}</Fragment>;
  });
}

/** Numéro de téléphone : ses groupes de chiffres gardent leur ordre dans une phrase en arabe (caractères Unicode d'isolement). */
export const ltr = (text: string) => `\u2066${text}\u2069`;
