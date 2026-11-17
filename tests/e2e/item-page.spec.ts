// Risk: items-browse-matches-engine (item page side) — the page of one item shows what the engine stores for it
// (summary, verdict, source link, stored text behind a closed <details>), and an unknown or malformed id is a real 404
// (status, not only copy; the proxy decides it, variant C of change.md). Signed-in session from storageState; read-only.
import { expect, test } from "@playwright/test";
import { SEED_ITEMS } from "./support/seed-constants";

// The item's own disclosures: the chat pane (`#chat`) has its own `<details>` that must never match.
const DETAIL_DISCLOSURE = "details:not(#chat details)";
const item = (id: string) => `/items/${encodeURIComponent(id)}`;

test("items-browse-matches-engine: a ready video shows its summary, verdict, source link and a closed transcript that opens", async ({
  page,
}) => {
  const response = await page.goto(item(SEED_ITEMS.claimedThisYear.id));
  expect(response?.status()).toBe(200);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: SEED_ITEMS.claimedThisYear.title })).toBeVisible();
  await expect(main.getByText(SEED_ITEMS.diacriticsTldr)).toBeVisible();
  await expect(main).toContainText("Warto obejrzeć");
  await expect(main).toContainText("Powód: watch");
  await expect(main.getByRole("link", { name: "Otwórz na YouTube" })).toHaveAttribute(
    "href",
    `https://www.youtube.com/watch?v=${SEED_ITEMS.claimedThisYear.id}`,
  );
  const transcript = main.locator(DETAIL_DISCLOSURE).first();
  await expect(transcript).not.toHaveAttribute("open", "");
  await transcript.getByText("Transkrypcja").click();
  await expect(transcript).toHaveAttribute("open", "");
  await expect(transcript).toContainText("hello");
});

test("items-browse-matches-engine: a partial post says it is only a fragment and an item without transcript shows its state", async ({
  page,
}) => {
  await page.goto(item(SEED_ITEMS.postPartial.id));
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: SEED_ITEMS.postPartial.title })).toBeVisible();
  await main.locator(DETAIL_DISCLOSURE).first().getByText("Treść artykułu").click();
  await expect(main.locator(DETAIL_DISCLOSURE).first()).toContainText("tylko fragment wpisu");
  await expect(main.locator(DETAIL_DISCLOSURE).first()).toContainText("Fragment wpisu z feedu.");

  await page.goto(item(SEED_ITEMS.noCaptionsOld.id));
  await expect(page.getByRole("main")).toContainText("Bez transkryptu");
  await expect(page.getByRole("main")).toContainText("Film nie ma napisów.");
});

test("items-browse-matches-engine: an unknown or malformed id answers 404 with the item copy, a seeded id 200", async ({
  page,
  request,
}) => {
  for (const bad of ["doesNotExist1", "%2E%2E%2Fx", "%E0%A4%A"]) {
    const res = await request.get(`/items/${bad}`, { maxRedirects: 0 });
    expect(res.status(), `status of /items/${bad}`).toBe(404);
  }
  const ok = await request.get(item(SEED_ITEMS.exhausted.id), { maxRedirects: 0 });
  expect(ok.status()).toBe(200);
  // Only the proxy chooses the item copy: a client sending its header on another unknown path gets the generic copy.
  const spoof = await request.get("/no-such-page", { maxRedirects: 0, headers: { "x-ai-digest-item-missing": "1" } });
  expect(spoof.status()).toBe(404);
  const spoofBody = await spoof.text();
  expect(spoofBody).toContain("Nie ma takiej strony");
  expect(spoofBody).not.toContain("Nie ma takiego materiału");

  const response = await page.goto("/items/doesNotExist1");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Nie ma takiego materiału")).toBeVisible();
  await expect(page.getByRole("link", { name: "← Materiały" })).toHaveAttribute("href", "/items");
});
