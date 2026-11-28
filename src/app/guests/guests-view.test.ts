import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GuestRow } from "../../core/db/guests";
import { GuestsView } from "./guests-view";
import { guestsProps, toRowProps, type GuestsProps } from "./guests-props";

const render = (list: GuestsProps) => renderToStaticMarkup(createElement(GuestsView, { list }));
const row = (over: Partial<GuestRow>): GuestRow => ({
  id: 1,
  address: "gosc@example.org",
  state: "invited",
  status: "invited",
  invitedAt: "2026-11-20T10:00:00.000Z",
  inviteExpiresAt: "2026-11-27T10:00:00.000Z",
  activatedAt: null,
  lastLoginAt: null,
  disabledAt: null,
  logins: [],
  ...over,
});

describe("guests props", () => {
  it.each([
    ["invited", "zaproszony", ["reinvite", "disable"]],
    ["expired", "wygasło", ["reinvite", "disable"]],
    ["active", "aktywny", ["disable"]],
    ["disabled", "wyłączony", ["enable"]],
  ] as const)("%s shows %s with its actions", (status, word, actions) => {
    const p = toRowProps(row({ status, state: status === "expired" ? "invited" : status }));
    expect(p.word).toBe(word);
    expect(p.actions).toEqual(actions);
  });

  it("an active row carries the activation and last login lines and the history", () => {
    const p = toRowProps(
      row({
        status: "active",
        state: "active",
        activatedAt: "2026-11-21T10:00:00.000Z",
        lastLoginAt: "2026-11-25T08:30:00.000Z",
        logins: ["2026-11-25T08:30:00.000Z"],
      }),
    );
    expect(p.activated).toMatch(/^aktywny od 21 lis/);
    expect(p.lastLogin).toMatch(/^ostatnie logowanie 25 lis/);
    expect(p.logins).toHaveLength(1);
  });

  it("an absent store is an empty list, never unavailable", () => {
    expect(guestsProps({ AI_DIGEST_ROOT: "/nonexistent-guests-root" })).toEqual({ state: "ok", rows: [] });
  });
});

describe("GuestsView", () => {
  it("an empty list says nobody is invited and still shows the form", () => {
    const html = render({ state: "ok", rows: [] });
    expect(html).toContain("Nie zaprosiłeś jeszcze nikogo.");
    expect(html).toContain("Adres gościa");
    expect(html).toContain("Zaproś");
  });

  it("each row shows the address, its status word, its actions and „Usuń”", () => {
    const html = render({
      state: "ok",
      rows: [
        toRowProps(row({ id: 1 })),
        toRowProps(
          row({
            id: 2,
            address: "b@example.org",
            status: "active",
            state: "active",
            logins: ["2026-11-25T08:30:00.000Z"],
          }),
        ),
        toRowProps(row({ id: 3, address: "c@example.org", status: "disabled", state: "disabled" })),
      ],
    });
    for (const text of [
      "gosc@example.org",
      "zaproszony",
      "aktywny",
      "wyłączony",
      "Wyślij ponownie",
      "Wyłącz",
      "Włącz",
      "Usuń",
      "Historia logowań",
    ])
      expect(html).toContain(text);
  });

  it("an unavailable or busy store is the unavailable state, never the empty one", () => {
    for (const state of ["unavailable", "busy"] as const) {
      const html = render({ state });
      expect(html).toContain("Stan jest niedostępny");
      expect(html).not.toContain("Nie zaprosiłeś jeszcze nikogo.");
    }
  });
});
