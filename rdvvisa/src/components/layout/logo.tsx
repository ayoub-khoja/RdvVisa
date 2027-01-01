import { APP_NAME } from "@/lib/constants";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-xl font-semibold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect x="2" y="5" width="28" height="22" rx="5" fill="#f4b740" />
        <path d="M21 5v22" stroke="#06251f" strokeWidth="2" strokeDasharray="2.5 2.5" />
        <path d="m7 16.5 3.2 3.2L16.5 13" fill="none" stroke="#06251f" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {APP_NAME}
    </span>
  );
}
