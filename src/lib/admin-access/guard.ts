import type { AdminGuard, AdminPrincipal } from "@gahyki/thehotel/admin";

type Env = Readonly<Record<string, string | undefined>>;

const LOCAL_ADMIN: AdminPrincipal = { id: "local-admin", displayName: "Local admin" };

/**
 * Local staff access until real authentication exists. Allows a request only when all of these hold:
 * ADMIN_LOCAL_ACCESS=1; VERCEL unset (Vercel sets it on deployments); the server was started with -H 127.0.0.1 (the
 * npm scripts' default); and the Host header names a loopback host with that PORT, which also defeats DNS rebinding.
 * requireAdmin has already refused cross-site requests (Sec-Fetch-Site).
 *
 * The bound address comes from Next, not from HOST, which .env can set whatever -H was: when the server starts
 * listening, Next sets PORT to its port and __NEXT_PRIVATE_ORIGIN to http://<-H>:<port>. Every other -H stays closed:
 * none (every interface), 0.0.0.0 and localhost read localhost, and :: (every interface) reads [::1]. An ssh -L
 * tunnel must forward the same port number (ssh -L 3000:127.0.0.1:3000), as the browser's Host header carries it.
 */
export function localAdminGuard(env: Env): AdminGuard {
  return ({ headers }) => {
    const port = env.PORT;
    if (env.ADMIN_LOCAL_ACCESS !== "1" || env.VERCEL || !port) return null;
    if (env.__NEXT_PRIVATE_ORIGIN !== `http://127.0.0.1:${port}`) return null;
    const host = (headers.get("host") ?? "").toLowerCase();
    return [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(host) ? LOCAL_ADMIN : null;
  };
}

// The one seam where real authentication plugs in later: replace this guard, and keep it refusing by default.
// Admin pages, Server Actions and the /api/hotel/admin routes all go through it.
export const adminGuard: AdminGuard = (context) => localAdminGuard(process.env)(context);
