import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

const kept = new Map();
globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) };
globalThis.location = { hash: "" };
const { here, shelf } = await import("../src/app/session.js");
beforeEach(() => kept.clear());

test("a phone keeps its stickers in the order they were made", () => {
  shelf.add({ secret: "a", name: "Keys" });
  shelf.add({ secret: "b", name: "Bag" });
  assert.deepEqual(shelf.all().map(({ name }) => name), ["Keys", "Bag"]);
});

test("adding a sticker again updates it and makes no copy", () => {
  shelf.add({ secret: "a", name: "Keys" });
  shelf.add({ secret: "b", name: "Bag" });
  shelf.add({ secret: "a", name: "House keys", look: 2 });
  assert.deepEqual(shelf.all(), [{ secret: "a", name: "House keys", look: 2 }, { secret: "b", name: "Bag" }]);
});

test("damaged storage reads as an empty phone", () => {
  kept.set("finda:things", "{not json");
  assert.deepEqual(shelf.all(), []);
});

test("a slow screen knows when the person has moved on", () => {
  location.hash = "#thing=1";
  const still = here();
  assert.ok(still());
  location.hash = "#poster=1";
  assert.ok(!still());
});
