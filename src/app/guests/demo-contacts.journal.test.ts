import { beforeEach, describe, expect, it, vi } from "vitest";

// OB-436: a busy or faulty demo store under „Kontakty demo” leaves one journal line, never an address.
const list = vi.hoisted(() => vi.fn());
vi.mock("../../core/demo/operations", () => ({ listDemoContacts: list }));
vi.mock("./actions", () => ({}));
const { contactsProps } = await import("./guests-props");

let lines: string[];
const log = () => ({ logError: (l: string) => lines.push(l) });

beforeEach(() => {
  lines = [];
  list.mockReset();
});

describe("contactsProps journal line", () => {
  it.each(["busy", "unavailable"] as const)("owner + %s: the state and one demo_db=%s line", (state) => {
    list.mockReturnValue({ state, contacts: [] });
    expect(contactsProps({}, "owner", log())).toEqual({ state });
    expect(lines).toEqual([`portal: demo_db=${state}`]);
  });

  it.each(["ok", "absent"] as const)("owner + %s: no line", (state) => {
    list.mockReturnValue({ state, contacts: [] });
    expect(contactsProps({}, "owner", log())?.state).toBe("ok");
    expect(lines).toEqual([]);
  });

  it.each(["demo", "guest"] as const)("%s: null, no read, no line", (role) => {
    expect(contactsProps({}, role, log())).toBeNull();
    expect(list).not.toHaveBeenCalled();
    expect(lines).toEqual([]);
  });
});
