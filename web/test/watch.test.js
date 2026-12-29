import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { mark, watch } from "../src/app/watch.js";

let page;
beforeEach(() => { page = Object.assign(new EventTarget(), { hidden: false, activeElement: null }); globalThis.document = page; });
const node = () => ({ isConnected: true });
const wake = async () => { page.dispatchEvent(new Event("visibilitychange")); await new Promise(setImmediate); };

test("a sticker's mark changes with its case and its status", () => {
  assert.equal(mark(null), "0:none");
  assert.equal(mark({ cases: 1, latest: { status: "Open" } }), "1:Open");
  assert.notEqual(mark({ cases: 2, latest: { status: "Open" } }), "1:Open");
});

test("a screen is redrawn once, and only when something changed", async () => {
  let now = "1:Open", drawn = 0;
  watch(node(), "1:Open", async () => now, async () => { drawn++; });
  await wake();
  assert.equal(drawn, 0);
  now = "1:Claimed";
  await wake();
  await wake();
  assert.equal(drawn, 1);
});

test("a message being written is not thrown away", async () => {
  let drawn = 0;
  watch(node(), "1:Open", async () => "1:Claimed", async () => { drawn++; });
  page.activeElement = { value: "I am at the", matches: () => true };
  await wake();
  assert.equal(drawn, 0);
  page.activeElement = null;
  await wake();
  assert.equal(drawn, 1);
});

test("a screen that was closed is left alone", async () => {
  const gone = node();
  let reads = 0;
  watch(gone, "1:Open", async () => { reads++; return "1:Claimed"; }, async () => assert.fail("redrawn"));
  gone.isConnected = false;
  await wake();
  assert.equal(reads, 0);
});
