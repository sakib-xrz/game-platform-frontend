import "server-only";

import { NextResponse } from "next/server";
import { forwardMutationHeaders, proxyAdminRequest, readJson } from "@/lib/admin-bff";
import { requireAdminMutation, requireAdminSession } from "@/lib/admin-session";

type Route = { method: "GET" | "PUT" | "POST"; pattern: RegExp };
type Context = { params: Promise<{ path?: string[] }> };

/**
 * Proxy a fixed allowlist of sub-paths under one backend prefix.
 * Anything not listed is refused before it reaches the backend.
 */
export const scopedAdminProxy = (backendPrefix: string, routes: Route[]) => {
  const handle = async (request: Request, context: Context, method: Route["method"]) => {
    const { path = [] } = await context.params;
    const subPath = path.map((part) => encodeURIComponent(part)).join("/");
    if (!routes.some((route) => route.method === method && route.pattern.test(subPath))) {
      return NextResponse.json({ code: "ENDPOINT_NOT_FOUND", message: "Unknown admin endpoint" }, { status: 404 });
    }
    const query = new URL(request.url).search;
    const target = `${backendPrefix}/${subPath}${query}`;
    if (method === "GET") {
      const session = await requireAdminSession();
      if (session instanceof Response) return session;
      return proxyAdminRequest(target, session);
    }
    const session = await requireAdminMutation(request);
    if (session instanceof Response) return session;
    const body = await readJson(request);
    return proxyAdminRequest(target, session, {
      method,
      headers: forwardMutationHeaders(request),
      body: JSON.stringify(body ?? {}),
    });
  };
  return {
    GET: (request: Request, context: Context) => handle(request, context, "GET"),
    PUT: (request: Request, context: Context) => handle(request, context, "PUT"),
    POST: (request: Request, context: Context) => handle(request, context, "POST"),
  };
};

const GAME = "(default|greedy|greedy-classic|lucky-77|teen-patti)";
export const HOUSE_PROFIT_ROUTES: Route[] = [
  { method: "GET", pattern: /^overview$/ },
  { method: "GET", pattern: /^live$/ },
  { method: "GET", pattern: /^balance$/ },
  { method: "GET", pattern: /^balance\/history$/ },
  { method: "PUT", pattern: /^balance$/ },
  { method: "PUT", pattern: /^balance\/players\/[^/]{1,200}\/small-wins$/ },
  { method: "POST", pattern: /^config\/apply-approved$/ },
  { method: "GET", pattern: new RegExp(`^config/${GAME}$`) },
  { method: "GET", pattern: new RegExp(`^config/${GAME}/history$`) },
  { method: "PUT", pattern: new RegExp(`^config/${GAME}$`) },
  { method: "POST", pattern: new RegExp(`^config/${GAME}/restore$`) },
  { method: "GET", pattern: /^plans$/ },
  { method: "POST", pattern: /^plans\/(preview|start|stop-all)$/ },
  { method: "POST", pattern: /^plans\/[A-Za-z0-9_-]{1,64}\/stop$/ },
];
export const BOT_POLICY_ROUTES: Route[] = [
  { method: "GET", pattern: new RegExp(`^${GAME}$`) },
  { method: "GET", pattern: new RegExp(`^${GAME}/history$`) },
  { method: "PUT", pattern: new RegExp(`^${GAME}$`) },
];
export const PLAYER_RISK_ROUTES: Route[] = [
  { method: "GET", pattern: /^[^/]{1,200}$/ },
  { method: "POST", pattern: /^[^/]{1,200}\/reset$/ },
];

/** "Let this player win back N coins" targets. */
export const WIN_TARGET_ROUTES: Route[] = [
  { method: "GET", pattern: /^list$/ },
  { method: "GET", pattern: /^user\/[^/]{1,200}$/ },
  { method: "POST", pattern: /^create$/ },
  { method: "POST", pattern: /^[A-Za-z0-9_-]{1,64}\/cancel$/ },
];

/** Super-admin data purge: preview first, then execute. */
export const DATA_PURGE_ROUTES: Route[] = [{ method: "POST", pattern: /^(preview|execute)$/ }];

/** Game operations endpoints shared by every game (rounds, alerts, audit, availability, cancel). */
export const GAME_OPS_ROUTES: Route[] = [
  { method: "GET", pattern: /^overview$/ },
  { method: "GET", pattern: /^health$/ },
  { method: "GET", pattern: /^metrics$/ },
  { method: "GET", pattern: /^alerts$/ },
  { method: "POST", pattern: /^alerts\/[A-Za-z0-9]{1,64}\/(acknowledge|resolve)$/ },
  { method: "GET", pattern: /^audit-logs$/ },
  { method: "GET", pattern: /^rounds$/ },
  { method: "GET", pattern: /^rounds\/[A-Za-z0-9]{1,64}(\/(bets|result-verification))?$/ },
  { method: "GET", pattern: /^users\/[^/]{1,200}$/ },
  { method: "POST", pattern: /^availability$/ },
  { method: "POST", pattern: /^cancel-current-round$/ },
];

/** Special rounds (Greedy Salad/Pizza, Monk Wheel FRUITS/JACKPOT). */
const SPECIAL_GAME = "(greedy|greedy-classic)";
export const SPECIAL_ROUND_ROUTES: Route[] = [
  { method: "GET", pattern: /^global$/ },
  { method: "PUT", pattern: /^global$/ },
  { method: "GET", pattern: new RegExp(`^${SPECIAL_GAME}$`) },
  { method: "GET", pattern: new RegExp(`^${SPECIAL_GAME}/history$`) },
  { method: "POST", pattern: new RegExp(`^${SPECIAL_GAME}/preview$`) },
  { method: "PUT", pattern: new RegExp(`^${SPECIAL_GAME}$`) },
  { method: "POST", pattern: new RegExp(`^${SPECIAL_GAME}/trigger$`) },
];
