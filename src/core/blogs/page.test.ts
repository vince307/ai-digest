import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPageText, fetchPostText } from "./page";

const page = (name: string) => readFileSync(new URL(`./recordings/${name}`, import.meta.url), "utf8");

describe("extractPageText", () => {
  it("returns the article text with paragraph breaks and without chrome", () => {
    const text = extractPageText(page("page-article.html"));
    expect(text).not.toBeNull();
    expect(text).toContain("Neutral article sentence a0");
    expect(text).toContain("Neutral article sentence g4");
    expect(text).toContain("\n\n");
    expect(text).not.toContain("tracking");
    expect(text).not.toContain("Subscribe to the newsletter");
  });

  it("returns the truncated text of a paywalled page", () => {
    const text = extractPageText(page("page-paywall.html"));
    expect(text).toContain("Neutral article sentence p0");
    expect(text).not.toContain("Neutral article sentence a0");
    expect(text!.length).toBeLessThan(400);
  });

  it("returns null for a page with no article", () => {
    expect(extractPageText(page("page-empty.html"))).toBeNull();
  });
});

describe("fetchPostText", () => {
  const answer = (res: () => Response | Promise<Response>) => (async () => res()) as unknown as typeof fetch;

  it("returns the extracted text on 200", async () => {
    const r = await fetchPostText(answer(() => new Response(page("page-article.html"))), "https://x.example/p");
    expect(r).toMatchObject({ text: expect.stringContaining("Neutral article sentence a0") });
  });

  it("names the cause of each failure", async () => {
    expect(await fetchPostText(answer(() => new Response("", { status: 503 })), "https://x.example/p")).toEqual({
      failure: "page answered HTTP 503",
    });
    const big = await fetchPostText(answer(() => new Response("x".repeat(2 * 1024 * 1024 + 10))), "https://x.example/p");
    expect(big).toEqual({ failure: "page larger than 2 MiB" });
    const boom = await fetchPostText(
      answer(() => {
        throw new TypeError("fetch failed");
      }),
      "https://x.example/p",
    );
    expect(boom).toMatchObject({ failure: expect.stringMatching(/^page request failed/) });
    expect(await fetchPostText(answer(() => new Response(page("page-empty.html"))), "https://x.example/p")).toEqual({
      failure: "no article found in page",
    });
  });
});
