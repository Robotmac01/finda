import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Keypair, Operation, nativeToScVal } from "@stellar/stellar-sdk";
import { isPushService, makeKey, openHalf, pass } from "../push.js";
import { LIVE, network, start } from "./harness.js";

const sticker = Keypair.random();
const tag = Buffer.from(sticker.rawPublicKey()).toString("hex");
const proof = (endpoint, by = sticker) => Buffer.from(by.sign(Buffer.from(`finda:alert${endpoint}`))).toString("base64");
const PHONE = "https://fcm.googleapis.com/fcm/send/abc";
const func = (name) => Operation.invokeContractFunction({ contract: LIVE.contract, function: name, args: [nativeToScVal(sticker.rawPublicKey(), { type: "bytes" }), nativeToScVal(1, { type: "u32" })] }).body.invokeHostFunctionOp.hostFunction.toXdr("base64");

let stellar, app;
const rung = [];
let answer = 201;
before(async () => {
  stellar = await network();
  app = await start(stellar.url, LIVE, async (request) => {
    rung.push({ url: request.url, method: request.method, pass: request.headers.get("authorization"), ttl: request.headers.get("ttl"), body: await request.text() });
    return new Response(null, { status: answer });
  });
});
after(async () => { await app.mf.dispose(); stellar.close(); });

test("alerts go only to the browser makers' services", () => {
  for (const good of [PHONE, "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?t=1"]) assert.ok(isPushService(good), good);
  for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.test/x", "https://evilpush.apple.com.test/x", "https://127.0.0.1/", "https://xpush.apple.com/x", "file:///etc", "", `${PHONE}${"a".repeat(1000)}`]) assert.ok(!isPushService(bad), bad);
});

test("the pass is signed by the key that phones were given", async () => {
  const pair = await makeKey();
  const [, token, open] = /^vapid t=([^,]+), k=(.+)$/.exec(await pass(pair, "https://fcm.googleapis.com", "https://finda.test"));
  assert.equal(open, openHalf(pair));
  const [head, claims, signature] = token.split(".");
  const key = await crypto.subtle.importKey("raw", Buffer.from(open, "base64url"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(signature, "base64url"), Buffer.from(`${head}.${claims}`)));
  const { aud, exp, sub } = JSON.parse(Buffer.from(claims, "base64url"));
  assert.equal(aud, "https://fcm.googleapis.com");
  assert.equal(sub, "https://finda.test");
  assert.ok(exp > Date.now() / 1000 && exp < Date.now() / 1000 + 86_400);
});

test("the server keeps one alert key", async () => {
  const [one, two] = await Promise.all([0, 0].map(async () => (await (await app.get("/api/push-key")).json()).key));
  assert.equal(one, two);
  assert.equal(Buffer.from(one, "base64url").length, 65);
});

test("only someone with the sticker can ask for alerts", async () => {
  assert.equal((await app.post(`/api/alerts/${tag}`, { endpoint: PHONE, proof: proof(PHONE, Keypair.random()) })).status, 403);
  assert.equal((await app.post(`/api/alerts/${tag}`, { endpoint: PHONE })).status, 403);
  assert.equal((await app.post(`/api/alerts/${tag}`, { endpoint: "https://evil.test/x", proof: proof("https://evil.test/x") })).status, 400);
  assert.equal((await app.post(`/api/alerts/${tag}`, { endpoint: PHONE, proof: proof(PHONE) })).status, 200);
});

test("the first phones stay, however many ask", async () => {
  for (let i = 0; i < 4; i++) assert.equal((await app.post(`/api/alerts/${tag}`, { endpoint: `${PHONE}${i}`, proof: proof(`${PHONE}${i}`) })).status, 200);
  assert.equal((await app.post(`/api/alerts/${tag}`, { endpoint: `${PHONE}9`, proof: proof(`${PHONE}9`) })).status, 409);
  assert.equal((await app.post(`/api/alerts/${tag}`, { endpoint: PHONE, proof: proof(PHONE) })).status, 200);
});

const settled = async (count) => { for (let i = 0; i < 100 && rung.length < count; i++) await new Promise((done) => setTimeout(done, 20)); };

test("a claim rings every phone, and says nothing about the thing", async () => {
  assert.equal((await app.post("/api/relay", { func: func("found"), auth: [] })).status, 200);
  await settled(5);
  assert.equal(rung.length, 5);
  for (const { url, method, pass: given, ttl, body } of rung) {
    assert.ok(url.startsWith(PHONE));
    assert.deepEqual([method, ttl, body], ["POST", "86400", ""]);
    assert.match(given, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
  }
});

test("other actions, and refused claims, ring nobody", async () => {
  rung.length = 0;
  await app.post("/api/relay", { func: func("pay"), auth: [] });
  stellar.state.refuse = true;
  assert.equal((await app.post("/api/relay", { func: func("found"), auth: [] })).status, 422);
  stellar.state.refuse = false;
  await new Promise((done) => setTimeout(done, 200));
  assert.equal(rung.length, 0);
});

test("a busy push service is asked again", async () => {
  rung.length = 0;
  answer = 503;
  await app.post("/api/relay", { func: func("found"), auth: [] });
  await settled(5);
  answer = 201;
  await settled(10);
  await new Promise((done) => setTimeout(done, 300));
  assert.equal(rung.length, 10);
});

test("a phone that turned alerts off is forgotten", async () => {
  rung.length = 0;
  answer = 410;
  await app.post("/api/relay", { func: func("found"), auth: [] });
  await settled(5);
  await new Promise((done) => setTimeout(done, 100));
  rung.length = 0;
  await app.post("/api/relay", { func: func("found"), auth: [] });
  await new Promise((done) => setTimeout(done, 300));
  assert.equal(rung.length, 0);
});
