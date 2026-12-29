"use client";

import type { AdminError, AdminPagedResult } from "@/types/admin";
import { adminErrorInfo, resolveAdminErrorCode, type AdminErrorInfo } from "@/lib/admin-errors-bn";

function csrfToken() {
  if (typeof document === "undefined") return "";
  return document.cookie.split("; ").find((item) => item.startsWith("admin_csrf="))?.split("=")[1] || "";
}

export class AdminRequestError extends Error {
  /** Stable code from the backend (or NETWORK_ERROR / BACKEND_UNAVAILABLE …). */
  public readonly code: string;
  /** Plain-Bangla explanation of what happened and what to do next. */
  public readonly info: AdminErrorInfo;
  /** Original (English) backend message, for support and logs. */
  public readonly rawMessage: string;

  constructor(
    rawMessage: string,
    public readonly requestId?: string,
    public readonly errors?: string[],
    options: { code?: string; status?: number; fields?: Record<string, string[]> } = {},
  ) {
    const code = resolveAdminErrorCode(options.code, options.status);
    const info = adminErrorInfo(code);
    // message is shown by existing toasts/error views, so make it Bangla.
    super(`${info.title} — ${info.next}`);
    this.name = "AdminRequestError";
    this.code = code;
    this.info = info;
    this.rawMessage = rawMessage;
    this.status = options.status;
    this.fields = options.fields;
  }

  public readonly status?: number;
  public readonly fields?: Record<string, string[]>;
}

async function adminResponse<T>(path: string, init: RequestInit = {}) {
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    if (!isForm) headers.set("Content-Type", "application/json");
    headers.set("X-CSRF-Token", csrfToken());
    if (!headers.has("Idempotency-Key")) headers.set("Idempotency-Key", crypto.randomUUID());
    if (!headers.has("X-Request-Id")) headers.set("X-Request-Id", crypto.randomUUID());
  }
  let response: Response;
  try {
    response = await fetch(`/api/admin${path}`, {
      ...init,
      credentials: "include",
      cache: "no-store",
      headers,
    });
  } catch (error) {
    throw new AdminRequestError(error instanceof Error ? error.message : "Network error", undefined, undefined, { code: "NETWORK_ERROR", status: 0 });
  }
  const body = (await response.json().catch(() => null)) as ({ data?: T; meta?: { page?: number; limit?: number; total?: number } } & AdminError) | null;
  const requestId = body?.request_id || response.headers.get("x-request-id") || undefined;
  if (!response.ok) {
    throw new AdminRequestError(body?.message || `Admin request failed (${response.status})`, requestId, body?.errors, {
      code: body?.code ?? (body === null ? "BAD_BACKEND_RESPONSE" : undefined),
      status: response.status,
      fields: body?.fields,
    });
  }
  return { body, requestId };
}

export async function adminFetch<T>(path: string, init: RequestInit = {}) {
  const { body } = await adminResponse<T>(path, init);
  return (body && "data" in body ? body.data : body) as T;
}

export async function adminFetchPaged<T>(path: string): Promise<AdminPagedResult<T>> {
  const { body } = await adminResponse<T[]>(path);
  return {
    data: body?.data || [],
    meta: {
      page: Number(body?.meta?.page || 1),
      limit: Number(body?.meta?.limit || 20),
      total: Number(body?.meta?.total || 0),
    },
  };
}

