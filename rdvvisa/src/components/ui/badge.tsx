import type { Tone } from "@/lib/constants";

const TONES: Record<Tone, string> = {
  neutral: "bg-brand-100 text-brand-800",
  warning: "bg-warning-soft text-warning",
  success: "bg-success-soft text-success",
  info: "bg-info-soft text-info",
  danger: "bg-danger-soft text-danger",
  muted: "bg-canvas text-ink-soft",
};

export function Badge({ label, tone }: { label: string; tone: Tone }) {
  return <span className={`inline-flex whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-medium ${TONES[tone]}`}>{label}</span>;
}
