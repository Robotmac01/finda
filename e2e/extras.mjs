// Uses alerts, the talking sticker, the poster, places, the finder's card, a blank sticker and other languages on the live site.
// It needs real Chrome with a screen, because only that can receive alerts: xvfb-run node e2e/extras.mjs
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { fingerprint } from "./fingerprint.mjs";

const SITE = process.env.SITE_URL ?? "https://finda.mobin-api.workers.dev";
mkdirSync("e2e/shots", { recursive: true });
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "finda-")), {
  channel: "chrome", headless: false, viewport: { width: 390, height: 844 }, geolocation: { latitude: 6.60184, longitude: 3.35149 },
  permissions: ["notifications", "geolocation", "clipboard-read", "clipboard-write"],
});
context.setDefaultTimeout(90_000);
const problems = [];
let elsewhere;
const tab = async (people = context) => { const page = await people.newPage(); page.on("pageerror", (error) => problems.push(String(error))); page.on("console", (m) => { if (m.type() === "error") console.log("  [error]", m.text().slice(0, 200)); }); await fingerprint(page); return page; };
const button = (page, name) => page.getByRole("button", { name, exact: true });
const shot = (page, name) => page.screenshot({ path: `e2e/shots/extra-${name}.png` });
// Copied through a canvas, because the site's security policy does not let scripts fetch pictures.
const picture = async (page, name) => {
  const data = await page.locator("img.poster").evaluate(async (image) => {
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.naturalWidth, height: image.naturalHeight });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/png");
  });
  writeFileSync(`e2e/shots/${name}.png`, Buffer.from(data.split(",")[1], "base64"));
};
const expect = (truth, what) => { if (!truth) throw new Error(what); };

