"use client";

import { useMemo, useSyncExternalStore } from "react";
import { withPlayerQuery } from "@/lib/player-identity";

const noopSubscribe = () => () => {};

/** Server-safe href: only uses the SSR `?user=` value, never browser storage. */
function ssrPlayerHref(href: string, ssrUserId: string): string {
  if (!ssrUserId) return href;
  try {
    const url = new URL(href, "http://local");
    url.searchParams.set("user", ssrUserId);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return href;
  }
}

/**
 * Resolve a pathname with player identity (`?token=`, `?app=`, `?user=`)
 * without hydrating a different `href` than the server rendered.
 *
 * Server render and hydration only use `ssrUserId` (from page `searchParams`).
 * Storage-backed identity (token/app/user) is applied right after hydration,
 * since the server cannot see sessionStorage/localStorage.
 */
export function usePlayerHref(href: string | undefined, ssrUserId = ""): string | undefined {
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  return useMemo(() => {
    if (!href) return undefined;
    // withPlayerQuery's default userId captures ?token/?app/?user into storage.
    return hydrated ? withPlayerQuery(href) : ssrPlayerHref(href, ssrUserId);
  }, [href, hydrated, ssrUserId]);
}
