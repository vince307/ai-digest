import { connection } from "next/server";
import { checkReadiness } from "../../../../core/portal/readiness";

// Loopback only (Caddy answers 404 for /api/health*). `connection()` keeps the answer per request, never prerendered.
export async function GET(request: Request) {
  await connection();
  const smtp = new URL(request.url).searchParams.get("smtp") === "1";
  const { ready, lines } = await checkReadiness(process.env, { smtp });
  return new Response(`${lines.join("\n")}\n`, {
    status: ready ? 200 : 503,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
