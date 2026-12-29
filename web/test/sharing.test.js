import assert from "node:assert/strict";
import { test } from "node:test";
import { wrap } from "../src/art.js";
import { LOOKS, moodOf } from "../src/face.js";
import { mapLink } from "../src/place.js";
import { publicLink, readPublic } from "../src/public.js";
import { newSecret, openSticker, readLink } from "../src/sticker.js";
import { lines } from "../src/talk.js";

const measure = (text) => [...text].length;

test("a poster's link names the sticker, and never holds its key", () => {
  const sticker = openSticker(newSecret());
  const link = publicLink("https://finda.test", sticker.id, "Kọ́lá's black backpack 🎒", 2);
  assert.ok(!link.includes(sticker.secret));
  assert.deepEqual(readPublic(new URL(link).hash), { id: sticker.id, mood: 2, name: "Kọ́lá's black backpack 🎒" });
  assert.equal(openSticker(new URL(link).hash.slice(1)), null);
});

test("a damaged or made-up poster link is handled", () => {
  const id = "ab".repeat(32);
  const short = Buffer.from(id, "hex").toString("base64url");
  assert.equal(readPublic(`#${short}`).id, id);
  for (const bad of ["", "#", "#zz", `#${short}x`, `#${short}.<b>`]) assert.equal(readPublic(bad), null);
  assert.equal(readPublic(`#${short}`).name, "Someone's item");
  assert.equal(readPublic(`#${short}.____`).name, "Someone's item");
  assert.equal(measure(readPublic(new URL(publicLink("https://finda.test", id, "x".repeat(150), 0)).hash).name), 40);
});

test("a sticker's link carries its mood, and older stickers still open", () => {
  const secret = newSecret();
  assert.deepEqual(readLink(`#${secret}.3`), { secret, mood: 3 });
  assert.deepEqual(readLink(`#${secret}`), { secret, mood: undefined });
  assert.ok(openSticker(readLink(`#${secret}.3`).secret));
  const { id } = openSticker(secret);
  assert.equal(moodOf(id, 3), 3);
  assert.ok(LOOKS[moodOf(id, 9)] && LOOKS[moodOf(id)]);
});

test("a map opens only for a real place", () => {
  assert.equal(mapLink({ lat: 6.6018, lon: 3.3515 }), "https://www.google.com/maps/search/?api=1&query=6.6018,3.3515");
  for (const bad of [undefined, {}, { lat: "6,evil", lon: 3 }, { lat: 91, lon: 0 }, { lat: 0, lon: -181 }, { lat: NaN, lon: 0 }]) assert.equal(mapLink(bad), null);
});

test("long names fit on a poster", () => {
  assert.deepEqual(wrap(measure, "Black backpack", 20), ["Black backpack"]);
  assert.deepEqual(wrap(measure, "Black leather backpack", 14), ["Black leather", "backpack"]);
  assert.deepEqual(wrap(measure, "one two three four five", 8), ["one two", "three…"]);
  for (const line of wrap(measure, "x".repeat(40), 10)) assert.ok(measure(line) <= 10, line);
  assert.deepEqual(wrap(measure, "", 10), [""]);
});

test("the character always has something to say", () => {
  for (const look of LOOKS.keys()) for (const state of [undefined, { reward: "$5" }, { claimed: true }, { home: true }]) assert.ok(lines(look, state).every((line) => line.length > 5));
  assert.match(lines(0, { reward: "$5" })[1], /\$5/);
});
