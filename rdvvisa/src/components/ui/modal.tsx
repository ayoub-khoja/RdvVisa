"use client";

import { X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { Button, type ButtonStyle } from "./button";

const ModalContext = createContext<{ close: () => void } | null>(null);
export const useModal = () => useContext(ModalContext);

/** Bouton qui ouvre une fenêtre. `label` nomme un bouton réduit à une icône. Le contenu est recréé à chaque ouverture. */
export function Modal({ trigger, label, title, children, ...style }: ButtonStyle & { trigger: ReactNode; label?: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const context = useMemo(() => ({ close: () => setOpen(false) }), []);
  return (
    <>
      <Button onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={label} title={label} {...style}>{trigger}</Button>
      {open && <ModalContext value={context}><Dialog title={title} onClose={context.close}>{children}</Dialog></ModalContext>}
    </>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby={titleId} onClose={onClose}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-surface p-5 text-ink sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-xl font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t("Fermer")} className="-m-2 rounded-lg p-2 text-ink-soft hover:bg-canvas"><X size={20} /></button>
      </div>
      {children}
    </dialog>
  );
}
