import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import { readPassportCode, type PassportCode } from "./mrz";

/**
 * Lit un passeport sur une photo, dans le navigateur : l'image n'est envoyée à aucun service.
 * Le moteur de lecture et son modèle sont dans public/lecture. Ils ne sont chargés qu'à la première photo.
 */

const MAX_SIDE = 2400;
const SEARCH_WIDTH = 720;
const LINE_WIDTH = 1500;

let engine: Promise<Worker> | null = null;

function startEngine() {
  engine ??= createWorker("mrz", OEM.LSTM_ONLY, { workerPath: "/lecture/worker.min.js", corePath: "/lecture", langPath: "/lecture", workerBlobURL: false })
    .then(async (worker) => {
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<" });
      return worker;
    })
    .catch((error: unknown) => { engine = null; throw error; });
  return engine;
}

function canvas(width: number, height: number) {
  const element = document.createElement("canvas");
  element.width = Math.round(width);
  element.height = Math.round(height);
  const context = element.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  return { element, context };
}

/** L'image à l'endroit, réduite à `side` pixels au plus. */
export async function openImage(file: Blob, side = MAX_SIDE) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const { element, context } = canvas(bitmap.width * scale, bitmap.height * scale);
  context.drawImage(bitmap, 0, 0, element.width, element.height);
  bitmap.close();
  return element;
}

export function turn(image: HTMLCanvasElement, quarter: number) {
  const sideways = quarter % 2 === 1;
  const { element, context } = canvas(sideways ? image.height : image.width, sideways ? image.width : image.height);
  context.translate(element.width / 2, element.height / 2);
  context.rotate((quarter * Math.PI) / 2);
  context.drawImage(image, -image.width / 2, -image.height / 2);
  return element;
}

type Band = { x: number; y: number; width: number; height: number; slope: number; score: number };

/**
 * Cherche les lignes de codes : de longues lignes de caractères serrés, presque aussi larges que le passeport.
 * L'image est lue par petites cases ; une case compte quand elle contient beaucoup de bords verticaux.
 */
function findBands(image: HTMLCanvasElement): Band[] {
  const scale = SEARCH_WIDTH / image.width;
  const { element, context } = canvas(SEARCH_WIDTH, image.height * scale);
  context.drawImage(image, 0, 0, element.width, element.height);
  const { width, height } = element;
  const { data } = context.getImageData(0, 0, width, height);
  const cell = 12;
  const columns = Math.floor(width / cell);
  const edges = new Float32Array(columns * height);
  for (let y = 0; y < height; y++) for (let x = 1; x < columns * cell - 1; x++) {
    const at = (y * width + x) * 4;
    edges[y * columns + Math.floor(x / cell)]! += Math.abs(data[at + 5]! - data[at - 3]!) / cell;
  }
  const level = [...edges].sort((a, b) => a - b)[Math.floor(edges.length * 0.8)]! * 1.1 + 4;
  const found: Band[] = [];
  for (let degrees = -10; degrees <= 10; degrees++) {
    const slope = Math.tan((degrees * Math.PI) / 180);
    for (let y = 0; y < height; y += 2) {
      // La plus longue suite de cases remplies sur cette ligne penchée, avec un trou toléré.
      let run = 0, holes = 0, best = 0, end = 0, sum = 0, bestSum = 0;
      for (let column = 0; column < columns; column++) {
        const row = Math.round(y + (column + 0.5) * cell * slope);
        const value = row >= 0 && row < height ? edges[row * columns + column]! : 0;
        if (value > level) { run++; holes = 0; sum += value; } else if (run && ++holes <= 1) run++; else { run = 0; holes = 0; sum = 0; }
        if (run - holes > best) { best = run - holes; end = column + 1 - holes; bestSum = sum; }
      }
      if (best * cell > width * 0.35) found.push({ x: (end - best) * cell, y, width: best * cell, height: 0, slope, score: best + bestSum / 2000 });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const bands: Band[] = [];
  for (const line of found) {
    const middle = line.y + (line.x + line.width / 2) * line.slope;
    if (bands.every((band) => Math.abs(band.y + (band.x + band.width / 2) * band.slope - middle) > band.width * 0.035)) bands.push(line);
    if (bands.length === 6) break;
  }
  return bands.map((band) => ({ ...band, x: band.x / scale, y: band.y / scale, width: band.width / scale }));
}

/** Découpe les deux lignes, redressées, en gris et au bon contraste. La ligne trouvée peut être la première ou la deuxième. */
function cut(image: HTMLCanvasElement, band: Band) {
  const margin = band.width * 0.05;
  const width = band.width + margin * 2;
  const height = band.width * 0.26;
  const scale = LINE_WIDTH / width;
  const { element, context } = canvas(LINE_WIDTH, height * scale);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, element.width, element.height);
  context.translate(element.width / 2, element.height / 2);
  context.scale(scale, scale);
  context.rotate(-Math.atan(band.slope));
  const middle = band.x + band.width / 2;
  context.translate(-middle, -(band.y + middle * band.slope));
  context.drawImage(image, 0, 0);
  context.setTransform(1, 0, 0, 1, 0, 0);
  flatten(context, element.width, element.height);
  return element;
}

/** Enlève les ombres et les reflets : chaque point est comparé au fond clair qui l'entoure. */
function flatten(context: CanvasRenderingContext2D, width: number, height: number) {
  const image = context.getImageData(0, 0, width, height);
  const { data } = image;
  const size = 30;
  const columns = Math.ceil(width / size), rows = Math.ceil(height / size);
  const light = new Float32Array(columns * rows), dark = new Float32Array(columns * rows);
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const values: number[] = [];
    for (let y = row * size; y < Math.min(height, (row + 1) * size); y += 2) for (let x = column * size; x < Math.min(width, (column + 1) * size); x += 2) values.push(data[(y * width + x) * 4 + 1]!);
    values.sort((a, b) => a - b);
    light[row * columns + column] = values[Math.floor(values.length * 0.85)]!;
    dark[row * columns + column] = values[Math.floor(values.length * 0.04)]!;
  }
  const contrast = Math.max(40, [...light].map((value, index) => value - dark[index]!).sort((a, b) => a - b)[Math.floor(light.length * 0.7)]!);
  const pick = (column: number, row: number) => light[Math.min(rows - 1, Math.max(0, row)) * columns + Math.min(columns - 1, Math.max(0, column))]!;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const column = Math.floor(x / size - 0.5), row = Math.floor(y / size - 0.5);
    const dx = x / size - 0.5 - column, dy = y / size - 0.5 - row;
    const back = (pick(column, row) * (1 - dx) + pick(column + 1, row) * dx) * (1 - dy) + (pick(column, row + 1) * (1 - dx) + pick(column + 1, row + 1) * dx) * dy;
    const at = (y * width + x) * 4;
    data[at] = data[at + 1] = data[at + 2] = 255 - Math.min(255, Math.max(0, ((back - data[at + 1]!) / contrast) * 255));
  }
  context.putImageData(image, 0, 0);
}

/** `quarter` : de combien de quarts de tour l'image doit tourner pour être à l'endroit. */
export type Reading = { passport: PassportCode; quarter: number };

export async function readPassport(image: HTMLCanvasElement): Promise<Reading | null> {
  const worker = await startEngine();
  for (const quarter of [0, 1, 3, 2]) {
    const turned = quarter ? turn(image, quarter) : image;
    for (const band of findBands(turned)) {
      const { data } = await worker.recognize(cut(turned, band));
      const passport = readPassportCode(data.text);
      if (passport) return { passport, quarter };
    }
  }
  return null;
}
