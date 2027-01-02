"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { useFieldError } from "./action-form";

const CONTROL =
  "w-full rounded-lg border border-line bg-surface px-3 text-base text-ink placeholder:text-ink-soft/70 aria-invalid:border-danger sm:text-[0.9375rem]";

type Common = { label: string; name: string; hint?: ReactNode };

function FieldShell({ label, name, hint, id, children }: Common & { id: string; children: ReactNode }) {
  const error = useFieldError(name);
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="font-medium">{label}</label>
      {children}
      {error ? <p id={`${id}-note`} className="text-sm text-danger">{error}</p>
        : hint ? <p id={`${id}-note`} className="text-sm text-ink-soft">{hint}</p> : null}
    </div>
  );
}

function useControl({ name, hint }: Pick<Common, "name" | "hint">) {
  const id = useId();
  const error = useFieldError(name);
  return { id, name, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-note` : undefined };
}

export function TextField({ label, hint, ...props }: Common & Omit<ComponentProps<"input">, "name">) {
  const control = useControl({ name: props.name, hint });
  return (
    <FieldShell label={label} name={props.name} hint={hint} id={control.id}>
      <input {...props} {...control} className={`${CONTROL} h-11 lg:h-10 file:me-3 file:h-full file:font-medium`} />
    </FieldShell>
  );
}

/** Mot de passe, avec un bouton pour relire ce que l'on a tapé. */
export function PasswordField({ label, hint, ...props }: Common & Omit<ComponentProps<"input">, "name" | "type">) {
  const { t } = useI18n();
  const control = useControl({ name: props.name, hint });
  const [visible, setVisible] = useState(false);
  return (
    <FieldShell label={label} name={props.name} hint={hint} id={control.id}>
      <div className="relative">
        <input {...props} {...control} type={visible ? "text" : "password"} className={`${CONTROL} h-11 lg:h-10 pe-12`} />
        <button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible} aria-label={t("Afficher : {label}", { label })}
          className="absolute inset-y-0 end-0 grid w-11 place-items-center rounded-e-lg text-ink-soft hover:text-ink">
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </FieldShell>
  );
}

export function TextArea({ label, hint, rows = 4, ...props }: Common & Omit<ComponentProps<"textarea">, "name">) {
  const control = useControl({ name: props.name, hint });
  return (
    <FieldShell label={label} name={props.name} hint={hint} id={control.id}>
      <textarea rows={rows} {...props} {...control} className={`${CONTROL} py-2`} />
    </FieldShell>
  );
}

export function SelectField({ label, hint, children, ...props }: Common & Omit<ComponentProps<"select">, "name">) {
  const control = useControl({ name: props.name, hint });
  return (
    <FieldShell label={label} name={props.name} hint={hint} id={control.id}>
      <select {...props} {...control} className={`${CONTROL} h-11 lg:h-10`}>{children}</select>
    </FieldShell>
  );
}
