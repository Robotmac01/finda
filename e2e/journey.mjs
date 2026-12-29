// Plays the owner and the finder on the live site, in a phone-sized browser.
// Chrome's virtual authenticator stands in for the fingerprint. Everything else is real.
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const SITE = process.env.SITE_URL ?? "https://finda.mobin-api.workers.dev";
const SLOW = 90_000;
mkdirSync("e2e/shots", { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ["clipboard-read", "clipboard-write"] });
const problems = [];
let count = 0;

async function open(path) {
  const page = await context.newPage();
  page.setDefaultTimeout(SLOW);
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => { if (["error", "warning"].includes(message.type())) console.log(`  [${message.type()}] ${message.text().slice(0, 300)}`); });
  await page.goto(SITE + path);
  return page;
}
const shot = (page, name) => page.screenshot({ path: `e2e/shots/${String(++count).padStart(2, "0")}-${name}.png`, fullPage: true });
const step = async (what, work) => {
  const from = Date.now();
  try { await work(); } catch (error) {
    for (const [i, page] of context.pages().entries()) { await page.screenshot({ path: `e2e/shots/failed-${i}.png`, fullPage: true }); console.log(`  page ${i}: ${(await page.locator("#view").innerText().catch(() => "")).slice(0, 600)}`); }
    throw new Error(`${what}: ${error.message}`);
  }
  console.log(`ok  ${what}  (${((Date.now() - from) / 1000).toFixed(1)} s)`);
};
async function fingerprint(page) {
  const session = await context.newCDPSession(page);
  await session.send("WebAuthn.enable");
  await session.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
}

try {
  const page = await open("/app");
  await fingerprint(page);
  await step("The app opens", () => page.getByRole("button", { name: "Create my account" }).waitFor());
  await page.locator(".hello-top img").evaluate((image) => image.decode().catch(() => {}));
  await shot(page, "welcome");
  await step("A fingerprint makes an account with $20", async () => {
    await page.getByRole("button", { name: "Create my account" }).click();
    await page.getByRole("heading", { name: "$20" }).waitFor();
  });
  await shot(page, "home");
  await step("A sticker is made", async () => {
    await page.getByRole("link", { name: "Add your first thing" }).click();
    await page.getByLabel("What is it?").fill("Black backpack");
    await page.getByRole("button", { name: "Make its sticker" }).click();
    await page.getByRole("button", { name: "Lock the reward" }).waitFor();
  });
  await step("The sticker takes another mood", async () => {
    await page.getByText("Hopeful", { exact: true }).click();
    await page.getByRole("img", { name: "Take me home?" }).waitFor();
  });
  await shot(page, "sticker");
  await step("A reward is locked", async () => {
    await page.getByText("1 minute", { exact: true }).click();
    await page.getByRole("button", { name: "Lock the reward" }).click();
    await page.getByText("$5 is waiting.").waitFor();
  });
  await shot(page, "lost");

  const secret = await page.evaluate(() => JSON.parse(localStorage.getItem("finda:things"))[0].secret);
  const item = page.url();
  await page.goto(`${SITE}/t#${secret}`);
  await step("The finder sees the item and its reward", async () => {
    await page.getByText("Black backpack").waitFor();
    await page.getByRole("heading", { name: "$5 to bring it back." }).waitFor();
  });
  await shot(page, "found");
  await step("The finder claims it", async () => {
    await page.getByRole("button", { name: "Claim it" }).click();
    await page.getByText("$5 is yours when you meet.").waitFor();
  });
  await step("The finder writes to the owner", async () => {
    await page.getByLabel("To the owner").fill("I have your bag. I am at the bus stop until four.");
    await page.getByRole("button", { name: "Send" }).click();
    await page.locator(".ui-thread").getByText("I am at the bus stop until four").waitFor();
  });
  await shot(page, "reserved");
  const code = await page.getByRole("link", { name: "Owner is on this phone" }).getAttribute("href");
  await page.goto(item);
  await step("The owner reads the message", () => page.getByText("I am at the bus stop until four").waitFor());
  await shot(page, "claimed");
  await page.goto(`${SITE}/app`);
  await step("The dashboard says it was found", () => page.getByText("Black backpack was found").waitFor());
  await step("The next visit starts with the last dashboard", async () => {
    // Hold the app's code back, so only what was saved can be on the screen.
    let release;
    const held = new Promise((done) => { release = done; });
    await page.route("**/a/app.*.js", async (route) => { await held; await route.continue(); });
    await page.reload({ waitUntil: "commit" });
    try { await page.getByText("Black backpack was found").waitFor({ timeout: 10_000 }); } finally { release(); }
    await page.waitForFunction(() => !document.documentElement.classList.contains("is-loading"));
    await page.unrouteAll({ behavior: "wait" });
  });
  await shot(page, "dashboard");
  await page.goto(code);
  await step("The owner pays the finder", async () => {
    await page.getByRole("button", { name: "Pay $5" }).click();
    await page.getByText("Returned", { exact: true }).waitFor();
  });
  await shot(page, "returned");
  await page.goto(`${SITE}/t#${secret}`);
  await step("The finder has the money", () => page.getByText("$5 is yours.").waitFor());
  await shot(page, "paid");
  await page.goto(`${SITE}/proof`);
  await step("Four attempts to cheat are refused", async () => {
    const buttons = page.getByRole("button", { name: "Try it" });
    await buttons.first().waitFor();
    if (await buttons.count() !== 4) throw new Error("Expected four attempts");
    // One at a time, as a person would: each answer moves the buttons below it.
    for (let done = 1; done <= 4; done++) {
      await buttons.nth(done - 1).click();
      await page.waitForFunction((n) => document.querySelectorAll(".ui-answer--good").length === n, done, { timeout: SLOW });
    }
  });
  await shot(page, "proof");
  if (problems.length) throw new Error(`Errors on the page: ${problems.join("; ")}`);
  console.log("The whole journey works.");
} finally { await browser.close(); }
