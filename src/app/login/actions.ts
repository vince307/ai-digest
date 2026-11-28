"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { confirmLoginLink, requestLoginLink, safeNextPath, type LinkResult } from "../../core/portal/login";
import { readSessionConfig, sessionCookieName } from "../../core/portal/config";

// `stale` never comes from the server: the client sets it when the action is no longer known (a deploy happened).
export type RequestState = { result: LinkResult | "stale" } | null;
export type ConfirmState = { reason: "invalid" | "not_configured" | "busy" | "stale" } | null;

const field = (data: FormData, name: string): string => {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
};

// A login action: the session does not exist yet, so there is nothing to re-check.
export async function requestLink(_prev: RequestState, data: FormData): Promise<RequestState> {
  return { result: await requestLoginLink(process.env, { next: field(data, "next") }) };
}

// A login action: consumes the one-time token, sets the cookie and goes to a validated same-site path.
export async function confirmLogin(_prev: ConfirmState, data: FormData): Promise<ConfirmState> {
  const result = confirmLoginLink(process.env, field(data, "token"));
  if (!result.ok) return { reason: result.reason };
  // Phase 5 sets the guest cookie; until then a guest session token must never land in the owner cookie.
  if (result.role !== "owner") return { reason: "invalid" };
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) return { reason: "not_configured" };
  (await cookies()).set(sessionCookieName(cfg.config.secureCookie), result.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: cfg.config.secureCookie,
    path: "/",
    maxAge: result.maxAgeSeconds,
  });
  redirect(safeNextPath(field(data, "next")));
}
