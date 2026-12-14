"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface CartLine {
  key: string;
  productId: string;
  bundleId?: string;
  variantId?: string;
  name: string;
  image?: string;
  price: number;
  quantity: number;
  maxStock: number;
}

interface CartState {
  lines: CartLine[];
  open: boolean;
  add: (line: Omit<CartLine, "key" | "quantity">, quantity?: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  setOpen: (open: boolean) => void;
}

export const useCart = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      open: false,
      add: (line, quantity = 1) =>
        set((s) => {
          const key = line.bundleId ? `bundle:${line.bundleId}` : `${line.productId}:${line.variantId ?? ""}`;
          const existing = s.lines.find((l) => l.key === key);
          if (existing) {
            return {
              open: true,
              lines: s.lines.map((l) =>
                l.key === key ? { ...l, quantity: Math.min(l.maxStock, l.quantity + quantity) } : l,
              ),
            };
          }
          return {
            open: true,
            lines: [...s.lines, { ...line, key, quantity: Math.min(line.maxStock, quantity) }],
          };
        }),
      setQuantity: (key, quantity) =>
        set((s) => ({
          lines: s.lines
            .map((l) => (l.key === key ? { ...l, quantity: Math.min(l.maxStock, quantity) } : l))
            .filter((l) => l.quantity > 0),
        })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
      clear: () => set({ lines: [] }),
      setOpen: (open) => set({ open }),
    }),
    { name: "freemoney-cart", partialize: (s) => ({ lines: s.lines }) },
  ),
);

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartSubtotal = (lines: CartLine[]) => lines.reduce((n, l) => n + l.price * l.quantity, 0);
