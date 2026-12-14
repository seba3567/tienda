"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

const SESSION_KEY = ["customer-session"];

export function useSession() {
  const query = useQuery({
    queryKey: SESSION_KEY,
    queryFn: api.auth.me,
    retry: false,
    staleTime: 5 * 60_000,
  });

  return {
    customer: query.data?.customer ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useAuthActions() {
  const qc = useQueryClient();
  const sync = (data: Awaited<ReturnType<typeof api.auth.me>> | null) => {
    qc.setQueryData(SESSION_KEY, data);
    qc.invalidateQueries({ queryKey: ["account-orders"] });
    qc.invalidateQueries({ queryKey: ["account-favorites"] });
  };

  const login = useMutation({
    mutationFn: api.auth.login,
    onSuccess: sync,
  });

  const register = useMutation({
    mutationFn: api.auth.register,
    onSuccess: sync,
  });

  const logout = useMutation({
    mutationFn: api.auth.logout,
    onSuccess: () => {
      qc.setQueryData(SESSION_KEY, null);
      qc.removeQueries({ queryKey: ["account-orders"] });
      qc.removeQueries({ queryKey: ["account-favorites"] });
    },
  });

  return { login, register, logout };
}
