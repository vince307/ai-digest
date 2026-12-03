// Risk: newsletter-signup door (S-07 phase 2) — a logged-out visitor reaches exactly the `newsletterOpen` pairs (six since S-08 newsletter-delivery: `GET|HEAD /api/newsletter/unsubscribe`); every
// other method and every neighbour keeps the gate, and the open ones answer fixed words. Project `anon`. Nothing here
// writes: no valid sign-up is sent (the browser proof of the whole flow is phase 6), an unknown token creates no store.
import { expect, test } from "./support/test";

const JSON_HEADERS = { "content-type": "application/json" };

test("newsletter-door: the two mailed-link pages open with no-store and no-referrer, neighbours stay gated", async ({
  request,
}) => {
  for (const path of ["/newsletter/confirm?token=abc", "/newsletter/unsubscribe?state=done"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toMatch(/private/);
    expect(res.headers()["cache-control"]).toMatch(/no-store/);
    expect(res.headers()["referrer-policy"]).toBe("no-referrer");
  }
  for (const path of ["/newsletter", "/newsletter/confirm/x", "/newsletter/confirmx"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(307);
    expect(res.headers()["location"]).toMatch(/\/login/);
  }
  expect((await request.post("/newsletter/confirm", { maxRedirects: 0 })).status()).toBe(307);
});

test("newsletter-door: other methods and neighbouring API paths answer 401, a wrong GET opens no data", async ({
  request,
}) => {
  for (const [method, path] of [
    ["PUT", "/api/newsletter/subscribe"],
    ["GET", "/api/newsletter/subscribe"],
    ["DELETE", "/api/newsletter/confirm"],
    ["PUT", "/api/newsletter/unsubscribe"],
    ["POST", "/api/newsletter/other"],
  ] as const) {
    const res = await request.fetch(path, { method, maxRedirects: 0 });
    expect(res.status(), `${method} ${path}`).toBe(401);
  }
  // Next canonicalises the trailing slash with a 308 before the proxy; it never answers data.
  const slash = await request.post("/api/newsletter/subscribe/", { maxRedirects: 0 });
  expect([308, 401]).toContain(slash.status());
});

test("newsletter-door: the sign-up refuses a foreign origin, a missing one and a bad body, with no-store", async ({
  request,
  baseURL,
}) => {
  const body = JSON.stringify({ email: "zzdoor-1@reader.invalid", consent: true, website: "" });
  const foreign = await request.post("/api/newsletter/subscribe", {
    headers: { ...JSON_HEADERS, origin: "https://evil.invalid" },
    data: body,
  });
  expect(foreign.status()).toBe(403);
  expect(foreign.headers()["cache-control"]).toMatch(/no-store/);
  expect((await request.post("/api/newsletter/subscribe", { headers: JSON_HEADERS, data: body })).status()).toBe(403);
  const bad = await request.post("/api/newsletter/subscribe", {
    headers: { ...JSON_HEADERS, origin: baseURL! },
    data: JSON.stringify({ email: "zzdoor-1@reader.invalid", consent: false }),
  });
  expect(bad.status()).toBe(400);
  const wrongType = await request.post("/api/newsletter/subscribe", {
    headers: { "content-type": "text/plain", origin: baseURL! },
    data: "x",
  });
  expect(wrongType.status()).toBe(415);
});

test("newsletter-door: confirm and unsubscribe answer a relative 303 whatever the token, with Origin null accepted", async ({
  request,
}) => {
  for (const kind of ["confirm", "unsubscribe"] as const) {
    const res = await request.post(`/api/newsletter/${kind}`, {
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "null" },
      data: "token=zz-unknown-token",
      maxRedirects: 0,
    });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toBe(
      kind === "confirm" ? "/newsletter/confirm?state=invalid" : "/newsletter/unsubscribe?state=done",
    );
    expect(res.headers()["cache-control"]).toMatch(/no-store/);
    const foreign = await request.post(`/api/newsletter/${kind}`, {
      headers: { "content-type": "application/x-www-form-urlencoded", origin: "https://evil.invalid" },
      data: "token=zz-unknown-token",
      maxRedirects: 0,
    });
    expect(foreign.status()).toBe(403);
  }
});

test("newsletter-door: GET /api/newsletter/unsubscribe is open and redirects to the confirm page without mutating", async ({
  request,
}) => {
  const res = await request.get("/api/newsletter/unsubscribe?token=zz-unknown-token", { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers()["location"]).toBe("/newsletter/unsubscribe?token=zz-unknown-token");
  expect(res.headers()["cache-control"]).toMatch(/no-store/);
  expect(res.headers()["referrer-policy"]).toBe("no-referrer");
  const bare = await request.get("/api/newsletter/unsubscribe", { maxRedirects: 0 });
  expect(bare.headers()["location"]).toBe("/newsletter/unsubscribe");
});
