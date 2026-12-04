import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDemoDbs, consumeToken, openDemoWriter, requestLink } from "@/core/db/demo";
import { clearReadOnlyHandles } from "@/core/db/read-only";

vi.mock("./actions", () => {
  const noop = async () => null;
  return {
    inviteGuestAction: noop,
    reinviteGuestAction: noop,
    disableGuestAction: noop,
    enableGuestAction: noop,
    removeGuestAction: noop,
    removeDemoContactAction: noop,
  };
});
const { contactsProps, guestsProps } = await import("./guests-props");
const { GuestsView } = await import("./guests-view");

const LEAD = "lead@firma.test";
const NOW = new Date("2026-12-05T10:00:00.000Z");
let root: string;
let env: Record<string, string | undefined>;

function enter(address: string, at: Date) {
  const db = openDemoWriter(env);
  const r = requestLink(db, address, at);
  if (!r.ok) throw new Error("seed");
  consumeToken(db, r.token, at);
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "demo-contacts-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeDemoDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("contactsProps", () => {
  it("lists only contacts that entered, newest entry first", () => {
    enter("old@firma.test", new Date(NOW.getTime() - 3 * 86_400_000));
    enter(LEAD, new Date(NOW.getTime() - 3_600_000));
    requestLink(openDemoWriter(env), "never@firma.test", NOW); // asked for a link, never entered
    const props = contactsProps(env, "owner");
    expect(props?.state).toBe("ok");
    if (props?.state === "ok") {
      expect(props.rows.map((r) => r.address)).toEqual([LEAD, "old@firma.test"]);
      expect(props.rows[0]).toMatchObject({ entries: 1 });
      expect(props.rows[0]!.firstEntry).toMatch(/^pierwsze wejście /);
    }
  });

  it("an absent store is an empty list, never created", () => {
    expect(contactsProps(env, "owner")).toEqual({ state: "ok", rows: [] });
    expect(contactsProps(env)).toEqual({ state: "ok", rows: [] });
  });

  it("the demo variant carries no contact: null props, and a seeded address is nowhere in the serialised demo page", () => {
    enter(LEAD, NOW);
    expect(JSON.stringify(contactsProps(env, "owner"))).toContain(LEAD);
    expect(contactsProps(env, "demo")).toBeNull();
    expect(contactsProps(env, "guest")).toBeNull();
    const list = guestsProps(env, NOW, "demo");
    const html = renderToStaticMarkup(
      createElement(GuestsView, { list, contacts: contactsProps(env, "demo"), readOnly: true }),
    );
    expect(JSON.stringify(list) + html).not.toContain(LEAD);
    expect(html).not.toContain("Kontakty demo");
  });

  it("the owner page renders the section with the address and its removal", () => {
    enter(LEAD, NOW);
    const html = renderToStaticMarkup(
      createElement(GuestsView, { list: guestsProps(env, NOW, "owner"), contacts: contactsProps(env, "owner") }),
    );
    expect(html).toContain("Kontakty demo");
    expect(html).toContain(LEAD);
    expect(html).toContain("Usuń");
  });
});
