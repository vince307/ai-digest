import { after, connection } from "next/server";
import { handleSubscribe } from "../../../../core/newsletter/door";

// The logged-out sign-up (`POST` only; the proxy opens exactly this pair). All rules live in `core/newsletter/door.ts`.
export async function POST(request: Request): Promise<Response> {
  await connection();
  return handleSubscribe(request, { schedule: (task) => after(task) });
}
