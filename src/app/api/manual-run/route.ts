import { connection } from "next/server";
import { toWire } from "../../dashboard/manual-wire";
import { readManualStatus } from "../../../core/manual/status";
import { routeSession } from "../../session";

// Session first, like every portal route (the proxy gate answers 401 to an anonymous /api request before this runs).
// GET only: any other method is answered 405 by Next.
export async function GET(): Promise<Response> {
  await connection();
  const session = await routeSession("owner");
  if (session instanceof Response) return session;
  return Response.json(toWire(readManualStatus(process.env, new Date())), {
    headers: { "cache-control": "no-store" },
  });
}
