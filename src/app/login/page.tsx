import { Suspense } from "react";
import { safeNextPath } from "../../core/portal/login";
import { E2eCrashProbe } from "@/components/reading-desk/e2e-crash";
import { LoginForm } from "./login-form";

async function NextField({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const path = safeNextPath(Array.isArray(next) ? next[0] : next);
  return <input type="hidden" name="next" value={path === "/" ? "" : path} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <LoginForm>
        <Suspense fallback={<input type="hidden" name="next" value="" />}>
          <NextField searchParams={searchParams} />
        </Suspense>
      </LoginForm>
      <E2eCrashProbe />
    </main>
  );
}
