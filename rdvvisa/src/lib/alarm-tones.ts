/** Sonneries propres à RdvVisa, calculées note par note : aucun fichier à télécharger, aucun droit à payer. */
type Note = readonly [beat: number, midi: number, volume?: number];
type Voice = (time: number, pitch: number) => number;
type Sound = { seconds: number; beat: number; echo: number; voice: Voice | "string"; ring: number; notes: readonly Note[] };
type Tone = Sound & { id: string; label: string; hint: string };

const PEAK = 0.9;
const SOFT_PEAK = 0.4;
const partial = (time: number, pitch: number, volume: number, decay: number) => volume * Math.sin(2 * Math.PI * pitch * time) * Math.exp(-time / decay);

/** Lame frappée, claire et ronde, comme un marimba de verre. */
const glass: Voice = (time, pitch) => partial(time, pitch, 1, 0.38) + partial(time, pitch * 2, 0.3, 0.3) + partial(time, pitch * 3.93, 0.35, 0.09) + partial(time, pitch * 9.1, 0.12, 0.03);
/** Cloche longue, comme une annonce en salle d'embarquement. */
const chime: Voice = (time, pitch) => partial(time, pitch, 1, 0.75) + partial(time, pitch * 2.005, 0.45, 0.5) + partial(time, pitch * 3.01, 0.22, 0.3) + partial(time, pitch * 5.2, 0.1, 0.12);
/** Son électronique brillant et court. */
const neon: Voice = (time, pitch) => Math.exp(-time / 0.16) * (Math.sin(2 * Math.PI * pitch * time + 1.7 * Math.exp(-time / 0.07) * Math.sin(4 * Math.PI * pitch * time)) + 0.4 * Math.sin(2 * Math.PI * pitch * 1.005 * time));

/** Goutte d'eau : une bulle ronde qui monte et s'éteint aussitôt. */
const drop: Voice = (time, pitch) => Math.exp(-time / 0.11) * Math.sin(2 * Math.PI * pitch * (1.5 * time + 0.03 * Math.exp(-time / 0.06)));

/** Lien d'activation ou code reçu. Trois gouttes, jouées une seule fois : impossible à confondre avec l'alarme. */
const DROPS: Sound = { seconds: 2, beat: 0.16, echo: 0.16, voice: drop, ring: 0.7, notes: [[0, 72], [1, 76, 0.9], [2.5, 84, 0.8]] };

/** La première sonne par défaut. */
export const TONES = [
  { id: "medina", label: "Médina", hint: "Des cordes pincées, aux couleurs de la Tunisie", seconds: 3.2, beat: 0.1, echo: 0.2, voice: "string", ring: 1.6,
    notes: [[0, 74], [0, 62, 0.7], [2, 75], [4, 78], [6, 79], [8, 81, 1.1], [8, 69, 0.7], [11, 79], [12, 78], [14, 79], [16, 81, 1.1], [16, 62, 0.7], [18, 82], [20, 81], [22, 79], [24, 78, 1.1], [24, 69, 0.7], [26, 75], [28, 74, 1.1], [28, 62, 0.7]] },
  { id: "etoile", label: "Étoile", hint: "La signature RdvVisa, claire et joyeuse", seconds: 3, beat: 0.125, echo: 0.28, voice: glass, ring: 1.4,
    notes: [[0, 76], [1, 80], [2, 83], [4, 88, 1.1], [4, 76, 0.5], [7, 87, 0.8], [8, 88, 1.1], [8, 80, 0.5], [12, 81], [13, 85], [14, 88], [16, 93, 1.1], [16, 81, 0.5], [18, 92, 0.8], [19, 88, 0.9], [19, 83, 0.5]] },
  { id: "embarquement", label: "Embarquement", hint: "Un carillon d'aéroport, élégant", seconds: 3.4, beat: 0.17, echo: 0.3, voice: chime, ring: 2.4,
    notes: [[0, 79], [2, 84], [4, 88], [6, 91, 1.1], [6, 79, 0.5], [10, 88], [12, 91], [14, 96, 1.1], [14, 84, 0.5]] },
  { id: "turbo", label: "Turbo", hint: "Rapide et électronique, le plus insistant", seconds: 2, beat: 0.125, echo: 0.18, voice: neon, ring: 0.8,
    notes: [[0, 81], [1, 81, 0.6], [2, 88], [3, 81, 0.6], [4, 93, 1.1], [5, 88, 0.7], [6, 91], [8, 79], [9, 79, 0.6], [10, 86], [11, 79, 0.6], [12, 91, 1.1], [13, 86, 0.7], [14, 93]] },
] as const satisfies readonly Tone[];

