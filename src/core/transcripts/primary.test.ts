import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  captchaPage,
  consentPage,
  htmlResponse,
  jsonResponse,
  loginRequiredPlayer,
  playerBody,
  watchPage,
} from "./doc-shaped-samples";
import { probePrimary } from "./primary";
import playerEn from "./recordings/player-jNQXAC9IVRw.json";
import playerPl from "./recordings/player-eifcDbiHfFw.json";

const timedtext = (id: string) => readFileSync(new URL(`./recordings/timedtext-${id}.xml`, import.meta.url), "utf8");
const scrubbedChars = (xml: string) => (xml.match(/\[scrubbed\]/g) ?? []).length * "[scrubbed]".length;

type Handler = () => Response | Promise<Response>;
function router(h: { player?: Handler; watch?: Handler; timedtext?: Handler }): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const handler = url.includes("/youtubei/v1/player") ? h.player : url.includes("/watch?") ? h.watch : h.timedtext;
    if (!handler) throw new Error(`unexpected request ${url}`);
    return handler();
  }) as typeof fetch;
}

const deps = (fetchFn: typeof fetch, timeoutMs?: number) => ({ fetch: fetchFn, now: () => 0, timeoutMs });
const PL = { id: "eifcDbiHfFw", lang: "pl" } as const;
const EN = { id: "jNQXAC9IVRw", lang: "en" } as const;
const xml = (body: string) => new Response(body, { status: 200 });

describe("probePrimary on recorded responses", () => {
  it("pl auto captions -> ok with the summed text length", async () => {
    const res = await probePrimary(
      PL,
      deps(router({ player: () => jsonResponse(playerPl), timedtext: () => xml(timedtext(PL.id)) })),
    );
    expect(res.result).toBe("ok");
    expect(res.chars).toBe(scrubbedChars(timedtext(PL.id)));
  });

  it("en manual captions -> ok", async () => {
    const res = await probePrimary(
      EN,
      deps(router({ player: () => jsonResponse(playerEn), timedtext: () => xml(timedtext(EN.id)) })),
    );
    expect(res.result).toBe("ok");
    expect(res.chars).toBe(scrubbedChars(timedtext(EN.id)));
  });
});

describe("probePrimary classification from what the fetch saw", () => {
  it("LOGIN_REQUIRED player then a watch page without tracks -> blocked, not no_captions", async () => {
    const res = await probePrimary(
      EN,
      deps(
        router({
          player: () => jsonResponse(loginRequiredPlayer()),
          watch: () => htmlResponse(watchPage(loginRequiredPlayer())),
        }),
      ),
    );
    expect(res.result).toBe("blocked");
    expect(res.detail).toContain("LOGIN_REQUIRED");
  });

  it("429 on the player call and on the watch page -> blocked", async () => {
    const res = await probePrimary(
      EN,
      deps(router({ player: () => jsonResponse({}, 429), watch: () => htmlResponse("Too Many Requests", { status: 429 }) })),
    );
    expect(res.result).toBe("blocked");
    expect(res.detail).toContain("429");
  });

  it("a g-recaptcha watch page -> blocked", async () => {
    const res = await probePrimary(
      EN,
      deps(router({ player: () => jsonResponse({}, 403), watch: () => htmlResponse(captchaPage()) })),
    );
    expect(res.result).toBe("blocked");
  });

  it("player OK with no tracks -> no_captions flagged suspect", async () => {
    const ok = playerBody({ status: "OK", tracks: [] });
    const res = await probePrimary(
      EN,
      deps(router({ player: () => jsonResponse(ok), watch: () => htmlResponse(watchPage(ok)) })),
    );
    expect(res.result).toBe("no_captions");
    expect(res.detail).toContain("suspect");
  });

  it("tracks only in de while en is requested -> no_captions listing de", async () => {
    const res = await probePrimary(
      EN,
      deps(router({ player: () => jsonResponse(playerBody({ status: "OK", tracks: [{ languageCode: "de" }] })) })),
    );
    expect(res.result).toBe("no_captions");
    expect(res.detail).toContain("de");
  });

  it("an observed ERROR 'This video is unavailable' -> unavailable", async () => {
    const gone = playerBody({ status: "ERROR", reason: "This video is unavailable" });
    const res = await probePrimary(
      EN,
      deps(router({ player: () => jsonResponse(gone), watch: () => htmlResponse(watchPage(gone)) })),
    );
    expect(res.result).toBe("unavailable");
  });

  it("InnerTube OK without tracks, then a consent page without a player response -> error, not unavailable", async () => {
    const res = await probePrimary(
      EN,
      deps(
        router({
          player: () => jsonResponse(playerBody({ status: "OK", tracks: [] })),
          watch: () => htmlResponse(consentPage(), { url: "https://consent.youtube.com/m?continue=x" }),
        }),
      ),
    );
    expect(res.result).toBe("error");
    expect(res.detail).toContain("status=200");
    expect(res.detail).toContain("consent.youtube.com");
  });
});

