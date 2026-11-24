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
  ])("is read by %s", (file, literal) => {
    expect(readFileSync(file, "utf8")).toContain(literal);
  });
});
