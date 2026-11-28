"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AdminRequestError } from "@/lib/admin-client";
import { notifyAdminError } from "@/lib/admin-error-notify";

const SESSION_CODES = new Set(["ADMIN_AUTH_REQUIRED", "ADMIN_SESSION_EXPIRED"]);

/** Expired session anywhere in the panel -> back to the login page. */
const redirectIfSignedOut = (error: unknown): boolean => {
  if (typeof window === "undefined") return false;
  if (!(error instanceof AdminRequestError) || !SESSION_CODES.has(error.code)) return false;
  // Full reload on purpose: drops every cached query of the signed-out admin.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (!window.location.pathname.startsWith("/admin/login")) window.location.href = "/admin/login";
  return true;
};

export function AdminProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    queryCache: new QueryCache({ onError: (error) => { redirectIfSignedOut(error); } }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (redirectIfSignedOut(error)) return;
        // Mutations with their own onError already told the admin.
        if (!mutation.options.onError) notifyAdminError(error);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 2_000,
        // Retrying cannot fix a permission or validation problem.
        retry: (count, error) => count < 1 && !(error instanceof AdminRequestError && error.status !== undefined && error.status >= 400 && error.status < 500),
        refetchOnWindowFocus: true,
        refetchOnReconnect: "always",
      },
      mutations: { retry: false },
    },
  }));
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