export type ToneId = (typeof TONES)[number]["id"];

/** Corde pincée (Karplus-Strong) : un souffle très court qui tourne en rond et s'adoucit. */
function pluck(pitch: number, length: number, rate: number) {
  const out = new Float32Array(length);
  const period = rate / pitch - 0.5;
  const size = Math.floor(period);
  const part = period - size;
  let seed = 7;
  let before = 0;
  let level = 0;
  for (let i = 0; i < length; i++) {
    if (i <= size + 1) {
      seed = (seed * 16807) % 2147483647; // Toujours le même « hasard », donc le même son partout.
      before += 0.5 * (seed / 1073741823.5 - 1 - before); // Attaque au doigt plutôt qu'au médiator.
      out[i] = before;
    } else {
      const near = (1 - part) * out[i - size]! + part * out[i - size - 1]!;
      const far = (1 - part) * out[i - size - 1]! + part * (out[i - size - 2] ?? 0);
      out[i] = 0.997 * (0.5 * near + 0.5 * far);
    }
  }
  // Retire le décalage constant laissé par le souffle : inaudible, il mangerait le volume.
  return out.map((value) => value - (level += 0.005 * (value - level)));
}

/** Mélange les notes et leur écho. Ce qui dépasse la fin se prolonge sur le début : une boucle n'a pas de coupure. */
function mix(tone: Sound, rate: number) {
  const samples = new Float32Array(Math.round(tone.seconds * rate));
  const length = Math.round(tone.ring * rate);
  for (const [beat, midi, volume = 1] of tone.notes) {
    const pitch = 440 * 2 ** ((midi - 69) / 12);
    const string = tone.voice === "string" ? pluck(pitch, length, rate) : null;
    const first = Math.round(beat * tone.beat * rate);
    for (let i = 0; i < length; i++) {
      const time = i / rate;
      const value = string ? string[i]! : (tone.voice as Voice)(time, pitch);
      // Montée et descente douces, pour ne pas entendre de claquement.
      const edge = Math.min(1, time / 0.003, (tone.ring - time) / 0.1);
      const at = (first + i) % samples.length;
      samples[at] = samples[at]! + value * volume * edge;
    }
  }
  const dry = samples.slice();
  for (const [step, share] of [[3, 1], [6, 0.45]] as const) {
    const delay = Math.round(step * tone.beat * rate);
    for (let i = 0; i < samples.length; i++) {
      const at = (i + delay) % samples.length;
      samples[at] = samples[at]! + dry[i]! * tone.echo * share;
    }
  }
  return samples;
}

const loudestOf = (samples: Float32Array) => samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);

export function renderDrops(rate: number) {
  const samples = mix(DROPS, rate);
  const loudest = loudestOf(samples);
  return samples.map((value) => (SOFT_PEAK * value) / loudest);
}

export function renderTone(id: ToneId, rate: number) {
  const samples = mix(TONES.find((item) => item.id === id)!, rate);
  // Compression légère : plus de présence sur un petit haut-parleur, sans jamais saturer.
  const loudest = loudestOf(samples);
  return samples.map((value) => (PEAK * Math.tanh((2 * value) / loudest)) / Math.tanh(2));
}
