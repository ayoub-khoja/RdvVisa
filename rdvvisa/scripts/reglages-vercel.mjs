// Crée les clés secrètes de la version en ligne, sur ce PC seulement. Ne remplace jamais un fichier existant.
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

const file = "reglages-vercel.env";
if (existsSync(file)) {
  console.log(`${file} existe deja : il est garde tel quel.`);
} else {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const block = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join("");
  const secret = () => randomBytes(32).toString("hex");
  writeFileSync(file, `APP_SECRET=${secret()}\nCRON_SECRET=${secret()}\nSETUP_CODE=${[block(), block(), block(), block()].join("-")}\n`, { mode: 0o600 });
  console.log(`${file} est cree.`);
}
