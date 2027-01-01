"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Toast = { id: number; message: string };
const ToastContext = createContext<(message: string) => void>(() => undefined);
export const useToast = () => useContext(ToastContext);

const DURATION_MS = 5000;
let nextId = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((message: string) => {
    const id = ++nextId;
    setToasts((current) => [...current.slice(-2), { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), DURATION_MS);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-22 z-50 grid justify-items-center gap-2 sm:start-auto lg:bottom-4 sm:justify-items-end">
        {toasts.map((toast) => (
          <p key={toast.id} className="max-w-sm rounded-lg bg-ink px-4 py-3 text-white shadow-lg">{toast.message}</p>
        ))}
      </div>
    </ToastContext>
  );
}
