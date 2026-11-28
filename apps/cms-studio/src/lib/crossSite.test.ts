import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "../proxy";

// Regression (EGM scan 2026-11-28): a cookie-authenticated write from another site was answered 401
// "Unauthorized" (looks like a logged-out user). It is now refused with an explicit 403 in one place.
const req = (method: string, headers: Record<string, string>, path = "/api/sections") =>
  new NextRequest(`https://studio.example${path}`, { method, headers: { host: "studio.example", ...headers } });

describe("proxy: cross-site writes", () => {
  it("refuses a cookie write from another origin with 403", async () => {
    const res = proxy(req("POST", { cookie: "cc_token=x", origin: "https://evil.example", "content-type": "application/json" }));
    expect(res?.status).toBe(403);
    expect((await res!.json()).error).toMatch(/another site/);
  });
  it("refuses a cookie write that isn't declared JSON", () => {
    expect(proxy(req("POST", { cookie: "cc_token=x", origin: "https://studio.example", "content-type": "text/plain" }))?.status).toBe(403);
  });
  // Regression (EGM review of this fix): AccountMenu signs out with a body-less POST and no JSON header;
  // the proxy blocked it, so the session cookie was never cleared. The logout route checks origin itself.
  it("never blocks sign-out", () => {
    expect(proxy(req("POST", { cookie: "cc_token=x", origin: "https://studio.example" }, "/api/auth/logout"))).toBeUndefined();
  });

  it("lets same-origin JSON writes, reads, bearer calls and anonymous calls through to the route", () => {
    expect(proxy(req("POST", { cookie: "cc_token=x", origin: "https://studio.example", "content-type": "application/json" }))).toBeUndefined();
    expect(proxy(req("GET", { cookie: "cc_token=x", origin: "https://evil.example" }))).toBeUndefined();
    expect(proxy(req("POST", { authorization: "Bearer t", origin: "https://evil.example" }))).toBeUndefined();
    expect(proxy(req("POST", { origin: "https://evil.example" }))).toBeUndefined();
  });
});
