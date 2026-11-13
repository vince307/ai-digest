import { Suspense } from "react";
import { safeNextPath } from "../../../core/portal/login";
import { ConfirmForm } from "./confirm-form";

async function VerifyWithParams({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; next?: string | string[] }>;
}) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  return <ConfirmForm token={token ?? ""} next={safeNextPath(next)} />;
}

export default function VerifyPage({ searchParams }: PageProps<"/login/verify">) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <Suspense fallback={null}>
        <VerifyWithParams searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
