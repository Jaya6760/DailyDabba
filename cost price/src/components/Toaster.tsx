import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Toast, dismiss, getToasts, subscribe } from '../services/notify';

const ERROR_TIMEOUT_MS = 8000;
const SUCCESS_TIMEOUT_MS = 4000;

export default function Toaster() {
  const [toasts, setToasts] = useState<Toast[]>(() => getToasts());
  const timersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const unsubscribe = subscribe(nextToasts => {
      setToasts(nextToasts);
    });
    return () => {
      unsubscribe();
      timersRef.current.forEach(timerId => window.clearTimeout(timerId));
      timersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const activeIds = new Set(toasts.map(t => t.id));

    // Clear timers for toasts that were dismissed or evicted
    timersRef.current.forEach((timerId, id) => {
      if (!activeIds.has(id)) {
        window.clearTimeout(timerId);
        timersRef.current.delete(id);
      }
    });

    // Schedule auto-dismiss for newly added toasts
    toasts.forEach(toast => {
      if (!timersRef.current.has(toast.id)) {
        const delay = toast.kind === 'error' ? ERROR_TIMEOUT_MS : SUCCESS_TIMEOUT_MS;
        const timerId = window.setTimeout(() => {
          timersRef.current.delete(toast.id);
          dismiss(toast.id);
        }, delay);
        timersRef.current.set(toast.id, timerId);
      }
    });
  }, [toasts]);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map(toast => {
        const isError = toast.kind === 'error';
        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
              isError
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-green-50 border-green-200 text-green-800'
            }`}
          >
            <span className="leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className={`shrink-0 rounded-md p-0.5 transition cursor-pointer ${
                isError
                  ? 'text-red-500 hover:bg-red-100 hover:text-red-700'
                  : 'text-green-600 hover:bg-green-100 hover:text-green-800'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
