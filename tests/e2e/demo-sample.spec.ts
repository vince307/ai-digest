// Risk: demo-account DA-E10…DA-E11 (no test-plan risk id; slice demo-account, plan Phase 6; nearest risk 7 „dane wrażliwe
// wyciekają”) — the sample digest goes only to the address the demo session proved at the door (the action takes no address),
// as a „[Próbka]” mail without the owner's sections, and a second press the same day is refused with no second mail.
// The edition is built and sent through the engine CLI in the E2E root (support/edition-send.ts). Project `demo-sample`, last:
// it writes `editions.db`, which earlier specs (dashboard tiles) must not see. Mail only through the SMTP sink.
import type { BrowserContext } from "@playwright/test";
import { expect, test } from "./support/test";
import { demoLogin } from "./support/demo";
import { sendTuesdayEdition } from "./support/edition-send";
import { headers, mailCount, mailsTo, subjectOf, waitForMailAfter } from "./support/mailbox";
import { DEMO_SAMPLE_ADDRESS } from "./support/seed-constants";
import { toast } from "./support/toast";

let demo: BrowserContext;
let sampleMailsBefore = 0;
let ownerDigest = "";

test.describe.serial("demo-account: the sample digest", () => {
  test.beforeAll(async ({ browser }, info) => {
    const baseURL = String(info.project.use.baseURL);
    const beforeSend = mailCount();
    sendTuesdayEdition(baseURL);
    ownerDigest = mailsTo("owner-digest@e2e.invalid", beforeSend).join("\n");
    demo = await demoLogin(browser, baseURL, DEMO_SAMPLE_ADDRESS);
  });
  test.afterAll(async () => {
    await demo?.close();
  });

  test("DA-E10: „Wyślij mi próbkę” mails one „[Próbka]” digest to the confirmed address only, with no owner sections", async () => {
    const page = await demo.newPage();
    await page.goto("/");
    sampleMailsBefore = mailCount();
    await page.getByRole("button", { name: "Wyślij mi próbkę" }).click();
    await expect(toast(page)).toHaveText("Próbka digestu wysłana na Twój adres.");
    const text = await waitForMailAfter(sampleMailsBefore);
    // The meta-check: the owner's own mail of the same edition does carry the section, so its absence below means something.
    expect(ownerDigest).toContain("Bez transkryptu");
    expect(text).not.toContain("Bez transkryptu");
    const mails = mailsTo(DEMO_SAMPLE_ADDRESS, sampleMailsBefore);
    expect(mails).toHaveLength(1);
    expect(subjectOf(headers(mails[0]!))).toMatch(/^\[Próbka\] /);
    // Nothing else left the portal for this click: the one new mail is the sample.
    expect(mailCount() - sampleMailsBefore).toBe(1);
    await page.close();
  });

  test("DA-E11: a second press the same day is refused and sends no second mail", async () => {
    const page = await demo.newPage();
    await page.goto("/");
    const before = mailCount();
    await page.getByRole("button", { name: "Wyślij mi próbkę" }).click();
    await expect(page.locator("[data-demo-strip]").getByRole("status")).toHaveText("Próbka już wysłana dziś — następna jutro.");
    expect(mailCount()).toBe(before);
    await page.close();
  });
});
