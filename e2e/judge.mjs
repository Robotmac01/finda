// Follows "For judges" in the README, word for word, in two tabs. Nothing is refreshed.
import { chromium } from "playwright";
import { fingerprint } from "./fingerprint.mjs";

const SITE = process.env.SITE_URL ?? "https://finda.mobin-api.workers.dev";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
context.setDefaultTimeout(90_000);
const tab = async () => { const page = await context.newPage(); await fingerprint(page); return page; };
const button = (page, name) => page.getByRole("button", { name, exact: true });
const from = Date.now();
const done = (text) => console.log(`ok  ${text}  (at ${((Date.now() - from) / 1000).toFixed(0)} s)`);

try {
  const first = await tab();
  await first.goto(SITE);
  await first.locator("main, #hero").getByRole("link", { name: "Make a sticker" }).first().click();
  await button(first, "Create my account").click();
  await first.getByRole("heading", { name: "$20" }).waitFor();
  done("1. From the home page to an account with $20");

  await first.getByRole("link", { name: "Add your first thing" }).click();
  await first.getByLabel("What is it?").fill("Red umbrella");
  await button(first, "Make its sticker").click();
  await button(first, "Lock the reward").click();
  await first.getByText("$5 is waiting.").waitFor();
  done("2. A sticker, and a locked reward");

  await button(first, "Copy link").click();
  await first.getByText("Copied.").waitFor();
  const second = await tab();
  await second.goto(await first.evaluate(() => navigator.clipboard.readText()));
  await button(second, "Claim it").click();
  await second.getByText("$5 is yours when you meet.").waitFor();
  done("3. The copied link opens, and the finder claims");

  await first.bringToFront();
  await first.getByText("Someone has it.").waitFor({ timeout: 25_000 });
  await button(first, "Pay $5").click();
  await first.getByText("Returned", { exact: true }).waitFor();
  await second.bringToFront();
  await second.getByText("$5 is yours.").waitFor({ timeout: 25_000 });
  done("4. The first tab notices, the owner pays, and the finder's tab shows the money");

  await first.goto(`${SITE}/proof`);
  await button(first, "Try it").first().click();
  await first.locator(".ui-answer--good").first().waitFor();
  done("5. A cheat is refused");
  console.log("The README's steps work as written.");
} finally { await browser.close(); }
