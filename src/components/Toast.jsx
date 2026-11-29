import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export default function Toast({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div
      role="region"
      aria-label="Notifikasi sistem"
      className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const isError = toast.type === 'error';
        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={`animate-toast-in pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-3 shadow-lg border transition-all ${
              isError
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                : 'bg-[#0E3B26] border-[#165B3A] text-white'
            }`}
          >
            {isError ? (
              <AlertCircle className="w-5 h-5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#52B788]" aria-hidden="true" />
            )}
            <p className="text-sm font-medium flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 rounded-lg transition-colors ${
                isError
                  ? 'hover:bg-[#FEE2E2] text-[#991B1B]'
                  : 'focus-ring-light hover:bg-white/15 text-white'
              }`}
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
