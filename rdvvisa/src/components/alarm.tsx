"use client";

import { BellRing } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { getTone, isSoundBlocked, playDrops, setTone, startAlarm, stopAlarm, unlockSound, watchSound } from "@/lib/alarm-sound";
import { TONES, type ToneId } from "@/lib/alarm-tones";
import type { Alarm } from "@/server/modules/push/alerts";

const MAX_SHOWN = 4;

/** Fenêtre qui sonne jusqu'à « J'ai vu ». Fermée par Échap ou par le bouton retour, elle se rouvre aussitôt. */
export function AlarmDialog({ alarms, onSeen }: { alarms: Alarm[]; onSeen: () => Promise<void> }) {
  const { t } = useI18n();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const blocked = useSyncExternalStore(watchSound, isSoundBlocked, () => false);

  useEffect(() => {
    dialog.current?.showModal();
    startAlarm();
    return stopAlarm;
  }, []);

  async function open() {
    const { url } = alarms[0]!;
    await onSeen();
    router.push(url);
  }

  return (
    <dialog ref={dialog} role="alertdialog" aria-labelledby="alarme" onClose={() => dialog.current?.showModal()}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl border-2 border-danger bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/60">
      <div className="flex items-center gap-3 bg-danger px-5 py-4 text-white">
        <BellRing size={28} aria-hidden="true" className="shrink-0 motion-safe:animate-bounce" />
        <h2 id="alarme" className="text-xl leading-tight font-semibold">{alarms.length > 1 ? t("{count} alertes à traiter", { count: alarms.length }) : alarms[0]!.title}</h2>
      </div>
      <div className="grid gap-4 p-5">
        <ul className="grid gap-3">
          {alarms.slice(0, MAX_SHOWN).map((alarm) => (
            <li key={alarm.key}>{alarms.length > 1 && <span className="block font-semibold">{alarm.title}</span>}{alarm.body}</li>
          ))}
        </ul>
        {alarms.length > MAX_SHOWN && <p className="text-ink-soft">{t("Et {count} autres.", { count: alarms.length - MAX_SHOWN })}</p>}
        {blocked && <p className="rounded-lg bg-warning-soft px-3 py-2 text-warning">{t("Le navigateur bloque le son. Cliquez n'importe où pour l'entendre.")}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button size="lg" onClick={() => void onSeen()}>{t("J'ai vu")}</Button>
          <Button size="lg" variant="secondary" onClick={() => void open()}>{t("Ouvrir")}</Button>
        </div>
      </div>
    </dialog>
  );
}

/** Choix et essai depuis les réglages. Le clic autorise aussi le son pour la suite. */
export function AlarmSettings() {
  const { t } = useI18n();
  const [on, setOn] = useState(false);
  const tone = useSyncExternalStore(watchSound, getTone, () => TONES[0].id);
  useEffect(() => stopAlarm, []);
  const play = async () => {
    stopAlarm();
    setOn(true);
    await unlockSound();
    startAlarm();
  };
  const stop = () => { stopAlarm(); setOn(false); };
  const playSoft = async () => { stop(); await unlockSound(); playDrops(); };
  const choose = (id: ToneId) => { setTone(id); void play(); };
  return (
    <div className="grid gap-3">
      <p>{t("Une alarme sonne sur chaque page ouverte de RdvVisa dès qu'un rendez-vous est à payer ou qu'un email est à vérifier. Elle continue jusqu'à « J'ai vu ».")}</p>
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-medium">{t("Votre sonnerie sur cet appareil")}</legend>
        {TONES.map(({ id, label, hint }) => (
          <label key={id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-brand-50 has-checked:border-brand-700 has-checked:bg-brand-50">
            <input type="radio" name="sonnerie" checked={tone === id} onChange={() => choose(id)} className="size-4 shrink-0 accent-brand-700" />
            <span><span className="block font-semibold">{t(label)}</span><span className="block text-sm text-ink-soft">{t(hint)}</span></span>
            {on && tone === id && <BellRing size={20} aria-hidden="true" className="ms-auto shrink-0 text-brand-700 motion-safe:animate-bounce" />}
          </label>
        ))}
      </fieldset>
      <div><Button variant="secondary" onClick={() => (on ? stop() : void play())}>{on ? t("Arrêter") : t("Écouter l'alarme")}</Button></div>
      <div className="grid justify-items-start gap-2 border-t border-line pt-3">
        <p>{t("Un lien d'activation ou un code arrive avec un son différent : trois gouttes d'eau, jouées une seule fois. Rien n'est à payer.")}</p>
        <Button variant="secondary" onClick={() => void playSoft()}>{t("Écouter le son des codes")}</Button>
      </div>
      <p className="text-sm text-ink-soft">{t("Après avoir rechargé la page, cliquez une fois dessus : sans clic, le navigateur peut bloquer le son.")}</p>
    </div>
  );
}
