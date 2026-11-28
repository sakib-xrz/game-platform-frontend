import { WIN_TARGET_ROUTES, scopedAdminProxy } from "@/lib/admin-bff-scoped";

export const { GET, POST } = scopedAdminProxy("/admin/games/win-targets", WIN_TARGET_ROUTES);
