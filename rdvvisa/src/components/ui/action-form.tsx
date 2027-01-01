"use client";

import { useRouter } from "next/navigation";
import { createContext, startTransition, useActionState, useContext, useRef, useTransition, type FormEvent, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import type { ActionState } from "@/server/action";
import { Button, type ButtonStyle } from "./button";
import { useModal } from "./modal";
import { useToast } from "./toaster";

export type FormAction = (previous: ActionState, formData: FormData) => Promise<ActionState>;

const FormContext = createContext<{ state: ActionState; pending: boolean }>({ state: null, pending: false });

export function useFieldError(name: string) {
  const { state } = useContext(FormContext);
  return state?.ok === false ? state.fields?.[name] : undefined;
}

/**
 * Formulaire relié à une action serveur : erreurs sous les champs, message de succès,
 * fermeture de la fenêtre. En cas d'erreur, la saisie est conservée.
 */
export function ActionForm({ action, children, className = "grid gap-4" }: { action: FormAction; children: ReactNode; className?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const toast = useToast();
  const modal = useModal();
  const router = useRouter();
  // Le message part d'ici et non d'un effet : la page rafraîchie peut avoir retiré ce formulaire.
  const [state, dispatch, pending] = useActionState(async (previous: ActionState, formData: FormData) => {
    const result = await action(previous, formData);
    if (result?.ok && !result.credentials) {
      toast(result.message);
      form.current?.reset();
      modal?.close();
      if (result.href) router.push(result.href);
    }
    return result;
  }, null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(data));
  }

  if (state?.ok && state.credentials) return <Credentials message={state.message} {...state.credentials} />;
  const error = state?.ok === false && !Object.keys(state.fields ?? {}).some(Boolean) ? state.message : null;
  return (
    <FormContext value={{ state, pending }}>
      {/* method="post" : un envoi avant le chargement du script ne met jamais un mot de passe dans l'adresse. */}
      <form ref={form} method="post" onSubmit={submit} className={className} noValidate>
        {children}
        {error && <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-danger">{error}</p>}
      </form>
    </FormContext>
  );
}

export function SubmitButton({ children, ...style }: ButtonStyle & { children: ReactNode; name?: string; value?: string }) {
  const { pending } = useContext(FormContext);
  return <Button type="submit" disabled={pending} aria-busy={pending} {...style}>{children}</Button>;
}

function Credentials({ message, email, password }: { message: string; email: string; password: string }) {
  const { t } = useI18n();
  const toast = useToast();
  const modal = useModal();
  const text = t("RdvVisa\nEmail : {email}\nMot de passe provisoire : {password}", { email, password });
  const copy = () => navigator.clipboard.writeText(text).then(() => toast(t("Accès copiés.")), () => toast(t("Copie impossible : sélectionnez le texte.")));
  return (
    <div className="grid gap-4">
      <p>{message} {t("Transmettez ces accès à la personne. Ils ne seront plus affichés ensuite.")}</p>
      <dl className="grid gap-2 rounded-lg bg-canvas p-4">
        <div><dt className="text-sm text-ink-soft">{t("Email")}</dt><dd className="font-medium break-all">{email}</dd></div>
        <div><dt className="text-sm text-ink-soft">{t("Mot de passe provisoire")}</dt><dd className="font-mono text-lg select-all">{password}</dd></div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button onClick={copy}>{t("Copier les accès")}</Button>
        {modal && <Button variant="secondary" onClick={modal.close}>{t("Terminé")}</Button>}
      </div>
    </div>
  );
}

/** Bouton qui lance une action sans formulaire visible, avec confirmation facultative. */
export function ActionButton({ action, fields = {}, confirm, children, ...style }: ButtonStyle & {
  action: FormAction; fields?: Record<string, string | number>; confirm?: string; children: ReactNode;
}) {
  const [pending, start] = useTransition();
  const toast = useToast();

  function run() {
    if (confirm && !window.confirm(confirm)) return;
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) data.set(name, String(value));
    start(async () => {
      const result = await action(null, data);
      if (result) toast(result.message);
    });
  }
  return <Button onClick={run} disabled={pending} aria-busy={pending} {...style}>{children}</Button>;
}
