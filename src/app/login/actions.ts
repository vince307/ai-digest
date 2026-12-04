"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  confirmLoginLink,
  requestLinkForAddress,
  requestLoginLink,
  safeNextPath,
  type LinkResult,
} from "../../core/portal/login";
import { demoCookieName, guestCookieName, readSessionConfig, sessionCookieName } from "../../core/portal/config";

// `stale` never comes from the server: the client sets it when the action is no longer known (a deploy happened).
export type RequestState = { result: LinkResult | "stale" } | null;
export type ConfirmState = { reason: "invalid" | "not_configured" | "busy" | "stale" } | null;

const field = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

// A login action: the session does not exist yet, so there is nothing to re-check.
export async function requestLink(_prev: RequestState, data: FormData): Promise<RequestState> {
  const next = field(data, "next");
  const address = field(data, "address");
  // An empty or whitespace-only field is the owner's door, byte-for-byte as before the guest door existed (FR-029).
  if (address.trim() === "") return { result: await requestLoginLink(process.env, { next }) };
  // Any typed address gets the same instant reply whoever it belongs to; the work (store lookup, mail) runs after the
  // response, so neither the answer nor its timing tells an address from a stranger.
  after(() => requestLinkForAddress(process.env, { next, address }));
  return { result: "sent" };
}

// A login action: consumes the one-time token, sets the cookie and goes to a validated same-site path.
export async function confirmLogin(_prev: ConfirmState, data: FormData): Promise<ConfirmState> {
  const result = confirmLoginLink(process.env, field(data, "token"));
  if (!result.ok) return { reason: result.reason };
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) return { reason: "not_configured" };
  const secure = cfg.config.secureCookie;
  const name =
    result.role === "owner"
      ? sessionCookieName(secure)
      : result.role === "guest"
        ? guestCookieName(secure)
        : demoCookieName(secure);
  (await cookies()).set(name, result.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: cfg.config.secureCookie,
    path: "/",
    maxAge: result.maxAgeSeconds,
  });
  const next = safeNextPath(field(data, "next"));
  // A guest has no dashboard: the default target is the item list, so the address bar reads what they see. A demo visitor lands on the read-only dashboard.
  redirect(result.role === "guest" && next === "/" ? "/items" : next);
}
