import { renderDrops, renderTone, TONES, type ToneId } from "./alarm-tones";

const TONE_KEY = "rdvvisa-sonnerie";
/** Tenu par chaque onglet dont l'alarme sonne : les autres onglets se taisent. */
const RINGING_LOCK = "rdvvisa-alarme-sonne";
const SILENCE = "rdvvisa-silence";
/** Passé ce délai, un son doux resté bloqué par le navigateur n'a plus d'intérêt. */
const STALE_MS = 5000;

let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;
let drops: AudioBufferSourceNode | null = null;
let release: (() => void) | null = null;
const watchers = new Set<() => void>();
const notify = () => { for (const changed of watchers) changed(); };

/** Un seul lecteur par page, créé au premier besoin. */
function getAudio() {
  if (!context) {
    context = new AudioContext();
    context.addEventListener("statechange", notify);
    new BroadcastChannel(SILENCE).addEventListener("message", stopDrops);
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

/** Lance la sonnerie, qui passe avant tout autre son. Si le son est encore bloqué, elle démarre d'elle-même au premier geste. */
export function startAlarm() {
  const audio = getAudio();
  if (!playing) {
    playing = audio.createBufferSource();
    playing.buffer = toBuffer(audio, renderTone(getTone(), audio.sampleRate));
    playing.loop = true;
    playing.connect(audio.destination);
    playing.start();
    stopDrops();
    const channel = new BroadcastChannel(SILENCE);
    channel.postMessage("");
    channel.close();
    void navigator.locks?.request(RINGING_LOCK, { mode: "shared" }, () => playing && new Promise<void>((done) => { release = done; }));
  }
  notify();
  void audio.resume().catch(() => undefined);
}

export function stopAlarm() {
  playing?.stop();
  playing?.disconnect();
  playing = null;
  release?.();
  release = null;
}

function stopDrops() {
  drops?.stop();
  drops?.disconnect();
  drops = null;
}

/** Son doux d'un lien ou d'un code reçu : une seule fois, jamais par-dessus l'alarme. */
export async function playDrops() {
  const audio = getAudio();
  const asked = Date.now();
  await audio.resume();
  const ringing = (await navigator.locks?.query())?.held?.some(({ name }) => name === RINGING_LOCK);
  if (playing || ringing || Date.now() - asked > STALE_MS) return;
  stopDrops();
  drops = audio.createBufferSource();
  drops.buffer = toBuffer(audio, renderDrops(audio.sampleRate));
  drops.connect(audio.destination);
  drops.start();
}

export const isSoundBlocked = () => playing !== null && context?.state !== "running";

/** Prévient quand le navigateur bloque ou autorise le son, ou quand la sonnerie change. */
export function watchSound(changed: () => void) {
  watchers.add(changed);
  return () => { watchers.delete(changed); };
}
