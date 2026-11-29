import type { Metadata } from "next";
import { Suspense } from "react";
import { NewsletterPage } from "../newsletter-page";

// Public, data-free, never indexed. The proxy adds `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`.
export const metadata: Metadata = { title: "AI Digest — newsletter", robots: { index: false, follow: false } };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function WithParams({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; state?: string | string[] }>;
}) {
  const params = await searchParams;
  return <NewsletterPage kind="unsubscribe" token={first(params.token)} state={first(params.state)} />;
}

export default function Page({ searchParams }: PageProps<"/newsletter/unsubscribe">) {
  return (
    <Suspense fallback={null}>
      <WithParams searchParams={searchParams} />
    </Suspense>
  );
}
