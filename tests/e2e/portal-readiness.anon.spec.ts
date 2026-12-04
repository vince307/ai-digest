// Risk 7 (portal-readiness): the loopback readiness answer tells an operator what a login needs right now,
// without a session and without any value. Project `anon`. SMTP is the test sink (see playwright.config.ts).
import { expect, test } from "./support/test";

const FORBIDDEN = ["e2e-pass", "e2e-user", "owner@e2e.invalid"];

test("risk-7 portal-readiness: without a session it answers 200 with the fixed lines and smtp skipped", async ({
  request,
  baseURL,
}) => {
  const res = await request.get("/api/health/ready");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("no-store");
  const body = await res.text();
  expect(body.split("\n")).toEqual(["ready=yes", "config=ok", "db=ok version=1/1", "smtp=skipped", expect.stringMatching(/^engine_db=ok version=(\d+)\/\1$/), expect.stringMatching(/^runs_db=ok version=(\d+)\/\1$/), expect.stringMatching(/^chat_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^share_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^usage_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^settings_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^plan_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^guests_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^newsletter_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^editions_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^demo_db=(absent|ok version=\d+\/\d+)$/), expect.stringMatching(/^chat=fake bin=(found|missing)$/), "sources_channels=disabled", "demo=enabled", ""]);
  for (const v of [...FORBIDDEN, baseURL!]) expect(body).not.toContain(v);
});

test("risk-7 portal-readiness: ?smtp=1 verifies the transport against the sink and still carries no value", async ({
  request,
  baseURL,
}) => {
  const res = await request.get("/api/health/ready?smtp=1");
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body.split("\n")[3]).toBe("smtp=ok");
  for (const v of [...FORBIDDEN, baseURL!]) expect(body).not.toContain(v);
});