export const adminClient = {
  session: () => adminFetch<import("@/types/admin").AdminSession>("/session"),
  runtime: () => adminFetch<import("@/types/admin").AdminRuntime>("/greedy/runtime"),
  configs: () => adminFetch<import("@/types/admin").AdminConfigVersion[]>("/greedy/configs"),
  createConfig: (payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch("/greedy/configs", { method: "POST", body: JSON.stringify(payload) }),
  config: (id: string) => adminFetch<import("@/types/admin").AdminConfigVersion>(`/greedy/configs/${id}`),
  updateConfig: (id: string, payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch(`/greedy/configs/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  cloneConfig: (id: string) => adminFetch<import("@/types/admin").AdminConfigVersion>(`/greedy/configs/${id}/clone`, { method: "POST" }),
  validateConfig: (payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch<import("@/lib/admin-config-validation").ConfigValidationPreview>("/greedy/configs/validate", { method: "POST", body: JSON.stringify(payload) }),
  publish: (id: string) => adminFetch(`/greedy/configs/${id}/publish`, { method: "POST" }),
  publishApproved: (approvalId: string) => adminFetch("/greedy/configs/publish-approved", { method: "POST", body: JSON.stringify({ approval_id: approvalId }) }),
  resume: () => adminFetch("/greedy/resume", { method: "POST" }),
  pause: () => adminFetch("/greedy/pause", { method: "POST" }),
  cancel: (reason: string, approvalId?: string) => adminFetch<{ status?: string; approval_id?: string; round_id?: string; exposure?: string; expires_at?: string }>("/greedy/cancel-current-round", { method: "POST", body: JSON.stringify({ reason, ...(approvalId ? { approval_id: approvalId } : {}) }) }),
  adjustWallet: (payload: import("@/types/admin").WalletAdjustmentInput) => adminFetch<import("@/types/admin").WalletAdjustmentResult>("/wallets/adjust", { method: "POST", body: JSON.stringify(payload) }),
  wallets: (query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminWalletSearchItem>(`/wallets${query}`),
  overview: () => adminFetch("/greedy/overview"),
  health: () => adminFetch("/greedy/health"),
  metrics: (query = "") => adminFetch(`/greedy/metrics${query}`),
  rounds: (query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminRoundSummary>(`/greedy/rounds${query}`),
  round: (id: string) => adminFetch<import("@/types/admin").AdminRoundDetail>(`/greedy/rounds/${encodeURIComponent(id)}`),
  roundBets: (id: string, query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminRoundBet>(`/greedy/rounds/${encodeURIComponent(id)}/bets${query}`),
  verifyRound: (id: string) => adminFetch<import("@/types/admin").AdminRoundVerification>(`/greedy/rounds/${encodeURIComponent(id)}/result-verification`),
  player: (id: string) => adminFetch<import("@/types/admin").AdminPlayerSummary>(`/greedy/users/${encodeURIComponent(id)}`),
  auditLogs: (query = "?page=1&limit=50") => adminFetch(`/greedy/audit-logs${query}`),
  auditLogsPaged: (query = "?page=1&limit=50") => adminFetchPaged<import("@/types/admin").AdminAuditLog>(`/greedy/audit-logs${query}`),
  approvals: (query = "?page=1&limit=50") => adminFetch(`/approvals${query}`),
  approvalsPaged: (query = "?page=1&limit=100") => adminFetchPaged<import("@/types/admin").AdminApproval>(`/approvals${query}`),
  approve: (id: string, reason?: string) => adminFetch(`/approvals/${id}/approve`, { method: "POST", body: JSON.stringify({ reason }) }),
  reject: (id: string, reason?: string) => adminFetch(`/approvals/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) }),
  adminUsers: () => adminFetch<import("@/types/admin").AdminUserRecord[]>("/admin-users"),
  createAdminUser: (payload: unknown) => adminFetch("/admin-users", { method: "POST", body: JSON.stringify(payload) }),
  updateAdminUser: (id: string, payload: unknown) => adminFetch(`/admin-users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(payload) }),
  revokeAdminUserSessions: (id: string) => adminFetch(`/admin-users/${encodeURIComponent(id)}/revoke-sessions`, { method: "POST" }),
  resetAdminUserPassword: (id: string, password: string) => adminFetch(`/admin-users/${encodeURIComponent(id)}/reset-password`, { method: "POST", body: JSON.stringify({ password }) }),
  sessions: () => adminFetch<import("@/types/admin").AdminSessionRecord[]>("/auth/sessions"),
  revokeSession: (id: string) => adminFetch(`/auth/sessions/${encodeURIComponent(id)}/revoke`, { method: "POST" }),
  policy: () => adminFetch("/policy"),
  updatePolicy: (payload: unknown) => adminFetch("/policy", { method: "PATCH", body: JSON.stringify(payload) }),
  uploadAsset: (file: File) => { const data = new FormData(); data.append("file", file); return adminFetch<import("@/types/admin").AdminAsset>("/greedy/assets", { method: "POST", body: data }); },
  assets: () => adminFetch<import("@/types/admin").AdminAsset[]>("/greedy/assets"),
  alerts: (query = "?page=1&limit=50") => adminFetch(`/greedy/alerts${query}`),
  acknowledgeAlert: (id: string) => adminFetch(`/greedy/alerts/${encodeURIComponent(id)}/acknowledge`, { method: "POST" }),
  resolveAlert: (id: string) => adminFetch(`/greedy/alerts/${encodeURIComponent(id)}/resolve`, { method: "POST" }),
  setAvailability: (status: "active" | "maintenance" | "disabled") => adminFetch("/greedy/availability", { method: "POST", body: JSON.stringify({ status }) }),
  greedyClassic: {
    runtime: () => adminFetch<import("@/types/admin").AdminRuntime>("/greedy-classic/runtime"),
    configs: () => adminFetch<import("@/types/admin").AdminConfigVersion[]>("/greedy-classic/configs"),
    createConfig: (payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch("/greedy-classic/configs", { method: "POST", body: JSON.stringify(payload) }),
    config: (id: string) => adminFetch<import("@/types/admin").AdminConfigVersion>(`/greedy-classic/configs/${id}`),
    updateConfig: (id: string, payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch(`/greedy-classic/configs/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    cloneConfig: (id: string) => adminFetch<import("@/types/admin").AdminConfigVersion>(`/greedy-classic/configs/${id}/clone`, { method: "POST" }),
    validateConfig: (payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch<import("@/lib/admin-config-validation").ConfigValidationPreview>("/greedy-classic/configs/validate", { method: "POST", body: JSON.stringify(payload) }),
    publish: (id: string) => adminFetch(`/greedy-classic/configs/${id}/publish`, { method: "POST" }),
    publishApproved: (approvalId: string) => adminFetch("/greedy-classic/configs/publish-approved", { method: "POST", body: JSON.stringify({ approval_id: approvalId }) }),
    resume: () => adminFetch("/greedy-classic/resume", { method: "POST" }),
    pause: () => adminFetch("/greedy-classic/pause", { method: "POST" }),
    cancel: (reason: string, approvalId?: string) => adminFetch<{ status?: string; approval_id?: string; round_id?: string; exposure?: string; expires_at?: string }>("/greedy-classic/cancel-current-round", { method: "POST", body: JSON.stringify({ reason, ...(approvalId ? { approval_id: approvalId } : {}) }) }),
    overview: () => adminFetch("/greedy-classic/overview"),
    health: () => adminFetch("/greedy-classic/health"),
    metrics: (query = "") => adminFetch(`/greedy-classic/metrics${query}`),
    rounds: (query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminRoundSummary>(`/greedy-classic/rounds${query}`),
    round: (id: string) => adminFetch<import("@/types/admin").AdminRoundDetail>(`/greedy-classic/rounds/${encodeURIComponent(id)}`),
    roundBets: (id: string, query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminRoundBet>(`/greedy-classic/rounds/${encodeURIComponent(id)}/bets${query}`),
    verifyRound: (id: string) => adminFetch<import("@/types/admin").AdminRoundVerification>(`/greedy-classic/rounds/${encodeURIComponent(id)}/result-verification`),
    player: (id: string) => adminFetch<import("@/types/admin").AdminPlayerSummary>(`/greedy-classic/users/${encodeURIComponent(id)}`),
    auditLogs: (query = "?page=1&limit=50") => adminFetch(`/greedy-classic/audit-logs${query}`),
    auditLogsPaged: (query = "?page=1&limit=50") => adminFetchPaged<import("@/types/admin").AdminAuditLog>(`/greedy-classic/audit-logs${query}`),
    uploadAsset: (file: File) => { const data = new FormData(); data.append("file", file); return adminFetch<import("@/types/admin").AdminAsset>("/greedy-classic/assets", { method: "POST", body: data }); },
    assets: () => adminFetch<import("@/types/admin").AdminAsset[]>("/greedy-classic/assets"),
    alerts: (query = "?page=1&limit=50") => adminFetch(`/greedy-classic/alerts${query}`),
    acknowledgeAlert: (id: string) => adminFetch(`/greedy-classic/alerts/${encodeURIComponent(id)}/acknowledge`, { method: "POST" }),
    resolveAlert: (id: string) => adminFetch(`/greedy-classic/alerts/${encodeURIComponent(id)}/resolve`, { method: "POST" }),
    setAvailability: (status: "active" | "maintenance" | "disabled") => adminFetch("/greedy-classic/availability", { method: "POST", body: JSON.stringify({ status }) }),
  },
  lucky77: {
    runtime: () => adminFetch<import("@/types/admin").AdminRuntime>("/lucky-77/runtime"),
    configs: () => adminFetch<import("@/types/admin").AdminConfigVersion[]>("/lucky-77/configs"),
    createConfig: (payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch("/lucky-77/configs", { method: "POST", body: JSON.stringify(payload) }),
    config: (id: string) => adminFetch<import("@/types/admin").AdminConfigVersion>(`/lucky-77/configs/${id}`),
    updateConfig: (id: string, payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch(`/lucky-77/configs/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    cloneConfig: (id: string) => adminFetch<import("@/types/admin").AdminConfigVersion>(`/lucky-77/configs/${id}/clone`, { method: "POST" }),
    validateConfig: (payload: import("@/types/admin").CreateAdminConfigInput) => adminFetch<import("@/lib/admin-config-validation").ConfigValidationPreview>("/lucky-77/configs/validate", { method: "POST", body: JSON.stringify(payload) }),
    publish: (id: string) => adminFetch(`/lucky-77/configs/${id}/publish`, { method: "POST" }),
    publishApproved: (approvalId: string) => adminFetch("/lucky-77/configs/publish-approved", { method: "POST", body: JSON.stringify({ approval_id: approvalId }) }),
    resume: () => adminFetch("/lucky-77/resume", { method: "POST" }),
    pause: () => adminFetch("/lucky-77/pause", { method: "POST" }),
    uploadAsset: (file: File) => { const data = new FormData(); data.append("file", file); return adminFetch<import("@/types/admin").AdminAsset>("/lucky-77/assets", { method: "POST", body: data }); },
    assets: () => adminFetch<import("@/types/admin").AdminAsset[]>("/lucky-77/assets"),
  },
  teenPatti: {
    runtime: () =>
      adminFetch<import("@/types/admin").AdminRuntime>("/teen-patti/runtime"),
    configs: () =>
      adminFetch<import("@/types/admin").TeenPattiAdminConfigVersion[]>(
        "/teen-patti/configs",
      ),
    createConfig: (payload: import("@/types/admin").CreateTeenPattiAdminConfigInput) =>
      adminFetch("/teen-patti/configs", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    config: (id: string) =>
      adminFetch<import("@/types/admin").TeenPattiAdminConfigVersion>(
        `/teen-patti/configs/${id}`,
      ),
    updateConfig: (
      id: string,
      payload: import("@/types/admin").CreateTeenPattiAdminConfigInput,
    ) =>
      adminFetch(`/teen-patti/configs/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    cloneConfig: (id: string) =>
      adminFetch<import("@/types/admin").TeenPattiAdminConfigVersion>(
        `/teen-patti/configs/${id}/clone`,
        { method: "POST" },
      ),
    validateConfig: (
      payload: import("@/types/admin").CreateTeenPattiAdminConfigInput,
    ) =>
      adminFetch<import("@/types/admin").TeenPattiConfigValidationPreview>(
        "/teen-patti/configs/validate",
        { method: "POST", body: JSON.stringify(payload) },
      ),
    publish: (id: string) =>
      adminFetch(`/teen-patti/configs/${id}/publish`, { method: "POST" }),
    publishApproved: (approvalId: string) =>
      adminFetch("/teen-patti/configs/publish-approved", {
        method: "POST",
        body: JSON.stringify({ approval_id: approvalId }),
      }),
    resume: () => adminFetch("/teen-patti/resume", { method: "POST" }),
    pause: () => adminFetch("/teen-patti/pause", { method: "POST" }),
    uploadAsset: (file: File) => {
      const data = new FormData();
      data.append("file", file);
      return adminFetch<import("@/types/admin").AdminAsset>(
        "/teen-patti/assets",
        { method: "POST", body: data },
      );
    },
  },
  platformApps: () =>
    adminFetch<import("@/types/admin").PlatformAppRecord[]>("/platform-apps"),
  platformApp: (id: string) =>
    adminFetch<import("@/types/admin").PlatformAppRecord>(
      `/platform-apps/${encodeURIComponent(id)}`,
    ),
  createPlatformApp: (payload: import("@/types/admin").CreatePlatformAppInput) =>
    adminFetch<import("@/types/admin").PlatformAppRecord>("/platform-apps", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePlatformApp: (
    id: string,
    payload: import("@/types/admin").UpdatePlatformAppInput,
  ) =>
    adminFetch<import("@/types/admin").PlatformAppRecord>(
      `/platform-apps/${encodeURIComponent(id)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
    ),
  deletePlatformApp: (id: string) =>
    adminFetch(`/platform-apps/${encodeURIComponent(id)}`, { method: "DELETE" }),
  regeneratePlatformAppSigningSecret: (id: string) =>
    adminFetch<import("@/types/admin").PlatformAppRecord>(
      `/platform-apps/${encodeURIComponent(id)}/regenerate-signing-secret`,
      { method: "POST" },
    ),
  testPlatformAppWallet: (id: string, testUserId?: string) =>
    adminFetch<{
      overall_status: "SUCCESS" | "WARNING" | "FAILED";
      duration_ms: number;
      tests: Array<{
        name: string;
        endpoint: string;
        passed: boolean;
        status_code?: number;
        message: string;
        latency_ms: number;
      }>;
    }>(`/platform-apps/${encodeURIComponent(id)}/test-wallet`, {
      method: "POST",
      body: JSON.stringify({ test_user_id: testUserId }),
    }),
  generatePlatformAppLaunchUrl: (
    id: string,
    options?: { game?: string; user_id?: string; username?: string },
  ) =>
    adminFetch<{
      launch_url: string;
      token: string;
      app_key: string;
      game: string;
    }>(`/platform-apps/${encodeURIComponent(id)}/generate-launch-url`, {
      method: "POST",
      body: JSON.stringify(options || {}),
    }),
  platformUsers: (query = "?page=1&limit=20") =>
    adminFetchPaged<import("@/types/admin").PlatformUserRecord>(`/platform-users${query}`),
  platformUser: (id: string) =>
    adminFetch<import("@/types/admin").PlatformUserRecord>(
      `/platform-users/${encodeURIComponent(id)}`,
    ),
  platformUserLedger: (id: string, query = "?page=1&limit=50") =>
    adminFetchPaged<import("@/types/admin").PlatformUserLedgerEntry>(
      `/platform-users/${encodeURIComponent(id)}/ledger${query}`,
    ),
  platformUserApps: () =>
    adminFetch<import("@/types/admin").PlatformAppFilterOption[]>("/platform-users/apps"),
  analyticsOverview: (query = "") =>
    adminFetch<import("@/types/admin").AnalyticsOverview>(`/analytics/overview${query}`),
  analyticsUsers: (query = "?page=1&limit=20") =>
    adminFetchPaged<import("@/types/admin").AnalyticsUserRow>(`/analytics/users${query}`),
  analyticsUserDetail: (userId: string, query = "") =>
    adminFetch<import("@/types/admin").AnalyticsUserDetail>(
      `/analytics/users/${encodeURIComponent(userId)}${query}`,
    ),
  /** Operations endpoints that every game exposes under /api/admin/<slug>/… */
  gameOps: (slug: import("@/types/admin").GameSlug) => ({
    rounds: (query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminRoundSummary>(`/${slug}/rounds${query}`),
    roundBets: (id: string, query = "?page=1&limit=50") => adminFetchPaged<import("@/types/admin").AdminRoundBet>(`/${slug}/rounds/${encodeURIComponent(id)}/bets${query}`),
    alerts: (query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminOpsAlert>(`/${slug}/alerts${query}`),
    acknowledgeAlert: (id: string) => adminFetch(`/${slug}/alerts/${encodeURIComponent(id)}/acknowledge`, { method: "POST" }),
    resolveAlert: (id: string) => adminFetch(`/${slug}/alerts/${encodeURIComponent(id)}/resolve`, { method: "POST" }),
    auditLogs: (query = "?page=1&limit=20") => adminFetchPaged<import("@/types/admin").AdminAuditLog>(`/${slug}/audit-logs${query}`),
    setAvailability: (status: "active" | "paused" | "maintenance" | "disabled") => adminFetch(`/${slug}/availability`, { method: "POST", body: JSON.stringify({ status }) }),
    cancelCurrentRound: (reason: string, approvalId?: string) =>
      adminFetch<{ status?: string; approval_id?: string; round_id?: string; exposure?: string; expires_at?: string }>(`/${slug}/cancel-current-round`, { method: "POST", body: JSON.stringify({ reason, ...(approvalId ? { approval_id: approvalId } : {}) }) }),
    player: (userId: string) => adminFetch<import("@/types/admin").AdminPlayerSummary>(`/${slug}/users/${encodeURIComponent(userId)}`),
  }),
  winTargets: {
    list: (status: "active" | "all" = "active") => adminFetch<import("@/types/admin").PlayerWinTarget[]>(`/win-targets/list?status=${status}`),
    forUser: (userId: string) => adminFetch<import("@/types/admin").PlayerWinTarget[]>(`/win-targets/user/${encodeURIComponent(userId)}`),
    create: (payload: { user_id: string; target_coins: string; game_code: import("@/types/admin").WinTargetGame; win_chance_pct: number; reason: string }) =>
      adminFetch<{ id: string }>("/win-targets/create", { method: "POST", body: JSON.stringify(payload) }),
    cancel: (id: string) => adminFetch<{ id: string }>(`/win-targets/${encodeURIComponent(id)}/cancel`, { method: "POST", body: "{}" }),
  },
  dataPurge: {
    preview: (kind: import("@/types/admin").DataPurgeKind, id: string) =>
      adminFetch<import("@/types/admin").DataPurgePreview>("/data-purge/preview", { method: "POST", body: JSON.stringify({ kind, id }) }),
    execute: (payload: { kind: import("@/types/admin").DataPurgeKind; id: string; mode: import("@/types/admin").DataPurgeMode; reason: string }) =>
      adminFetch<import("@/types/admin").DataPurgeResult>("/data-purge/execute", { method: "POST", body: JSON.stringify(payload) }),
  },
  houseProfit: {
    overview: (period: import("@/types/admin").HouseProfitPeriod = "daily") =>
      adminFetch<import("@/types/admin").HouseProfitOverview>(`/house-profit/overview?period=${encodeURIComponent(period)}`),
    live: () => adminFetch<import("@/types/admin").HouseProfitLive>("/house-profit/live"),
    config: (gameCode: string) =>
      adminFetch<import("@/types/admin").HouseProfitConfig>(`/house-profit/config/${encodeURIComponent(gameCode)}`),
    history: (gameCode: string) =>
      adminFetch<import("@/types/admin").HouseProfitHistoryEntry[]>(`/house-profit/config/${encodeURIComponent(gameCode)}/history`),
    /** Submits a change for a second admin's approval. */
    requestUpdate: (gameCode: string, payload: { config?: Partial<import("@/types/admin").HouseProfitSettings>; reset_to_default?: boolean; reason: string }) =>
      adminFetch<import("@/types/admin").HouseProfitChangeResult>(`/house-profit/config/${encodeURIComponent(gameCode)}`, { method: "PUT", body: JSON.stringify(payload) }),
    applyApproved: (approvalId: string) =>
      adminFetch<import("@/types/admin").HouseProfitConfig>("/house-profit/config/apply-approved", { method: "POST", body: JSON.stringify({ approval_id: approvalId }) }),
    requestRestore: (gameCode: string, auditLogId: string, reason: string) =>
      adminFetch<import("@/types/admin").HouseProfitChangeResult>(`/house-profit/config/${encodeURIComponent(gameCode)}/restore`, { method: "POST", body: JSON.stringify({ audit_log_id: auditLogId, reason }) }),
  },
  specialRounds: {
    /** One on/off switch for special rounds in every game. */
    globalSwitch: () => adminFetch<import("@/types/admin").SpecialRoundGlobalSwitch>("/special-rounds/global"),
    setGlobalSwitch: (payload: { enabled: boolean; reason: string }) =>
      adminFetch<import("@/types/admin").SpecialRoundGlobalSwitch>("/special-rounds/global", { method: "PUT", body: JSON.stringify(payload) }),
    overview: (game: import("@/types/admin").SpecialRoundGame) =>
      adminFetch<import("@/types/admin").SpecialRoundOverview>(`/special-rounds/${encodeURIComponent(game)}`),
    history: (game: import("@/types/admin").SpecialRoundGame) =>
      adminFetch<import("@/types/admin").HouseProfitHistoryEntry[]>(`/special-rounds/${encodeURIComponent(game)}/history`),
    /** Shows the effect of new settings; saves nothing. */
    preview: (game: import("@/types/admin").SpecialRoundGame, types: import("@/types/admin").SpecialRoundTypeInput[]) =>
      adminFetch<import("@/types/admin").SpecialRoundPreview>(`/special-rounds/${encodeURIComponent(game)}/preview`, { method: "POST", body: JSON.stringify({ types }) }),
    update: (game: import("@/types/admin").SpecialRoundGame, payload: { types: import("@/types/admin").SpecialRoundTypeInput[]; max_real_players?: number; max_specials_per_day?: number; reason: string }) =>
      adminFetch<import("@/types/admin").SpecialRoundOverview>(`/special-rounds/${encodeURIComponent(game)}`, { method: "PUT", body: JSON.stringify(payload) }),
    /** Demo/staging only (super admins): the next round becomes this special. */
    trigger: (game: import("@/types/admin").SpecialRoundGame, payload: { special_type: string; reason: string }) =>
      adminFetch<{ id: string; special_type: string; created_at: string }>(`/special-rounds/${encodeURIComponent(game)}/trigger`, { method: "POST", body: JSON.stringify(payload) }),
  },
  houseBalance: {
    dashboard: () => adminFetch<import("@/types/admin").HouseBalanceDashboard>("/house-profit/balance"),
    update: (payload: { config: Partial<import("@/types/admin").HouseBalanceSettings>; reason: string }) =>
      adminFetch<{ config: import("@/types/admin").HouseBalanceSettings; updated_at: string | null }>("/house-profit/balance", { method: "PUT", body: JSON.stringify(payload) }),
    setPlayerSmallWinsOnly: (userId: string, payload: { small_wins_only: boolean; reason?: string }) =>
      adminFetch<{ user_id: string; small_wins_only: boolean }>(`/house-profit/balance/players/${encodeURIComponent(userId)}/small-wins`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
  },
  outcomePlans: {
    list: () => adminFetch<import("@/types/admin").OutcomePlanList>("/house-profit/plans"),
    /** Checks a plan and lists reminders; saves nothing. */
    preview: (payload: import("@/types/admin").OutcomePlanRequest) =>
      adminFetch<import("@/types/admin").OutcomePlanPreview>("/house-profit/plans/preview", { method: "POST", body: JSON.stringify(payload) }),
    start: (payload: import("@/types/admin").OutcomePlanRequest & { fingerprint: string; reason: string; confirm_total_budget: string | null }) =>
      adminFetch<import("@/types/admin").OutcomePlanList>("/house-profit/plans/start", { method: "POST", body: JSON.stringify(payload) }),
    stop: (id: string, reason: string) =>
      adminFetch<import("@/types/admin").OutcomePlanList>(`/house-profit/plans/${encodeURIComponent(id)}/stop`, { method: "POST", body: JSON.stringify({ reason }) }),
    stopAll: (reason: string) =>
      adminFetch<import("@/types/admin").OutcomePlanList>("/house-profit/plans/stop-all", { method: "POST", body: JSON.stringify({ reason }) }),
  },
  botPolicy: {
    get: (gameCode: string) => adminFetch<import("@/types/admin").BotPolicyConfig>(`/bot-policy/${encodeURIComponent(gameCode)}`),
    history: (gameCode: string) => adminFetch<import("@/types/admin").HouseProfitHistoryEntry[]>(`/bot-policy/${encodeURIComponent(gameCode)}/history`),
    update: (gameCode: string, payload: { policy?: Partial<import("@/types/admin").BotPolicySettings>; reset_to_default?: boolean; reason: string }) =>
      adminFetch<import("@/types/admin").BotPolicyConfig>(`/bot-policy/${encodeURIComponent(gameCode)}`, { method: "PUT", body: JSON.stringify(payload) }),
  },
  playerRisk: {
    get: (userId: string) => adminFetch<import("@/types/admin").PlayerRiskState>(`/player-risk/${encodeURIComponent(userId)}`),
    reset: (userId: string, payload: { reset_cooling?: boolean; reset_win_streak?: boolean; reset_jackpot_lock?: boolean; reset_lifetime_net?: boolean; reason: string }) =>
      adminFetch<import("@/types/admin").PlayerRiskState>(`/player-risk/${encodeURIComponent(userId)}/reset`, { method: "POST", body: JSON.stringify(payload) }),
  },
};
