// ATURAN BAKU: lihat designSystem. UI harus selalu minimalis, bersih, dan tanpa teks petunjuk.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DESIGN_SYSTEM } from '../../constants/designSystem';

type ToastVariant = 'success' | 'error';

interface ToastState {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, variant: ToastVariant = 'success') => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    const id = Date.now();
    setToast({ id, message, variant });
    timerRef.current = window.setTimeout(() => {
      setToast(null);
      timerRef.current = null;
    }, DESIGN_SYSTEM.toastDurationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] pointer-events-none px-5 py-3 rounded-[10px] shadow-lg text-sm font-medium text-white whitespace-nowrap"
          style={{
            backgroundColor: toast.variant === 'error' ? '#DC2626' : '#0F172A',
          }}
        >
          {toast.message}
        </div>
      )}
    </ToastContext.Provider>
  );
}
