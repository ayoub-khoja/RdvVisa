import { renderDrops, renderTone, TONES, type ToneId } from "./alarm-tones";

const TONE_KEY = "rdvvisa-sonnerie";

let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;
const watchers = new Set<() => void>();
const notify = () => { for (const changed of watchers) changed(); };

/** Un seul lecteur par page, créé au premier besoin. */
function getAudio() {
  if (!context) {
    context = new AudioContext();
    context.addEventListener("statechange", notify);
  }
  return context;
}

/** La sonnerie se choisit sur chaque appareil, comme celle d'un téléphone. */
export function getTone(): ToneId {
  const saved = localStorage.getItem(TONE_KEY);
  return TONES.find(({ id }) => id === saved)?.id ?? TONES[0].id;
}

export function setTone(id: ToneId) {
  localStorage.setItem(TONE_KEY, id);
  notify();
}

function toBuffer(audio: AudioContext, samples: Float32Array<ArrayBuffer>) {
  const buffer = audio.createBuffer(1, samples.length, audio.sampleRate);
  buffer.copyToChannel(samples, 0);
  return buffer;
}

/** Le navigateur n'autorise le son qu'après un geste : à appeler au clic. */
export async function unlockSound() {
  const audio = getAudio();
  if (audio.state !== "running") await audio.resume();
}

/** Lance la sonnerie. Si le son est encore bloqué, elle démarre d'elle-même au premier geste. */
export function startAlarm() {
  const audio = getAudio();
  if (!playing) {
    playing = audio.createBufferSource();
    playing.buffer = toBuffer(audio, renderTone(getTone(), audio.sampleRate));
    playing.loop = true;
    playing.connect(audio.destination);
    playing.start();
  }
  notify();
  void audio.resume().catch(() => undefined);
}

export function stopAlarm() {
  playing?.stop();
  playing?.disconnect();
  playing = null;
}

/** Son doux d'un lien ou d'un code reçu : une seule fois, jamais par-dessus l'alarme. */
export function playDrops() {
  if (playing) return;
  const audio = getAudio();
  const source = audio.createBufferSource();
  source.buffer = toBuffer(audio, renderDrops(audio.sampleRate));
  source.connect(audio.destination);
  source.start();
  void audio.resume().catch(() => undefined);
}

export const isSoundBlocked = () => playing !== null && context?.state !== "running";

/** Prévient quand le navigateur bloque ou autorise le son, ou quand la sonnerie change. */
export function watchSound(changed: () => void) {
  watchers.add(changed);
  return () => { watchers.delete(changed); };
}
