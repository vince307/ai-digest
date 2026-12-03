import { connection } from "next/server";
import { handleDoor, unsubscribeGet } from "../../../../core/newsletter/door";

// `POST`: the mailed page's native form (relative 303) or the RFC 8058 one-click of a mail provider (200, or 503 on a
// busy or failed store so the provider may retry). `GET|HEAD`: a mail client without one-click lands on the confirm page;
// a GET never mutates. The proxy opens exactly these pairs.
export async function POST(request: Request): Promise<Response> {
  await connection();
  return handleDoor("unsubscribe", request);
}

export async function GET(request: Request): Promise<Response> {
  await connection();
  return unsubscribeGet(request);
}
