export type ToastKind = 'error' | 'success';

export interface Toast {
  id: string;
  kind: ToastKind;
  message: string;
}

type ToastListener = (toasts: Toast[]) => void;

const MAX_TOASTS = 3;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<ToastListener>();

function emit(): void {
  const snapshot = [...toasts];
  listeners.forEach(listener => listener(snapshot));
}

function addToast(kind: ToastKind, message: string): string {
  const id = `toast_${nextId++}`;
  const next: Toast = { id, kind, message };
  toasts = [...toasts, next].slice(-MAX_TOASTS);
  emit();
  return id;
}

export function getToasts(): Toast[] {
  return [...toasts];
}

export function dismiss(id: string): void {
  const next = toasts.filter(t => t.id !== id);
  if (next.length === toasts.length) return;
  toasts = next;
  emit();
}

export function subscribe(listener: ToastListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const notify = {
  error(message: string): string {
    return addToast('error', message);
  },
  success(message: string): string {
    return addToast('success', message);
  },
  dismiss,
  subscribe,
  getToasts,
};
