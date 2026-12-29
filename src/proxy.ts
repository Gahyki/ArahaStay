import { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import { contentSecurityPolicy, createNonce } from "@/lib/security/csp";

const intl = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const nonce = createNonce();
  const policy = contentSecurityPolicy(nonce, { dev: process.env.NODE_ENV === "development" });
  // Next reads the nonce from the request's CSP header and adds it to every script it renders.
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);
  const response = intl(new NextRequest(request, { headers }));
  response.headers.set("content-security-policy", policy);
  return response;
}

export const config = {
  // Pages only: skip API routes, Next internals and files with an extension (photos, icons).
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
