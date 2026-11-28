import { PLAYER_RISK_ROUTES, scopedAdminProxy } from "@/lib/admin-bff-scoped";

export const { GET, PUT, POST } = scopedAdminProxy("/admin/games/player-risk", PLAYER_RISK_ROUTES);
