import type { AdminGuard } from "@gahyki/thehotel/admin";

// The one seam where real authentication plugs in later. Fail-closed until the admin section lands.
export const adminGuard: AdminGuard = () => null;
