"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { demoCookieName, guestCookieName, sessionCookieName } from "../core/portal/config";
import { endDemoSession, endGuestSession, endSession } from "../core/portal/login";
import { requireReader } from "./session";

export async function logout(): Promise<void> {
  const { cookie } = await requireReader();
  const jar = await cookies();
  // Whichever of the three cookies the browser holds is ended in its store and cleared, so a leftover of another role never lingers.
  const owner = jar.get(sessionCookieName(cookie.secure))?.value ?? "";
  const guest = jar.get(guestCookieName(cookie.secure))?.value ?? "";
  const demo = jar.get(demoCookieName(cookie.secure))?.value ?? "";
  if (owner !== "") endSession(process.env, owner);
  if (guest !== "") endGuestSession(process.env, guest);
  if (demo !== "") endDemoSession(process.env, demo);
  // A browser ignores an update of a `__Host-` cookie that lacks `secure` and `path: "/"`, so the deletion repeats them.
  for (const [name, value] of [
    [sessionCookieName(cookie.secure), owner],
    [guestCookieName(cookie.secure), guest],
    [demoCookieName(cookie.secure), demo],
  ] as const) {
    if (value === "") continue;
    jar.set(name, "", { httpOnly: true, sameSite: "lax", secure: cookie.secure, path: "/", maxAge: 0 });
  }
  redirect("/login");
}
