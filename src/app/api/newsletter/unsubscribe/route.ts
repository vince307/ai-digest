import { connection } from "next/server";
import { handleDoor } from "../../../../core/newsletter/door";

// The mailed page's native form POST (`POST` only; the proxy opens exactly this pair): answers a relative 303.
export async function POST(request: Request): Promise<Response> {
  await connection();
  return handleDoor("unsubscribe", request);
}
