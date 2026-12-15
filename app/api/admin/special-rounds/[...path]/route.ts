import { SPECIAL_ROUND_ROUTES, scopedAdminProxy } from "@/lib/admin-bff-scoped";

export const { GET, PUT, POST } = scopedAdminProxy("/admin/games/special-rounds", SPECIAL_ROUND_ROUTES);
