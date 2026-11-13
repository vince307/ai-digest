"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { endSession } from "../core/portal/login";
import { requireSession } from "./session";

export async function logout(): Promise<void> {
  const session = await requireSession();
  endSession(process.env, session.value);
  // A browser ignores an update of a `__Host-` cookie that lacks `secure` and `path: "/"`, so the deletion repeats them.
  (await cookies()).set(session.name, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: session.secure,
    path: "/",
    maxAge: 0,
  });
  redirect("/login");
}
