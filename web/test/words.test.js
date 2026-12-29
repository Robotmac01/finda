import assert from "node:assert/strict";
import { test } from "node:test";
import { past, status, summary, tone } from "../src/app/words.js";

const reward = 50_000_000n;
const state = (name, more = {}) => ({ latest: { status: name, reward, ...more } });

test("an owner is told what is happening to the reward", () => {
  assert.equal(status(state("Open")), "Lost. $5 is waiting");
  assert.match(status(state("Claimed", { deadline: 1_800_000_000n })), /^Found\. Pay \$5 by \S/);
  assert.equal(status(state("Paid")), "Returned");
  assert.equal(status(state("Donated")), "Given to charity");
});

test("a thing with no reward, or an unknown one, is safe", () => {
  for (const calm of [{}, { latest: null }, state("Returned"), state("Something new")]) {
    assert.equal(status(calm), "Safe");
    assert.equal(tone(calm), "calm");
  }
  assert.equal(summary(null), "Safe");
});

test("only a found thing asks its owner to act", () => {
  assert.equal(tone(state("Claimed")), "act");
  assert.equal(tone(state("Open")), "wait");
});

test("the history says where each reward went", () => {
  const said = ["Open", "Claimed", "Paid", "Donated", "Returned"].map((name) => past({ status: name, reward }));
  assert.deepEqual(said, ["Lost. $5 is waiting", "Found. $5 to pay", "Returned. You paid $5", "$5 went to charity", "$5 came back to you"]);
  assert.equal(past({ status: "Something new", reward }), "Safe");
});
