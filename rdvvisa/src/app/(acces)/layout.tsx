import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";

export default function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-8 bg-brand-900 p-4 py-10">
      <Logo className="text-2xl text-white" />
      <div className="w-full max-w-md rounded-2xl bg-surface p-6 sm:p-8">{children}</div>
    </main>
  );
}
