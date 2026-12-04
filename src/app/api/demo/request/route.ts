import { after, connection } from "next/server";
import { demoDoorStatus, handleDemoRequest } from "../../../../core/demo/door";

// The logged-out demo door (`GET|HEAD|POST`; the proxy opens exactly these pairs). All rules live in `core/demo/door.ts`.
// `GET` reads the switch only (the landing block shows itself from the answer); `POST` mails the link in `after()`.
export async function GET(): Promise<Response> {
  await connection();
  return demoDoorStatus();
}

export async function POST(request: Request): Promise<Response> {
  await connection();
  return handleDemoRequest(request, { schedule: (task) => after(task) });
}
