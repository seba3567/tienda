"use client";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { StoreMeta } from "@freemoney/api";
import { api } from "@/lib/api";
import { useFavorites, setFavoritesRemoteSync } from "@/lib/favorites";
import { useSession } from "@/lib/session";

const fallback: StoreMeta = {
  store: { name: "Velkio", tagline: "", whatsapp: "", cityId: "" },
  currency: "CLP",
  freeShippingMin: 39990,
  campaign: null,
};

const MetaContext = createContext<StoreMeta>(fallback);
export const useMeta = () => useContext(MetaContext);

function MetaLoader({ children }: { children: ReactNode }) {
  const { data } = useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: 5 * 60_000 });
  return <MetaContext.Provider value={data ?? fallback}>{children}</MetaContext.Provider>;
}

/**
 * Mantiene los favoritos locales sincronizados con la cuenta cuando hay sesión.
 * Los invitados siguen usando solo localStorage.
 */
function FavoritesSync() {
  const { customer } = useSession();

  useEffect(() => {
    if (!customer) {
      setFavoritesRemoteSync(null);
      return;
    }

    setFavoritesRemoteSync((ids) => {
      api.account.saveFavorites(ids).catch(() => {});
    });

    let cancelled = false;
    api.account
      .favorites()
      .then(({ objects }) => {
        if (!cancelled) useFavorites.getState().merge(objects);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      setFavoritesRemoteSync(null);
    };
  }, [customer]);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <MetaLoader>
        <FavoritesSync />
        {children}
      </MetaLoader>
    </QueryClientProvider>
  );
}
