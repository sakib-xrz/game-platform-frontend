import { GAME_OPS_ROUTES, scopedAdminProxy } from "@/lib/admin-bff-scoped";

// Operations endpoints without a dedicated route file (rounds, alerts, audit, availability, cancel …).
export const { GET, PUT, POST } = scopedAdminProxy("/admin/games/lucky-77", GAME_OPS_ROUTES);
