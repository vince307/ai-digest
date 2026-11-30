import { connection } from "next/server";
import { handleTesterRequest } from "../../../core/tester/door";

// The logged-out tester request (`POST` only; the proxy opens exactly this pair). All rules live in `core/tester/door.ts`.
// The send is synchronous (no store), so there is no `after()` here.
export async function POST(request: Request): Promise<Response> {
  await connection();
  return handleTesterRequest(request);
}
