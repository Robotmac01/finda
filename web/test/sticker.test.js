import assert from "node:assert/strict";
import { test } from "node:test";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { newSecret, openSticker } from "../src/sticker.js";

const contract = StrKey.encodeContract(new Uint8Array(32).fill(1));
const person = () => Keypair.random().publicKey();

test("a sticker opens from its link text, and nothing else does", () => {
  assert.equal(openSticker(newSecret()).id.length, 64);
  for (const bad of ["", undefined, "abc", `${newSecret()}x`, "!".repeat(43)]) assert.equal(openSticker(bad), null);
});

test("each proof names one finder and one case", () => {
  const sticker = openSticker(newSecret());
  const finder = person();
  const proof = String(sticker.foundProof(contract, 1, finder));
  assert.equal(String(sticker.foundProof(contract, 1, finder)), proof);
  assert.notEqual(String(sticker.foundProof(contract, 2, finder)), proof);
  assert.notEqual(String(sticker.foundProof(contract, 1, person())), proof);
});

test("messages open only with the same sticker", async () => {
  const sticker = openSticker(newSecret());
  const { box } = await sticker.seal({ text: "I have your bag" });
  assert.equal((await openSticker(sticker.secret).unseal(box)).text, "I have your bag");
  assert.equal(await openSticker(newSecret()).unseal(box), null);
  assert.equal(await sticker.unseal(`${box.slice(0, -8)}AAAAAAA=`), null);
});
