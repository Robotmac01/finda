// Films the live app in real time and puts a caption beside it: docs/finda.mp4.
// The fingerprint is simulated. The site, the contract and the payment are real.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { fingerprint } from "./fingerprint.mjs";

const SITE = process.env.SITE_URL ?? "https://finda.mobin-api.workers.dev";
const OUT = "e2e/film";
const PHONE = { x: 1240, y: 42, width: 460, height: 996 };
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, geolocation: { latitude: 6.60184, longitude: 3.35149 }, permissions: ["geolocation"] });
// Shows where the screen is pressed.
await context.addInitScript(() => addEventListener("pointerdown", ({ clientX, clientY }) => {
  const dot = document.createElement("i");
  Object.assign(dot.style, { position: "fixed", left: `${clientX - 24}px`, top: `${clientY - 24}px`, width: "48px", height: "48px", borderRadius: "50%", background: "rgba(27,20,17,.28)", zIndex: 99999, pointerEvents: "none" });
  document.documentElement.append(dot);
  setTimeout(() => dot.remove(), 600);
}, true));
const page = await context.newPage();
page.setDefaultTimeout(90_000);
await fingerprint(page);

const frames = [], scenes = [];
let filming = true;
const camera = (async () => {
  while (filming) {
    const at = Date.now();
    const picture = await page.screenshot({ type: "jpeg", quality: 92, caret: "initial" }).catch(() => null);
    if (picture && scenes.length) { const file = `${String(frames.length).padStart(5, "0")}.jpg`; writeFileSync(`${OUT}/${file}`, picture); frames.push({ at, file }); }
    await new Promise((done) => setTimeout(done, 40));
  }
})();
const scene = (title, text) => { console.log(title); scenes.push({ at: Date.now(), title, text }); };
const wait = (ms) => page.waitForTimeout(ms);
const press = async (target) => { await target.scrollIntoViewIfNeeded(); await wait(500); await target.click(); };
const button = (name) => page.getByRole("button", { name });
const glide = async (to, ms) => { await page.evaluate(([to, ms]) => new Promise((done) => {
  const from = scrollY, start = performance.now();
  const move = (now) => { const part = Math.min(1, (now - start) / ms); scrollTo({ top: from + (to - from) * part * part * (3 - 2 * part), behavior: "instant" }); part < 1 ? requestAnimationFrame(move) : done(); };
  requestAnimationFrame(move);
}), [to, ms]); };

try {
  await page.goto(SITE, { waitUntil: "networkidle" });
  scene("Finda", "A sticker that keeps a reward for whoever brings your things back.");
  await wait(2500);
  await glide(1500, 3000);
  await wait(500);
  await page.goto(`${SITE}/app`);
  await button("Create my account").waitFor();
  scene("Join with a fingerprint", "No password. No wallet. No fees.");
  await wait(1500);
  await press(button("Create my account"));
  await page.getByRole("heading", { name: "$20" }).waitFor();
  await wait(1500);
  scene("Label your bag", "Each sticker holds its own key. Pick its mood and print it.");
  await press(page.getByRole("link", { name: "Add your first thing" }));
  await page.getByLabel("What is it?").pressSequentially("Black backpack", { delay: 70 });
  await press(button("Make its sticker"));
  await button("Lock the reward").waitFor();
  await page.getByText("Hopeful", { exact: true }).scrollIntoViewIfNeeded();
  await wait(700);
  for (const mood of ["Worried", "Hopeful", "Homesick", "Sneaky"]) { await page.getByText(mood, { exact: true }).click(); await wait(800); }
  scene("Lost it? Lock $5", "The money leaves your account and waits in a contract on Stellar.");
  await glide(0, 700);
  await press(button("Lock the reward"));
  await page.getByText("$5 is waiting.").waitFor();
  await wait(1200);
  await press(page.getByRole("link", { name: "Make a lost poster" }));
  await page.locator("img.poster").waitFor();
  scene("Post it anywhere", "The poster proves the reward. Only the sticker can claim it.");
  await wait(4500);
  const secret = await page.evaluate(() => JSON.parse(localStorage.getItem("finda:things"))[0].secret);
  await page.goto(`${SITE}/t#${secret}.1`);
  await page.getByRole("heading", { name: "$5 to bring it back." }).waitFor();
  scene("A stranger scans it", "They see the reward before anything else. No app needed.");
  await wait(1800);
  scene("In their own language", "24 languages, from Yorùbá to Arabic.");
  for (const language of ["yo", "ar", "en"]) { await page.getByLabel("Language").selectOption(language); await wait(language === "en" ? 700 : 1900); }
  scene("The sticker talks", "Tap it, and it says there is money for you.");
  await page.getByLabel("Hear it talk").click();
  await wait(2200);
  await page.getByLabel("Hear it talk").click();
  await wait(2200);
  await press(button("Claim it"));
  await page.getByText("$5 is yours when you meet.").waitFor();
  scene("Now it is theirs", "The owner cannot take it back. They agree where to meet.");
  await wait(1500);
  await page.getByLabel("To the owner").scrollIntoViewIfNeeded();
  await page.getByLabel("To the owner").pressSequentially("I have your bag. Bus stop, until four.", { delay: 35 });
  await press(button("Send"));
  await page.locator(".ui-thread").getByText("Bus stop, until four").waitFor();
  await press(button("Share my spot"));
  await page.getByRole("link", { name: "Open this place in Maps" }).waitFor();
  await wait(1500);
  const code = await page.getByRole("link", { name: "Owner is on this phone" }).getAttribute("href");
  await page.goto(code);
  await button("Pay $5").waitFor();
  scene("Meet, then pay", "The contract pays only the finder who claimed it.");
  await wait(1200);
  await press(button("Pay $5"));
  await page.getByText("Returned", { exact: true }).waitFor();
  await wait(1200);
  await page.goto(`${SITE}/t#${secret}.1`);
  await page.getByText("$5 is yours.").waitFor();
  scene("Bag back. Finder paid.", "If an owner never pays, the reward goes to charity.");
  await page.locator("img.poster").evaluate((image) => image.decode());
  await wait(1500);
  await glide(330, 900);
  await wait(2600);
  await page.goto(`${SITE}/app#history`);
  await page.getByText("Returned. You paid $5").waitFor();
  scene("Nothing is forgotten", "Every reward, with its payment on Stellar.");
  await wait(2800);
  await page.goto(`${SITE}/app#sheet`);
  await page.reload();
  await page.locator(".sheet svg[role=img]").nth(11).waitFor();
  scene("Label everything", "Print 12 stickers. Name each one when you use it.");
  await wait(3000);
  await page.goto(`${SITE}/proof`);
  const tries = button("Try it");
  await tries.first().waitFor();
  scene("Try to cheat it", "Four attacks on the live contract. All refused.");
  await wait(800);
  for (let n = 1; n <= 4; n++) {
    await press(tries.nth(n - 1));
    await page.waitForFunction((n) => document.querySelectorAll(".ui-answer--good").length === n, n);
    await wait(700);
  }
  scene("Try it yourself", "finda.mobin-api.workers.dev");
  await glide(0, 500);
  await page.goto(SITE);
  await wait(4500);
} finally { filming = false; await camera; }
console.log(`${frames.length} pictures taken`);
const end = Date.now();

