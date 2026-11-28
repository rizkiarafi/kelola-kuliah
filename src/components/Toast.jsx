import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export default function Toast({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => {
        const isError = toast.type === 'error';
        return (
          <div
            key={toast.id}
            className={`animate-toast-in pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 shadow-lg border transition-all ${
              isError
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                : 'bg-[#0E3B26] border-[#165B3A] text-white'
            }`}
          >
            {isError ? (
              <AlertCircle className="w-5 h-5 shrink-0 text-[#DC2626]" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#52B788]" />
            )}
            <p className="text-sm font-medium flex-1">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className={`p-1 rounded-full transition-colors ${
                isError ? 'hover:bg-[#FEE2E2]' : 'hover:bg-white/10'
              }`}
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
