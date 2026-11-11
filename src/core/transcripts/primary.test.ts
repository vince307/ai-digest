import { ageGatePlayer, classicTimedtext } from "./doc-shaped-samples";
import { fetchPrimary } from "./primary";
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

  it("the real 3-level proxy chain keeps 'fetch failed: Request was cancelled.' and names the proxy status (T-4)", async () => {
    const abort = Object.assign(new Error("Proxy response (407) !== 200 when HTTP Tunneling"), { code: "UND_ERR_ABORTED" });
    const boom = (async () => {
      throw new TypeError("fetch failed", { cause: Object.assign(new DOMException("Request was cancelled.", "AbortError"), { cause: abort }) });
    }) as typeof fetch;
    const res = await probePrimary(EN, deps(boom));
    expect(res.result).toBe("error");
    expect(res.detail).toContain("fetch failed: Request was cancelled.");
    expect(res.detail).toContain("proxy:");
    expect(res.detail).toContain("407");
  });

  it("a timeout names the path that hung and the limit (T-7)", async () => {
    const hang = ((_: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
      })) as typeof fetch;
    const res = await probePrimary(EN, deps(hang, 50));
    expect(res.detail).toContain("/youtubei/v1/player");
    expect(res.detail).toContain("50 ms");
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

describe("fetchPrimary", () => {
  type Track = { languageCode: string; kind?: string };
  /** A router that records every library call (player POSTs) and the timedtext URLs, answering by `lang=`. */
  function session(opts: { tracks: Track[]; player?: Handler; body?: (lang: string) => string; defaultCaption?: number }) {
    const ok = playerBody({ status: "OK", tracks: opts.tracks, defaultCaption: opts.defaultCaption });
    const urls: string[] = [];
    const fetchFn = router({
      player: opts.player ?? (() => jsonResponse(ok)),
      watch: () => htmlResponse(watchPage(ok)),
      timedtext: () => {
        throw new Error("replaced below");
      },
    });
    const wrapped = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/api/timedtext")) {
        urls.push(url);
        const lang = new URL(url).searchParams.get("lang") ?? "?";
        return xml(opts.body ? opts.body(lang) : `<timedtext format="3"><body><p t="28519" d="1000">text-${lang}</p></body></timedtext>`);
      }
      return fetchFn(input, init);
    }) as typeof fetch;
    return { fetchFn: wrapped, urls };
  }

  it("recorded pl auto captions -> ok, srv3 offsets in ms, language and track kind from the track", async () => {
    const res = await fetchPrimary(
      { id: PL.id, audioLanguage: "pl" },
      deps(router({ player: () => jsonResponse(playerPl), timedtext: () => xml(timedtext(PL.id)) })),
    );
    expect(res.status).toBe("ok");
    expect(res.mechanism).toBe("primary");
    expect(res.language).toBe("pl");
    expect(res.trackKind).toBe("asr");
    expect(res.text!.split("\n")[0]).toMatch(/^\[00:28\] /);
    expect(res.chars).toBe(res.text!.length);
  });

  it("a classic <text start> body is read in seconds", async () => {
    const s = session({ tracks: [{ languageCode: "pl" }], body: () => classicTimedtext() });
    const res = await fetchPrimary({ id: "sampleVid_1", audioLanguage: null }, deps(s.fetchFn));
    expect(res.text).toBe("[00:28] Pierwsza linia\n[1:01:11] Druga & ostatnia");
  });

  it("unknown audio language, en listed first and an asr pl track -> two calls, the pl text", async () => {
    const s = session({ tracks: [{ languageCode: "en" }, { languageCode: "pl", kind: "asr" }] });
    const res = await fetchPrimary({ id: "sampleVid_1", audioLanguage: null }, deps(s.fetchFn));
    expect(s.urls.length).toBe(2);
    expect(res.text).toContain("text-pl");
    expect(res.language).toBe("pl");
    expect(res.trackKind).toBe("asr");
  });

  it("known en-US with pl first and en second -> the second call asks for lang en", async () => {
    const s = session({ tracks: [{ languageCode: "pl" }, { languageCode: "en" }] });
    const res = await fetchPrimary({ id: "sampleVid_1", audioLanguage: "en-US" }, deps(s.fetchFn));
    expect(s.urls.length).toBe(2);
    expect(s.urls[0]).toContain("lang=pl");
    expect(s.urls[1]).toContain("lang=en");
    expect(res.language).toBe("en");
    expect(res.trackKind).toBe("manual");
  });

  it("the preferred track listed first -> one call", async () => {
    const s = session({ tracks: [{ languageCode: "pl" }, { languageCode: "en" }] });
    const res = await fetchPrimary({ id: "sampleVid_1", audioLanguage: "pl" }, deps(s.fetchFn));
    expect(s.urls.length).toBe(1);
    expect(res.language).toBe("pl");
  });

  it("InnerTube failing, tracks only in the inline watch-page player response -> still picked, kind read", async () => {
    const s = session({
      tracks: [{ languageCode: "pl" }, { languageCode: "en", kind: "asr" }],
      player: () => jsonResponse({}, 500),
    });
    const res = await fetchPrimary({ id: "sampleVid_1", audioLanguage: null }, deps(s.fetchFn));
    expect(s.urls.length).toBe(2);
    expect(res.text).toContain("text-en");
    expect(res.trackKind).toBe("asr");
    expect(res.detail).toBe("innertube 500; path=watch");
  });

  it("auto-dubbed video, unknown audio language, every track asr -> the default audio track's caption (en), not the first (bn)", async () => {
    const tracks = ["bn", "nl", "en", "fr"].map((languageCode) => ({ languageCode, kind: "asr" }));
    const s = session({ tracks, defaultCaption: 2 });
    const res = await fetchPrimary({ id: "sampleVid_1", audioLanguage: null }, deps(s.fetchFn));
    expect(s.urls.length).toBe(2);
    expect(s.urls[1]).toContain("lang=en");
    expect(res.text).toContain("text-en");
    expect(res.language).toBe("en");
    expect(res.trackKind).toBe("asr");
  });

  it("auto-dubbed video with InnerTube failing -> the default audio track read from the inline watch-page player", async () => {
    const tracks = ["bn", "nl", "en"].map((languageCode) => ({ languageCode, kind: "asr" }));
    const s = session({ tracks, defaultCaption: 2, player: () => jsonResponse({}, 500) });
    const res = await fetchPrimary({ id: "sampleVid_1", audioLanguage: null }, deps(s.fetchFn));
    expect(res.text).toContain("text-en");
    expect(res.language).toBe("en");
  });

  it("an age-gate playability reason -> age_restricted, not blocked", async () => {
    const gate = ageGatePlayer();
    const res = await fetchPrimary(
      { id: "sampleVid_1", audioLanguage: null },
      deps(router({ player: () => jsonResponse(gate), watch: () => htmlResponse(watchPage(gate)) })),
    );
    expect(res.status).toBe("age_restricted");
  });

  it("the bot wall -> blocked; no tracks -> no_captions; gone -> unavailable; transport -> error", async () => {
    const run = (r: Parameters<typeof router>[0]) => fetchPrimary({ id: "sampleVid_1", audioLanguage: null }, deps(router(r)));
    const gone = playerBody({ status: "ERROR", reason: "This video is unavailable" });
    const none = playerBody({ status: "OK", tracks: [] });
    expect(
      (await run({ player: () => jsonResponse(loginRequiredPlayer()), watch: () => htmlResponse(watchPage(loginRequiredPlayer())) })).status,
    ).toBe("blocked");
    expect((await run({ player: () => jsonResponse(none), watch: () => htmlResponse(watchPage(none)) })).status).toBe("no_captions");
    expect((await run({ player: () => jsonResponse(gone), watch: () => htmlResponse(watchPage(gone)) })).status).toBe("unavailable");
    const boom = (async () => {
      throw new TypeError("fetch failed", { cause: { code: "ECONNREFUSED" } });
    }) as typeof fetch;
    const failed = await fetchPrimary({ id: "sampleVid_1", audioLanguage: null }, deps(boom));
    expect(failed.status).toBe("error");
    expect(failed.detail).toBe("fetch failed: ECONNREFUSED");
  });
});