// One picture for each caption, with a clear window where the phone goes.
const font = readFileSync("node_modules/@fontsource-variable/host-grotesk/files/host-grotesk-latin-wght-normal.woff2").toString("base64");
const card = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
for (const [n, { title, text }] of scenes.entries()) {
  await card.setContent(`<style>@font-face{font-family:Host;src:url(data:font/woff2;base64,${font});font-weight:300 800}
    *{margin:0;box-sizing:border-box}body{height:1080px;overflow:hidden;font-family:Host;color:#1b1411}
    i{position:absolute;left:${PHONE.x}px;top:${PHONE.y}px;width:${PHONE.width}px;height:${PHONE.height}px;border-radius:52px;box-shadow:0 0 0 12px #1b1411,0 0 0 3000px #faf5f0}
    div{position:absolute;left:130px;top:0;width:980px;height:1080px;display:flex;flex-direction:column;justify-content:center;gap:36px}
    h1{font-size:118px;line-height:1;font-weight:600;letter-spacing:-.04em}p{font-size:48px;line-height:1.3}small{position:absolute;left:130px;bottom:64px;font-size:26px;opacity:.65}</style>
    <i></i><div><h1>${title}</h1><p>${text}</p></div><small>Filmed on Stellar testnet with test money. The fingerprint is simulated.</small>`);
  await card.evaluate(() => document.fonts.ready);
  await card.screenshot({ path: `${OUT}/card-${n}.png`, omitBackground: true });
}
await browser.close();
console.log("Captions drawn");

const list = (name, items) => writeFileSync(`${OUT}/${name}.txt`, items.map(({ at, file }, n) => `file '${file}'\nduration ${(((items[n + 1]?.at ?? end) - at) / 1000).toFixed(3)}`).join("\n") + `\nfile '${items.at(-1).file}'\n`);
list("phone", frames);
list("cards", scenes.map(({ at }, n) => ({ at: n ? at : frames[0].at, file: `card-${n}.png` })));
execFileSync("ffmpeg", ["-y", "-nostdin", "-loglevel", "error", "-stats", "-stats_period", "20", "-f", "concat", "-i", `${OUT}/phone.txt`, "-f", "concat", "-i", `${OUT}/cards.txt`, "-filter_complex",
  `[0:v]fps=30,scale=${PHONE.width}:${PHONE.height}:flags=lanczos,pad=1920:1080:${PHONE.x}:${PHONE.y}[phone];[1:v]fps=30,format=rgba[card];[phone][card]overlay=shortest=1,format=yuv420p[out]`,
  "-map", "[out]", "-c:v", "libx264", "-crf", "24", "-preset", "medium", "-movflags", "+faststart", `${OUT}/finda.mp4`], { stdio: "inherit" });
writeFileSync(`${OUT}/scenes.json`, JSON.stringify(scenes.map(({ at, title }) => ({ title, at: (at - frames[0].at) / 1000 }))));
console.log(`${frames.length} frames, ${((end - frames[0].at) / 1000).toFixed(0)} seconds`);