try {
  const owner = await tab();
  await owner.goto(`${SITE}/app`);
  await button(owner, "Create my account").click();
  await owner.getByRole("heading", { name: "$20" }).waitFor();
  await owner.getByRole("link", { name: "Add your first thing" }).click();
  await owner.getByLabel("What is it?").fill("Red umbrella");
  await button(owner, "Make its sticker").click();
  await button(owner, "Lock the reward").waitFor();
  const item = owner.url();
  await owner.getByText("Sneaky", { exact: true }).click();
  await button(owner, "Copy link").click();
  await owner.getByText("Copied.").waitFor();
  const link = await owner.evaluate(() => navigator.clipboard.readText());
  expect(/#[\w-]{43}\.1$/.test(link), "The sticker's link should carry its mood");
  await owner.goto(`${SITE}/app`);
  await shot(owner, "alerts");
  await button(owner, "Turn on alerts").click();
  // The card goes away only when the server knows this phone. The first time, Chrome can take half a minute.
  await owner.getByText("Hear it the moment it is found").waitFor({ state: "detached" });
  console.log("ok  Alerts are on");

  await owner.goto(item);
  await button(owner, "Lock the reward").click();
  await owner.getByRole("link", { name: "Make a lost poster" }).click();
  await owner.getByLabel("Last seen").fill("Ikeja bus stop, Monday");
  await owner.waitForTimeout(1000);
  await picture(owner, "poster");
  await button(owner, "Copy link").click();
  await owner.getByText("Safe to post anywhere").waitFor();
  const poster = await owner.evaluate(() => navigator.clipboard.readText());
  const secret = link.split("#")[1].split(".")[0];
  expect(poster.includes("/lost#") && !poster.includes(secret), "The poster must not hold the sticker's key");
  const stranger = await tab();
  await stranger.goto(poster);
  await stranger.getByText("Red umbrella").waitFor();
  await stranger.getByRole("heading", { name: "$5 to bring it back." }).waitFor();
  expect(await button(stranger, "Claim it").count() === 0, "A poster must not offer a claim");
  await shot(stranger, "lost");
  console.log("ok  The poster shows the reward, and cannot claim it");

  const finder = await tab();
  await finder.goto(link);
  await finder.getByText("Psst. You found me. Play it cool.").waitFor();
  await finder.getByLabel("Hear it talk").click();
  await finder.locator(".is-talking").waitFor();
  await finder.getByLabel("Hear it talk").click();
  await finder.getByText("There is $5 for you, and nobody can take it back.").waitFor();
  await shot(finder, "talking");
  console.log("ok  The sticker talks, in the mood its owner picked");

  await button(finder, "Claim it").click();
  await finder.getByText("$5 is yours when you meet.").waitFor();
  const from = Date.now();
  let alerts = [];
  while (!alerts.length && Date.now() - from < 60_000) {
    await owner.waitForTimeout(500);
    alerts = await owner.evaluate(async () => (await (await navigator.serviceWorker.getRegistration()).getNotifications()).map(({ title, body }) => `${title} ${body}`));
  }
  expect(alerts.length === 1, "The owner's phone was not rung");
  console.log(`ok  The owner's phone rang ${((Date.now() - from) / 1000).toFixed(1)} s after the claim: ${alerts[0]}`);

  await finder.getByLabel("To the owner").fill("Half a message");
  await finder.getByLabel("Language").selectOption("fr");
  await button(finder, "Envoyer").waitFor();
  await finder.getByLabel("Language").selectOption("en");
  await button(finder, "Send").waitFor();
  await finder.waitForTimeout(7000);
  expect(await finder.getByLabel("To the owner").inputValue() === "Half a message", "A message being written was lost");
  await finder.getByLabel("To the owner").fill("");
  console.log("ok  A message being written survives the page's refreshes");

  await button(finder, "Share my spot").click();
  await finder.getByRole("link", { name: "Open this place in Maps" }).waitFor();
  await owner.goto(item);
  const place = await owner.getByRole("link", { name: "Open this place in Maps" }).getAttribute("href");
  expect(place.endsWith("query=6.6018,3.3515"), `Wrong place: ${place}`);
  console.log("ok  The finder's place reaches the owner");

  await button(owner, "Pay $5").click();
  await owner.getByText("Returned", { exact: true }).waitFor();
  await finder.bringToFront();
  await finder.getByText("$5 is yours.").waitFor();
  await finder.locator("img.poster").evaluate((image) => image.decode());
  await shot(finder, "card");
  await picture(finder, "card");
  expect(/\/tx\/[0-9a-f]{64}$/.test(await finder.getByRole("link", { name: "See it on Stellar" }).getAttribute("href")), "The card should link to the payment");
  console.log("ok  The finder has a card that links to the payment");

  await owner.goto(`${SITE}/app#history`);
  await owner.reload();
  await owner.getByText("Returned. You paid $5").waitFor();
  const proof = await owner.getByRole("link", { name: "See the payment on Stellar" }).getAttribute("href");
  expect(/\/tx\/[0-9a-f]{64}$/.test(proof), "The history should link to the payment");
  await shot(owner, "history");
  console.log("ok  The history shows the reward and links to its payment");

  // Somebody new, in another browser, who was given a sheet of stickers.
  elsewhere = await chromium.launch({ channel: "chrome", headless: false });
  const people = await elsewhere.newContext({ viewport: { width: 390, height: 844 } });
  people.setDefaultTimeout(90_000);
  const family = await tab(people);
  // A blank sticker from a sheet is only a link that nobody has registered yet.
  const blank = await family.evaluate(() => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
  await family.goto(`${SITE}/t#${blank}.2`);
  await family.getByRole("link", { name: "Use this sticker" }).click();
  await button(family, "Create my account").click();
  await family.getByLabel("What is it?").fill("House keys");
  await button(family, "Use this sticker").click();
  await button(family, "Lock the reward").click();
  await family.getByText("$5 is waiting.").waitFor();
  await family.goto(`${SITE}/app#sheet`);
  await family.reload();
  await family.locator(".sheet svg[role=img]").nth(11).waitFor();
  expect(await family.locator(".sheet svg[role=img]").count() === 12, "A sheet should have 12 stickers");
  await shot(family, "sheet");
  console.log("ok  A blank sticker from a sheet is scanned, named and used");

  const reader = await tab();
  await reader.goto(`${SITE}/t#${blank}.2`);
  await reader.getByLabel("Language").selectOption("yo");
  await reader.getByRole("heading", { name: "$5 tí o bá dá a padà." }).waitFor();
  await shot(reader, "yoruba");
  await reader.reload();
  await reader.getByRole("button", { name: "Béèrè fún un" }).waitFor();
  await reader.getByLabel("Language").selectOption("ar");
  await reader.getByRole("button", { name: "اطلب المكافأة" }).waitFor();
  expect(await reader.locator("#view").getAttribute("dir") === "rtl", "Arabic should read from the right");
  await shot(reader, "arabic");
  console.log("ok  The finder reads it in another language, and the choice is kept");

  await family.goto(`${SITE}/app`);
  await family.getByRole("heading", { name: "$15" }).waitFor();
  const signOut = async () => { await family.getByLabel("Account").click(); await button(family, "Sign out").click(); await button(family, "I have an account").waitFor(); };
  await signOut();
  await button(family, "I have an account").click();
  await family.getByRole("heading", { name: "$15" }).waitFor();
  await family.getByText("House keys").first().waitFor();
  console.log("ok  Signing out and in again keeps the balance and the things");
  await signOut();
  await button(family, "Create my account").click();
  await family.getByRole("heading", { name: "$20" }).waitFor();
  await family.getByText("Nothing labelled yet.").waitFor();
  console.log("ok  Somebody else on the same phone does not see them");
  if (problems.length) throw new Error(`Errors on the page: ${problems.join("; ")}`);
  console.log("All the extras work.");
} catch (error) {
  for (const [i, page] of context.pages().entries()) await page.screenshot({ path: `e2e/shots/extra-failed-${i}.png` }).catch(() => {});
  throw error;
} finally { await elsewhere?.close(); await context.close(); }
