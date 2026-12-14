"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface FavoritesState {
  ids: string[];
  toggle: (id: string) => void;
  merge: (ids: string[]) => void;
  has: (id: string) => boolean;
}

let remoteSync: ((ids: string[]) => void) | null = null;

/** Permite que una cuenta autenticada persista los favoritos en el servidor. */
export function setFavoritesRemoteSync(sync: ((ids: string[]) => void) | null) {
  remoteSync = sync;
}

export const useFavorites = create<FavoritesState>()(
  persist(
    (set, get) => ({
      ids: [],
      toggle: (id) => {
        const current = get().ids;
        const ids = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
        set({ ids });
        remoteSync?.(ids);
      },
      merge: (incoming) => {
        const merged = Array.from(new Set([...get().ids, ...incoming]));
        set({ ids: merged });
        remoteSync?.(merged);
      },
      has: (id) => get().ids.includes(id),
    }),
    { name: "velkio-favorites" },
  ),
);
