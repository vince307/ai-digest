// The one landing needle: the header's login link is read by the gate smoke, the image smoke and the ops status word. A markup change must fail here, not in a production verify.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LandingHeader } from "../src/app/landing/landing-header";

const NEEDLE = '<a class="login" href="/login"><span>Zaloguj</span>';

describe("landing needle", () => {
  it("is what LandingHeader renders", () => {
    expect(renderToStaticMarkup(createElement(LandingHeader))).toContain(NEEDLE);
  });

  // image-smoke.sh carries it inside a single-quoted JavaScript block, with the quotes escaped.
  it.each([
    ["scripts/portal-local.sh", NEEDLE],
    ["scripts/image-smoke.sh", NEEDLE.replaceAll('"', '\\"')],
    ["deploy/ops/ad-ops-root", NEEDLE],
    ["deploy/systemd/ai-digest-run.sh", NEEDLE],
  ])("is read by %s", (file, literal) => {
    expect(readFileSync(file, "utf8")).toContain(literal);
  });

  // prod-verify.sh `ships_landing` decides by these two source literals whether a failing `portal_landing` word is the
  // image's (exit 1, rollback) or a pre-landing sha's (notice). A reformat that drops either one would quietly turn a
  // real landing regression into a notice, so the HEAD sources must still carry both.
  it.each([
    ["src/app/landing/landing-header.tsx", 'className="login" href="/login"'],
    ["src/proxy.ts", "private, no-store"],
  ])("%s still carries the literal ships_landing greps for", (file, literal) => {
    expect(readFileSync("scripts/prod-verify.sh", "utf8")).toContain(literal);
    expect(readFileSync(file, "utf8")).toContain(literal);
  });
});
