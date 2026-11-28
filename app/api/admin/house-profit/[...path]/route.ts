import { HOUSE_PROFIT_ROUTES, scopedAdminProxy } from "@/lib/admin-bff-scoped";

export const { GET, PUT, POST } = scopedAdminProxy("/admin/games/house-profit", HOUSE_PROFIT_ROUTES);
