"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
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
      <input {...props} {...control} className={`${CONTROL} h-10 file:mr-3 file:h-full file:font-medium`} />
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
      <select {...props} {...control} className={`${CONTROL} h-10`}>{children}</select>
    </FieldShell>
  );
}
