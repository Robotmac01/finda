import assert from "node:assert/strict";
import { test } from "node:test";
import { Account, Address, Asset, Keypair, nativeToScVal, Networks, Operation, SorobanDataBuilder, TransactionBuilder } from "@stellar/stellar-sdk";
import * as X from "../xdr.js";
import { contract, WALLET_WASM } from "./harness.js";

const same = (ours, theirs) => assert.equal(X.toBase64(ours), theirs.toXdr("base64"));
const hostFunction = (operation) => operation.body.invokeHostFunctionOp.hostFunction;

test("addresses match the official SDK", () => {
  for (let i = 0; i < 50; i++) {
    const pair = Keypair.random();
    assert.equal(X.encodeAddress("G", pair.rawPublicKey()), pair.publicKey());
    assert.deepEqual([...X.decodeAddress(pair.publicKey()).key], [...pair.rawPublicKey()]);
  }
  assert.equal(X.decodeAddress(contract(3)).kind, "C");
});

test("a mistyped address is refused", () => {
  const good = Keypair.random().publicKey();
  for (const bad of [good.slice(1), `${good.slice(0, 20)}${good[20] === "A" ? "B" : "A"}${good.slice(21)}`, "", null, 5]) assert.equal(X.decodeAddress(bad), null);
});

test("values match the official SDK", () => {
  same(X.val.address(contract(4)), new Address(contract(4)).toScVal());
  const person = Keypair.random().publicKey();
  same(X.val.address(person), new Address(person).toScVal());
  for (const amount of [0n, 1n, 200_000_000n, 2n ** 64n, 2n ** 100n, -1n]) same(X.val.i128(amount), nativeToScVal(amount, { type: "i128" }));
});

test("a contract call matches the official SDK, and is described correctly", () => {
  for (const name of ["pay", "lost", "give_up", "transfer"]) {
    const theirs = hostFunction(Operation.invokeContractFunction({ contract: contract(1), function: name, args: [new Address(contract(2)).toScVal(), nativeToScVal(7n, { type: "i128" })] }));
    const ours = X.invoke(contract(1), name, [X.val.address(contract(2)), X.val.i128(7)]);
    same(ours, theirs);
    assert.deepEqual(X.describe(ours), { type: "call", contract: contract(1), name, tag: null });
  }
  const sticker = new Uint8Array(32).fill(171);
  const claim = hostFunction(Operation.invokeContractFunction({ contract: contract(1), function: "found", args: [nativeToScVal(sticker, { type: "bytes" }), nativeToScVal(1, { type: "u32" })] }));
  assert.equal(X.describe(X.fromBase64(claim.toXdr("base64"))).tag, "ab".repeat(32));
});

test("a new account is described by the code it runs", () => {
  const made = hostFunction(Operation.createCustomContract({ address: new Address(Keypair.random().publicKey()), wasmHash: X.fromBase64(btoa(String.fromCharCode(...Buffer.from(WALLET_WASM, "hex")))), salt: new Uint8Array(32) }));
  assert.deepEqual(X.describe(X.fromBase64(made.toXdr("base64"))), { type: "create", wasm: WALLET_WASM });
});

test("anything else is not understood", () => {
  const token = hostFunction(Operation.createStellarAssetContract({ asset: new Asset("TEST", Keypair.random().publicKey()) }));
  assert.equal(X.describe(X.fromBase64(token.toXdr("base64"))), null);
  const upload = hostFunction(Operation.uploadContractWasm({ wasm: new Uint8Array(40) }));
  assert.equal(X.describe(X.fromBase64(upload.toXdr("base64"))), null);
  assert.equal(X.describe(new Uint8Array(3)), null);
});

test("a whole transaction, its hash and its signature match the official SDK", async () => {
  const pair = Keypair.random();
  const resources = new SorobanDataBuilder().setResourceFee(1234).build();
  const expires = 2_000_000_000;
  const operation = Operation.invokeContractFunction({ contract: contract(1), function: "donate", args: [] });
  const theirs = new TransactionBuilder(new Account(pair.publicKey(), "41"), { fee: "5000", networkPassphrase: Networks.TESTNET, timebounds: { minTime: 0, maxTime: expires } })
    .addOperation(operation).setSorobanData(resources).build();
  const ours = await X.transaction({
    source: pair.rawPublicKey(), sequence: 42n, fee: Number(theirs.fee), expires, auth: [], network: Networks.TESTNET,
    func: X.invoke(contract(1), "donate", []), resources: X.fromBase64(resources.toXdr("base64")),
  });
  assert.equal(X.hex(ours.hash), Buffer.from(theirs.hash()).toString("hex"));
  theirs.sign(pair);
  assert.equal(X.toBase64(ours.signed(pair.sign(ours.hash))), theirs.toXDR());
});
