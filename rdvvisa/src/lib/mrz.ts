/** Lecture des deux lignes de codes en bas d'un passeport (norme OACI 9303, 2 lignes de 44 caractères). */

export type PassportCode = {
  surname: string;
  givenNames: string;
  /** Le nom remplit toute la ligne : la fin peut manquer. */
  nameCut: boolean;
  number: string;
  nationality: string;
  sex: "M" | "F" | "";
  birthDate: string;
  expiryDate: string;
  nationalId: string;
};

const LENGTH = 44;
const TO_DIGIT: Record<string, string> = { O: "0", Q: "0", D: "0", U: "0", I: "1", L: "1", J: "1", Z: "2", A: "4", S: "5", G: "6", T: "7", B: "8" };
const TO_LETTER: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "4": "A", "5": "S", "6": "G", "7": "T", "8": "B" };

const digits = (text: string) => text.replace(/[A-Z]/g, (char) => TO_DIGIT[char] ?? char);
const letters = (text: string) => text.replace(/\d/g, (char) => TO_LETTER[char] ?? char);
const words = (text: string) => text.replace(/<+/g, " ").trim();

export function checkDigit(text: string) {
  const value = (char: string) => (char === "<" ? 0 : /\d/.test(char) ? Number(char) : char.charCodeAt(0) - 55);
  return String([...text].reduce((sum, char, index) => sum + value(char) * [7, 3, 1][index % 3]!, 0) % 10);
}

/** Un chiffre et une lettre se ressemblent : essaie l'autre lecture jusqu'à ce que le chiffre de contrôle soit juste. */
function readNumber(text: string, control: string) {
  let options = [""];
  for (const char of text) {
    const other = TO_DIGIT[char] ?? TO_LETTER[char];
    options = options.flatMap((start) => (other && options.length < 64 ? [start + char, start + other] : [start + char]));
  }
  const right = options.filter((option) => checkDigit(option) === control);
  // La lecture directe d'abord ; une correction n'est gardée que si elle est la seule possible.
  return right[0] === text ? text : right.length === 1 ? right[0]! : null;
}

function readDate(text: string, control: string, future: boolean, now: Date) {
  const value = digits(text);
  if (!/^\d{6}$/.test(value) || checkDigit(value) !== digits(control)) return null;
  const short = Number(value.slice(0, 2));
  // Une naissance est passée ; une date d'expiration est au plus dans quelques dizaines d'années.
  const year = short + (future ? 2000 : short > now.getFullYear() % 100 ? 1900 : 2000);
  const iso = `${year}-${value.slice(2, 4)}-${value.slice(4, 6)}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

function readPair(first: string, second: string, now: Date): PassportCode | null {
  const controls = digits(second[9]! + second[19]! + second[27]! + second[43]!);
  const number = readNumber(second.slice(0, 9), controls[0]!);
  const birthDate = readDate(second.slice(13, 19), controls[1]!, false, now);
  const expiryDate = readDate(second.slice(21, 27), controls[2]!, true, now);
  if (!number || !birthDate || !expiryDate) return null;
  const birth = digits(second.slice(13, 19)) + controls[1]!;
  const expiry = digits(second.slice(21, 27)) + controls[2]!;
  const personal = second.slice(28, 43);
  const ending = [personal, digits(personal)].find((text) => checkDigit(number + controls[0]! + birth + expiry + text) === controls[3]!);
  const names = letters(first.slice(5));
  const [surname = "", ...given] = names.split("<<");
  if (!words(surname)) return null;
  return {
    surname: words(surname), givenNames: words(given.join("<")), nameCut: !names.endsWith("<"),
    number: words(number), nationality: words(letters(second.slice(10, 13))), sex: second[20] === "M" || second[20] === "F" ? second[20] : "",
    // Un numéro national dont le contrôle est faux n'est pas proposé : mieux vaut une case vide.
    birthDate, expiryDate, nationalId: ending ? words(ending.slice(0, 14)) : "",
  };
}

/** Le « < » final est parfois lu en moins ou en trop : la ligne est ramenée à 44 caractères. */
function fit(line: string) {
  if (line.length === LENGTH) return [line];
  if (line.length > LENGTH) return [line.slice(0, LENGTH), line.slice(-LENGTH)];
  return line.length >= LENGTH - 8 ? [line.padEnd(LENGTH, "<")] : [];
}

/** La deuxième ligne finit par un chiffre : les « < » qui manquent sont remis au milieu de la plus longue suite. */
function fitSecond(line: string) {
  if (line.length >= LENGTH || line.length < LENGTH - 6) return fit(line);
  const gap = [...line.slice(28).matchAll(/<+/g)].sort((a, b) => b[0].length - a[0].length)[0];
  if (!gap) return [];
  const at = 28 + gap.index;
  return [line.slice(0, at) + "<".repeat(LENGTH - line.length) + line.slice(at)];
}

/** Cherche un passeport dans un texte lu sur une image. Rien n'est rendu tant que les chiffres de contrôle sont faux. */
export function readPassportCode(text: string, now = new Date()): PassportCode | null {
  const lines = text.toUpperCase().split(/\r?\n/).map((line) => line.replace(/[«‹({\[]/g, "<").replace(/[^A-Z0-9<]/g, "")).filter((line) => line.length >= LENGTH - 8);
  for (let index = 0; index < lines.length - 1; index++) {
    const start = lines[index]!.search(/P[A-Z<][A-Z0-9]{3}/);
    if (start < 0 || start > 4) continue;
    for (const first of fit(lines[index]!.slice(start))) for (const second of fitSecond(lines[index + 1]!)) {
      const found = readPair(first, second, now);
      if (found) return found;
    }
  }
  return null;
}