describe("probePrimary failures of the transport", () => {
  it("a rejecting fetch -> error with a one-line detail of at most 200 chars", async () => {
    const boom = (async () => {
      throw new Error(`socket hang up\n${"x".repeat(400)}`);
    }) as typeof fetch;
    const res = await probePrimary(EN, deps(boom));
    expect(res.result).toBe("error");
    expect(res.detail).toBeDefined();
    expect(res.detail).not.toMatch(/[\r\n]/);
    expect(res.detail!.length).toBeLessThanOrEqual(200);
  });

  it("a fetch that never resolves ends at timeoutMs -> error naming the timeout", async () => {
    const hang = ((_: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
      })) as typeof fetch;
    const res = await probePrimary(EN, deps(hang, 50));
    expect(res.result).toBe("error");
    expect(res.detail).toMatch(/timeout/i);
  });
});

describe("probePrimary transport causes and the path that answered", () => {
  it("a fetch failing with a cause code -> error 'fetch failed: <code>'", async () => {
    const boom = (async () => {
      throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } });
    }) as typeof fetch;
    const res = await probePrimary(EN, deps(boom));
    expect(res.result).toBe("error");
    expect(res.detail).toBe("fetch failed: ECONNREFUSED");
  });

  it("a cause without a code -> its message", async () => {
    const boom = (async () => {
      throw new TypeError("fetch failed", { cause: new Error("Request was cancelled.") });
    }) as typeof fetch;
    const res = await probePrimary(EN, deps(boom));
    expect(res.result).toBe("error");
    expect(res.detail).toBe("fetch failed: Request was cancelled.");
  });

  const okPlayer = playerBody({ status: "OK", tracks: [{ languageCode: "en" }] });
  const viaWatch = (player: Handler) =>
    probePrimary(
      EN,
      deps(router({ player, watch: () => htmlResponse(watchPage(okPlayer)), timedtext: () => xml(timedtext(EN.id)) })),
    );

  it("the watch page answers after an InnerTube LOGIN_REQUIRED -> ok annotated", async () => {
    const res = await viaWatch(() => jsonResponse(loginRequiredPlayer()));
    expect(res.result).toBe("ok");
    expect(res.detail).toBe("innertube LOGIN_REQUIRED; path=watch");
  });

  it("the watch page answers after an InnerTube non-2xx -> ok annotated with the status", async () => {
    const res = await viaWatch(() => jsonResponse({}, 500));
    expect(res.result).toBe("ok");
    expect(res.detail).toBe("innertube 500; path=watch");
  });

  it("the watch page answers after an InnerTube that gave no response -> ok annotated", async () => {
    const res = await viaWatch(() => {
      throw new TypeError("fetch failed");
    });
    expect(res.result).toBe("ok");
    expect(res.detail).toBe("innertube no response; path=watch");
  });

  it("InnerTube success -> ok without detail", async () => {
    const res = await probePrimary(
      EN,
      deps(router({ player: () => jsonResponse(playerEn), timedtext: () => xml(timedtext(EN.id)) })),
    );
    expect(res.result).toBe("ok");
    expect(res.detail).toBeUndefined();
  });
});
