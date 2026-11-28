import { BOT_POLICY_ROUTES, scopedAdminProxy } from "@/lib/admin-bff-scoped";

export const { GET, PUT, POST } = scopedAdminProxy("/admin/games/bot-policy", BOT_POLICY_ROUTES);
