import { DATA_PURGE_ROUTES, scopedAdminProxy } from "@/lib/admin-bff-scoped";

export const { POST } = scopedAdminProxy("/admin/games/data-purge", DATA_PURGE_ROUTES);
