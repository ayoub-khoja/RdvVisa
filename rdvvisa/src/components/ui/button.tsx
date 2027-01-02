import type { ComponentProps } from "react";

const VARIANTS = {
  primary: "bg-brand-700 text-white hover:bg-brand-800",
  secondary: "border border-line bg-surface text-ink hover:bg-brand-50",
  delete: "bg-danger text-white hover:opacity-90",
  danger: "border border-danger/30 bg-surface text-danger hover:bg-danger-soft",
  quiet: "text-brand-700 hover:bg-brand-50",
  quietDanger: "text-danger hover:bg-danger-soft",
} as const;
const SIZES = { md: "h-11 px-4 lg:h-10", sm: "h-10 px-3 text-sm lg:h-8", lg: "h-12 px-5 text-base", icon: "size-11 lg:size-10" } as const;

export type ButtonStyle = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES };

export function buttonClass({ variant = "primary", size = "md" }: ButtonStyle = {}) {
  return `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]}`;
}

export function Button({ variant, size, className = "", type = "button", ...props }: ComponentProps<"button"> & ButtonStyle) {
  return <button type={type} className={`${buttonClass({ variant, size })} ${className}`} {...props} />;
}
