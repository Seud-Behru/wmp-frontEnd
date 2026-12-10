'use client';

import { create } from 'zustand';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title: string;
  description?: string;
}

interface FeedbackState {
  slowRequestCount: number;
  toasts: ToastItem[];
  incrementSlow: () => void;
  decrementSlow: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>, ttlMs?: number) => void;
  dismissToast: (id: string) => void;
}

export const useFeedbackStore = create<FeedbackState>((set, get) => ({
  slowRequestCount: 0,
  toasts: [],

  incrementSlow: () => set((s) => ({ slowRequestCount: s.slowRequestCount + 1 })),
  decrementSlow: () => set((s) => ({ slowRequestCount: Math.max(0, s.slowRequestCount - 1) })),

  pushToast: (toast, ttlMs = 5000) => {
    const id = `toast-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
    if (ttlMs > 0 && typeof window !== 'undefined') {
      setTimeout(() => {
        get().dismissToast(id);
      }, ttlMs);
    }
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
