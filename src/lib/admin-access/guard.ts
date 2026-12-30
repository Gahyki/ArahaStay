import type { AdminGuard, AdminPrincipal } from "@gahyki/thehotel/admin";

type Env = Readonly<Record<string, string | undefined>>;

const LOCAL_ADMIN: AdminPrincipal = { id: "local-admin", displayName: "Local admin" };
const LOOPBACK = new Set(["127.0.0.1", "::1"]);

/**
 * Local staff access until real authentication exists. Allows a request only when all of these hold:
 * ADMIN_LOCAL_ACCESS=1; VERCEL unset (Vercel sets it on deployments); the server was started on a loopback
 * address (HOST=127.0.0.1 or ::1); and the Host header names that loopback server and its PORT, which also
 * defeats DNS rebinding. requireAdmin has already refused cross-site requests (Sec-Fetch-Site).
 */
export function localAdminGuard(env: Env): AdminGuard {
  return ({ headers }) => {
    if (env.ADMIN_LOCAL_ACCESS !== "1" || env.VERCEL) return null;
    if (!LOOPBACK.has(env.HOST ?? "")) return null;
    const port = env.PORT || "3000";
    const host = (headers.get("host") ?? "").toLowerCase();
    return [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(host) ? LOCAL_ADMIN : null;
  };
}

// The one seam where real authentication plugs in later: replace this guard, and keep it refusing by default.
// Admin pages, Server Actions and the /api/hotel/admin routes all go through it.
export const adminGuard: AdminGuard = (context) => localAdminGuard(process.env)(context);
