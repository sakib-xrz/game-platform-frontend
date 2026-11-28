import type { AdminRole } from "@/types/admin";

export const ADMIN_PERMISSIONS = [
  "admin.manage",
  "approval.read",
  "approval.decide",
  "audit.read",
  "dashboard.read",
  "game.read",
  "game.config.draft.create",
  "game.config.publish",
  "game.runtime.control",
  "house_profit.manage",
  "round.read",
  "round.cancel",
  "wallet.read",
  "wallet.adjust.create",
  "wallet.adjust.approve",
  "asset.manage",
  "ops.read",
  "ops.alert.manage",
  "platform.app.read",
  "platform.app.manage",
  "platform.user.read",
  "data.purge",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

const GAME_OPERATOR_PERMISSIONS = [
  "dashboard.read",
  "approval.read",
  "approval.decide",
  "game.read",
  "game.config.draft.create",
  "game.config.publish",
  "game.runtime.control",
  "house_profit.manage",
  "round.read",
  "round.cancel",
  "asset.manage",
  "ops.read",
  "ops.alert.manage",
] as const satisfies readonly AdminPermission[];

const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  dev_super_admin: ADMIN_PERMISSIONS,
  // Super admins can do everything a dev super admin can.
  super_admin: ADMIN_PERMISSIONS,
  game_operator: GAME_OPERATOR_PERMISSIONS,
  finance_operator: [
    "approval.read",
    "approval.decide",
    "game.read",
    "round.read",
    "wallet.read",
    "wallet.adjust.create",
    "wallet.adjust.approve",
    "platform.user.read",
    "ops.read",
  ],
  support: ["game.read", "round.read", "wallet.read", "platform.user.read"],
  auditor: [
    "dashboard.read",
    "approval.read",
    "game.read",
    "round.read",
    "wallet.read",
    "platform.user.read",
    "audit.read",
    "ops.read",
  ],
};

export function hasAdminPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canManageGames(role: AdminRole): boolean {
  return hasAdminPermission(role, "game.config.draft.create");
}

export const ASSIGNABLE_ROLES: Record<AdminRole, AdminRole[]> = {
  dev_super_admin: [
    "dev_super_admin",
    "super_admin",
    "game_operator",
    "finance_operator",
    "support",
    "auditor",
  ],
  super_admin: ["game_operator"],
  game_operator: [],
  finance_operator: [],
  support: [],
  auditor: [],
};

const ROLE_LABELS_BN: Record<AdminRole, string> = {
  dev_super_admin: "ডেভ সুপার অ্যাডমিন",
  super_admin: "সুপার অ্যাডমিন",
  game_operator: "গেম অপারেটর",
  finance_operator: "ফাইন্যান্স অপারেটর",
  support: "সাপোর্ট",
  auditor: "অডিটর",
};

export function roleLabel(role: AdminRole): string {
  return ROLE_LABELS_BN[role] ?? role.replaceAll("_", " ");
}

/** Super admins act immediately: no second-admin approval (mirrors the backend). */
export function isApprovalExempt(role?: AdminRole | null): boolean {
  return role === "dev_super_admin" || role === "super_admin";
}

/** Game and profit/loss changes apply immediately for super admins and game operators (mirrors the backend). */
export function isGameApprovalExempt(role?: AdminRole | null): boolean {
  return isApprovalExempt(role) || role === "game_operator";
}

/** Every permission the role holds, as a quick lookup for hiding UI the admin cannot use. */
export function permissionsFor(role: AdminRole): Record<AdminPermission, boolean> {
  return Object.fromEntries(ADMIN_PERMISSIONS.map((permission) => [permission, hasAdminPermission(role, permission)])) as Record<AdminPermission, boolean>;
}
