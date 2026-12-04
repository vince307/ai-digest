import { describe, expect, it } from "vitest";
import { LANDING_PATH, clientErrorOpen, demoRedirect, demoRequestOpen, guestRedirect, landingRewrite, newsletterOpen, newsletterPage, testerRequestOpen } from "./gate";

describe("landingRewrite", () => {
  it("names the internal landing path", () => {
    expect(LANDING_PATH).toBe("/landing");
  });

  it.each([
    ["GET", "/"],
    ["HEAD", "/"],
  ])("logged-out %s %s gets the landing", (method, pathname) => {
    expect(landingRewrite(pathname, method, false)).toBe(true);
  });

  it.each([
    ["POST", "/"],
    ["PUT", "/"],
    ["OPTIONS", "/"],
    ["get", "/"],
  ])("logged-out %s %s keeps the gate", (method, pathname) => {
    expect(landingRewrite(pathname, method, false)).toBe(false);
  });

  it.each(["//", "/x", "/landing", "/items", "/login", "/api/health"])(
    "logged-out GET %s keeps the gate",
    (pathname) => {
      expect(landingRewrite(pathname, "GET", false)).toBe(false);
    },
  );

  it("signed-in GET / stays the dashboard", () => {
    expect(landingRewrite("/", "GET", true)).toBe(false);
  });
});

describe("clientErrorOpen", () => {
  it("opens exactly POST /api/client-error", () => {
    expect(clientErrorOpen("/api/client-error", "POST")).toBe(true);
  });
  it.each([
    ["/api/client-error", "GET"], ["/api/client-error", "HEAD"], ["/api/client-error", "PUT"], ["/api/client-error", "post"],
    ["/api/client-error/", "POST"], ["/api/client-error/x", "POST"], ["/api/manual-run", "POST"], ["/api", "POST"],
  ])("keeps the gate for %s %s", (p, m) => {
    expect(clientErrorOpen(p, m)).toBe(false);
  });
});

describe("guestRedirect", () => {
  it.each(["/", "/sources", "/settings", "/guests", "/guests/", "/items/yt-abc/share", "/items/yt-abc/share/", "/sources/x", "/settings/x"])(
    "sends a guest from the owner path %s to /items",
    (pathname) => {
      expect(guestRedirect(pathname)).toBe("/items");
    },
  );

  it.each(["/items", "/items/yt-abc", "/items/yt-abc/", "/login", "/logout", "/api/health", "/api/manual-run", "/landing", "/itemsx"])(
    "leaves %s to its own guard",
    (pathname) => {
      expect(guestRedirect(pathname)).toBeNull();
    },
  );
});

describe("demoRedirect", () => {
  it.each([
    ["/items/yt-abc/share", "/items/yt-abc"],
    ["/items/yt-abc/share/", "/items/yt-abc"],
    ["/items/x/share/more", "/items/x"],
  ])("sends a demo visitor from the share page %s to its item %s", (pathname, to) => {
    expect(demoRedirect(pathname)).toBe(to);
  });

  it.each(["/", "/sources", "/settings", "/guests", "/guests/", "/sources/x", "/settings/x", "/items", "/items/yt-abc", "/login", "/logout", "/api/health", "/landing", "/itemsx"])(
    "leaves %s to its own guard (the five read-only views are open to demo)",
    (pathname) => {
      expect(demoRedirect(pathname)).toBeNull();
    },
  );

  it("keeps the guest's rows unchanged", () => {
    for (const p of ["/", "/sources", "/settings", "/guests", "/items/a/share"]) expect(guestRedirect(p)).toBe("/items");
  });
});

