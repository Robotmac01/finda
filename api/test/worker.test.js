import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Address, Keypair, Networks, Operation, xdr } from "@stellar/stellar-sdk";
import { contract, LIVE, network, start } from "./harness.js";

let stellar, app;
before(async () => { stellar = await network(); app = await start(stellar.url); });
after(async () => { await app.mf.dispose(); stellar.close(); });

const call = (id, name) => Operation.invokeContractFunction({ contract: id, function: name, args: [] }).body.invokeHostFunctionOp.hostFunction.toXdr("base64");
const own = (name) => call(LIVE.contract, name);

test("the sponsor makes one key and keeps it", async () => {
  const first = await (await app.get("/api/sponsor")).json();
  const second = await (await app.get("/api/sponsor")).json();
  assert.match(first.address, /^G/);
  assert.equal(first.address, second.address);
});

test("it pays for Finda's own actions", async () => {
  const { status, body } = await app.post("/api/relay", { func: own("found"), auth: [] });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.success, true);
  assert.match(body.hash, /^[0-9a-f]{64}$/);
});

test("many requests at once are sent in order", async () => {
  const before = stellar.sent.length;
  const answers = await Promise.all(Array.from({ length: 6 }, () => app.post("/api/relay", { func: own("pay"), auth: [] })));
  assert.ok(answers.every(({ body }) => body.success), JSON.stringify(answers));
  const used = stellar.sent.slice(before).map((tx) => BigInt(tx.sequence));
  assert.deepEqual(used, used.map((_, i) => used[0] + BigInt(i)));
});

test("it refuses to pay for anything else", async () => {
  for (const func of [call(contract(9), "pay"), own("__constructor"), own("upgrade"), call(LIVE.token, "mint"), call(LIVE.token, "set_admin"), call(LIVE.token, "approve")]) {
    assert.equal((await app.post("/api/relay", { func, auth: [] })).status, 403);
  }
  for (const func of ["", "not base64!", null, "AAAA"]) assert.ok((await app.post("/api/relay", { func, auth: [] })).status >= 400);
});

test("it never lends its own approval", async () => {
  // An approval of the "whoever pays" kind starts with four zero bytes.
  const approval = Buffer.concat([Buffer.alloc(4), Buffer.from(own("pay"), "base64"), Buffer.alloc(4)]).toString("base64");
  const { status, body } = await app.post("/api/relay", { func: call(LIVE.token, "transfer"), auth: [approval] });
  assert.equal(status, 403);
  assert.match(body.error, /does not approve/);
});

test("the contract's refusal is passed on, and nothing is sent", async () => {
  const before = stellar.sent.length;
  stellar.state.refuse = true;
  const { status, body } = await app.post("/api/relay", { func: own("cancel"), auth: [] });
  stellar.state.refuse = false;
  assert.equal(status, 422);
  assert.match(body.error, /#8/);
  assert.equal(stellar.sent.length, before);
});

test("technical details of a refusal are not passed on", async () => {
  stellar.state.refuse = "HostError: Error(Auth, InvalidAction) diagnostic: contract CABC, key 0xdeadbeef";
  const { status, body } = await app.post("/api/relay", { func: own("lost"), auth: [] });
  stellar.state.refuse = "HostError: Error(Contract, #10) balance is not sufficient to spend: 5";
  const poor = await app.post("/api/relay", { func: own("lost"), auth: [] });
  stellar.state.refuse = false;
  assert.equal(status, 422);
  assert.equal(body.error, "Stellar did not accept that. Try again");
  assert.equal(poor.body.error, "There is not enough money in this account");
});

test("a full testnet server is asked again", async () => {
  stellar.state.busy = 3;
  const { status } = await app.post("/api/relay", { func: own("lost"), auth: [] });
  assert.equal(status, 200);
  assert.equal(stellar.state.busy, 0);
});

test("an action that costs too much is not sponsored", async () => {
  stellar.state.price = "60000000";
  const { body } = await app.post("/api/relay", { func: own("lost"), auth: [] });
  stellar.state.price = "1000";
  assert.match(body.error, /too much/);
});

test("other websites cannot use the sponsor", async () => {
  assert.equal((await app.post("/api/relay", { func: own("pay"), auth: [] }, { origin: "https://elsewhere.test" })).status, 403);
});

test("test dollars are given once, to real addresses", async () => {
  const address = contract(20);
  const first = await app.post("/api/gift", { address });
  assert.equal(first.body.success, true, JSON.stringify(first.body));
  const sent = stellar.sent.at(-1).operations[0].func.toXdrObject?.() ?? stellar.sent.at(-1).operations[0].func;
  assert.match(JSON.stringify(sent, (_, value) => (typeof value === "bigint" ? String(value) : value)), /mint/);
  assert.equal((await app.post("/api/gift", { address })).body.already, true);
  assert.equal((await app.post("/api/gift", { address: "C123" })).status, 400);
});

test("only someone with the sticker can leave a message", async () => {
  const sticker = Keypair.random(), stranger = Keypair.random();
  const tag = Buffer.from(sticker.rawPublicKey()).toString("hex");
  const box = Buffer.from("sealed words").toString("base64");
  const sign = (pair) => Buffer.from(pair.sign(Buffer.from(`finda:message${box}`))).toString("base64");
  assert.equal((await app.post(`/api/messages/${tag}`, { box, proof: sign(stranger) })).status, 403);
  assert.equal((await app.post(`/api/messages/${tag}`, { box, proof: "x" })).status, 403);
  assert.equal((await app.post(`/api/messages/${tag}`, { box, proof: sign(sticker) })).status, 200);
  await app.post(`/api/messages/${tag}`, { box, proof: sign(sticker) }); // sent twice, kept once
  const kept = await (await app.get(`/api/messages/${tag}`)).json();
  assert.deepEqual(kept.map((message) => message.box), [box]);
});

test("only this project's workflow can publish", async () => {
  for (const authorization of [undefined, "Bearer x", "Bearer a.b.c"]) {
    const answer = await app.mf.dispatchFetch("https://finda.test/_publish/index.html", { method: "PUT", body: "x", headers: authorization ? { authorization } : {} });
    assert.equal(answer.status, 403);
  }
});

test("pages carry a strict security policy", async () => {
  const { gzipSync } = await import("node:zlib");
  await app.site.put("index.html", gzipSync("<p>hi</p>"), { metadata: { type: "text/html; charset=utf-8", hash: "abc" } });
  const answer = await app.get("/");
  assert.equal(await answer.text(), "<p>hi</p>");
  assert.match(answer.headers.get("content-security-policy"), /script-src 'self'.*frame-src https:\/\/www\.youtube-nocookie\.com;/);
  assert.equal((await app.get("/nothing")).status, 404);
});
