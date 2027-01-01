/** Sonnerie fabriquée par le navigateur : aucun fichier à télécharger, et une boucle sans minuterie. */
const PATTERN = [[0, 880], [0.22, 1175], [0.44, 880], [0.66, 1175]] as const;
const BEEP_SECONDS = 0.18;
const LOOP_SECONDS = 1.6;
const VOLUME = 0.6;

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

function buildLoop(audio: AudioContext) {
  const buffer = audio.createBuffer(1, Math.round(LOOP_SECONDS * audio.sampleRate), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (const [start, pitch] of PATTERN) {
    const first = Math.round(start * audio.sampleRate);
    const length = Math.round(BEEP_SECONDS * audio.sampleRate);
    for (let i = 0; i < length; i++) {
      const time = i / audio.sampleRate;
      // Montée et descente douces, pour ne pas entendre de claquement.
      const envelope = Math.min(1, time / 0.01, (BEEP_SECONDS - time) / 0.03);
      const tone = Math.sin(2 * Math.PI * pitch * time) + 0.35 * Math.sin(6 * Math.PI * pitch * time);
      samples[first + i] = (tone / 1.35) * envelope * VOLUME;
    }
  }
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
    playing.buffer = buildLoop(audio);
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

export const isSoundBlocked = () => playing !== null && context?.state !== "running";

/** Prévient quand le navigateur bloque ou autorise le son. */
export function watchSound(changed: () => void) {
  watchers.add(changed);
  return () => { watchers.delete(changed); };
}