describe("newsletterOpen", () => {
  it.each([
    ["/api/newsletter/subscribe", "POST"],
    ["/api/newsletter/confirm", "POST"],
    ["/api/newsletter/unsubscribe", "POST"],
    ["/api/newsletter/unsubscribe", "GET"],
    ["/api/newsletter/unsubscribe", "HEAD"],
    ["/newsletter/confirm", "GET"],
    ["/newsletter/confirm", "HEAD"],
    ["/newsletter/unsubscribe", "GET"],
    ["/newsletter/unsubscribe", "HEAD"],
  ])("opens exactly %s %s", (p, m) => {
    expect(newsletterOpen(p, m)).toBe(true);
  });

  const PAIRS = [
    ["/api/newsletter/subscribe", ["POST"]],
    ["/api/newsletter/confirm", ["POST"]],
    ["/api/newsletter/unsubscribe", ["POST", "GET", "HEAD"]],
    ["/newsletter/confirm", ["GET", "HEAD"]],
    ["/newsletter/unsubscribe", ["GET", "HEAD"]],
  ] as const;
  const METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "get", "post", ""];

  it.each(PAIRS.flatMap(([p, ok]) => METHODS.filter((m) => !(ok as readonly string[]).includes(m)).map((m) => [p, m] as const)))(
    "keeps the gate for %s %s",
    (p, m) => {
      expect(newsletterOpen(p, m)).toBe(false);
    },
  );

  it.each([
    "/newsletter", "/newsletter/", "/newsletter/confirm/", "/newsletter/confirm/x", "/newsletter/confirmx", "/newsletter/Confirm",
    "/newsletter/confirm%2F", "/newsletter//confirm", "/api/newsletter", "/api/newsletter/", "/api/newsletter/other",
    "/api/newsletter/subscribe/", "/api/newsletter/subscribe/x", "/api/newsletter/subscribex", "/api/newsletter/Subscribe",
    "/api/newsletters/subscribe", "/newsletters/confirm", "/x/newsletter/confirm", "/newsletter/subscribe", "/api/newsletter/subscribe?x",
  ])("keeps the gate for the neighbour %s in every method", (p) => {
    for (const m of ["GET", "HEAD", "POST", "PUT"]) expect(newsletterOpen(p, m)).toBe(false);
  });

  it("opens no page path for POST and no route path for GET", () => {
    expect(newsletterOpen("/newsletter/confirm", "POST")).toBe(false);
    expect(newsletterOpen("/api/newsletter/subscribe", "GET")).toBe(false);
    expect(newsletterOpen("/api/newsletter/confirm", "GET")).toBe(false);
    expect(newsletterOpen("/api/newsletter/unsubscribe", "PUT")).toBe(false);
    expect(newsletterOpen("/api/newsletter/unsubscribe", "DELETE")).toBe(false);
  });
});

describe("newsletterPage", () => {
  it.each(["/newsletter/confirm", "/newsletter/unsubscribe"])("names %s", (p) => {
    expect(newsletterPage(p)).toBe(true);
  });
  it.each(["/", "/newsletter", "/newsletter/confirm/", "/newsletter/confirmx", "/api/newsletter/confirm", "/items"])(
    "does not name %s",
    (p) => {
      expect(newsletterPage(p)).toBe(false);
    },
  );
});

describe("guestRedirect and the newsletter pages", () => {
  it.each(["/newsletter/confirm", "/newsletter/unsubscribe"])("leaves %s to the page", (p) => {
    expect(guestRedirect(p)).toBeNull();
  });
});

describe("testerRequestOpen", () => {
  it("opens exactly POST /api/tester-request", () => {
    expect(testerRequestOpen("/api/tester-request", "POST")).toBe(true);
  });

  it.each(["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS", "post", ""])("keeps the gate for %s", (m) => {
    expect(testerRequestOpen("/api/tester-request", m)).toBe(false);
  });

  it.each([
    "/api/tester-request/", "/api/tester-request/x", "/api/tester-requests", "/api/tester-requestx", "/api/Tester-Request",
    "/api/tester", "/api", "/tester-request", "/x/api/tester-request", "/api/tester-request?x", "/api//tester-request",
  ])("keeps the gate for the neighbour %s in every method", (p) => {
    for (const m of ["GET", "HEAD", "POST", "PUT"]) expect(testerRequestOpen(p, m)).toBe(false);
  });
});

describe("demoRequestOpen", () => {
  it.each(["GET", "HEAD", "POST"])("opens exactly %s /api/demo/request", (m) => {
    expect(demoRequestOpen("/api/demo/request", m)).toBe(true);
  });

  it.each(["PUT", "PATCH", "DELETE", "OPTIONS", "post", "get", ""])("keeps the gate for %s", (m) => {
    expect(demoRequestOpen("/api/demo/request", m)).toBe(false);
  });

  it.each([
    "/api/demo/request/", "/api/demo/request/x", "/api/demo", "/api/demo/", "/api/demo/requests", "/api/Demo/request",
    "/api/demo/request?x", "/api//demo/request", "/x/api/demo/request", "/demo/request", "/api/demo-request",
  ])("keeps the gate for the neighbour %s in every method", (p) => {
    for (const m of ["GET", "HEAD", "POST", "PUT"]) expect(demoRequestOpen(p, m)).toBe(false);
  });
});
