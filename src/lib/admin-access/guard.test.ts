import { requireAdmin } from "@gahyki/thehotel/admin";
import { describe, expect, it } from "vitest";
import { localAdminGuard } from "./guard";

// What Next sets once `next start -H 127.0.0.1 -p 4861` listens.
const OPEN = { ADMIN_LOCAL_ACCESS: "1", PORT: "4861", __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:4861" };
const headers = (values: Record<string, string>) => new Headers(values);
const allow = (env: Record<string, string | undefined>, values: Record<string, string> = { host: "127.0.0.1:4861" }) =>
  localAdminGuard(env)({ headers: headers(values) });

describe("the local admin guard", () => {
  it("allows a local request when every condition holds", async () => {
    expect(await allow(OPEN)).toEqual({ id: "local-admin", displayName: "Local admin" });
    expect(await allow(OPEN, { host: "localhost:4861" })).not.toBeNull();
    expect(await allow(OPEN, { host: "[::1]:4861" })).not.toBeNull();
  });

  it.each([
    ["ADMIN_LOCAL_ACCESS unset", { ...OPEN, ADMIN_LOCAL_ACCESS: undefined }],
    ["ADMIN_LOCAL_ACCESS=true", { ...OPEN, ADMIN_LOCAL_ACCESS: "true" }],
    ["ADMIN_LOCAL_ACCESS=0", { ...OPEN, ADMIN_LOCAL_ACCESS: "0" }],
    ["VERCEL set", { ...OPEN, VERCEL: "1" }],
    ["PORT unset", { ...OPEN, PORT: undefined }],
    ["no address from Next", { ...OPEN, __NEXT_PRIVATE_ORIGIN: undefined }],
    // Next records localhost without -H, and with -H 0.0.0.0 or -H localhost: it may listen on every interface.
    ["a server on every interface", { ...OPEN, __NEXT_PRIVATE_ORIGIN: "http://localhost:4861" }],
    // -H :: listens on every interface too, and Next records it as [::1].
    ["-H ::", { ...OPEN, __NEXT_PRIVATE_ORIGIN: "http://[::1]:4861" }],
    [
      "the same, with HOST=127.0.0.1 from .env",
      { ...OPEN, HOST: "127.0.0.1", __NEXT_PRIVATE_ORIGIN: "http://localhost:4861" },
    ],
    ["a server on another address", { ...OPEN, __NEXT_PRIVATE_ORIGIN: "http://192.0.2.20:4861" }],
    ["a bound port other than PORT", { ...OPEN, __NEXT_PRIVATE_ORIGIN: "http://127.0.0.1:52011" }],
    ["HTTPS, which Next records with its own scheme", { ...OPEN, __NEXT_PRIVATE_ORIGIN: "https://127.0.0.1:4861" }],
    ["NODE_ENV=development but nothing else", { NODE_ENV: "development" }],
  ])("refuses with %s", async (_name, env) => {
    expect(await allow(env)).toBeNull();
  });

  it.each([
    ["a foreign host (DNS rebinding)", { host: "rebind.example:4861" }],
    ["the right host on another port", { host: "127.0.0.1:4860" }],
    ["no port", { host: "127.0.0.1" }],
    ["no Host header", {}],
    ["another address", { host: "192.0.2.20:4861" }],
    ["a look-alike", { host: "127.0.0.1.example:4861" }],
  ])("refuses %s", async (_name, values) => {
    expect(await allow(OPEN, values)).toBeNull();
  });

  it("is refused for cross-site requests before it runs, by requireAdmin", async () => {
    const guard = localAdminGuard(OPEN);
    const local = { host: "127.0.0.1:4861" };
    await expect(
      requireAdmin(guard, { headers: headers({ ...local, "sec-fetch-site": "cross-site" }) }),
    ).rejects.toMatchObject({
      code: "ADMIN_ACCESS_DENIED",
    });
    await expect(
      requireAdmin(guard, { headers: headers({ ...local, "sec-fetch-site": "same-site" }) }),
    ).rejects.toMatchObject({
      code: "ADMIN_ACCESS_DENIED",
    });
    await expect(
      requireAdmin(guard, { headers: headers({ ...local, "sec-fetch-site": "same-origin" }) }),
    ).resolves.toMatchObject({
      id: "local-admin",
    });
  });

  it("the exported guard reads the process environment at request time", async () => {
    const { adminGuard } = await import("./guard");
    const saved = { ...process.env };
    try {
      Object.assign(process.env, OPEN);
      delete process.env.VERCEL;
      expect(await adminGuard({ headers: headers({ host: "127.0.0.1:4861" }) })).not.toBeNull();
      process.env.ADMIN_LOCAL_ACCESS = "";
      expect(await adminGuard({ headers: headers({ host: "127.0.0.1:4861" }) })).toBeNull();
    } finally {
      process.env = saved;
    }
  });
});
