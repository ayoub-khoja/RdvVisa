import { APP_NAME } from "@/lib/constants";

/** Un rendez-vous validé dont le trait s'envole vers une étoile. À poser sur un fond foncé. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-xl font-semibold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-[1.6em]" aria-hidden="true">
        <path d="M3.5 17.5 11 25 20.5 13" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M25.20 1.60L26.96 5.97L31.67 6.30L28.05 9.33L29.20 13.90L25.20 11.40L21.20 13.90L22.35 9.33L18.73 6.30L23.44 5.97Z" className="fill-gold" />
      </svg>
      {APP_NAME}
    </span>
  );
}
