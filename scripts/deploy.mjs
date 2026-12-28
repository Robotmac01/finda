// Sets Finda up on Stellar testnet from nothing, then runs every way a reward can
// end. Testnet is wiped from time to time, and this one command brings it all back.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Address, Asset, Operation, nativeToScVal, scValToNative } from "@stellar/stellar-sdk";
import { journey } from "./journey.mjs";
import { NETWORK, newAccount, send } from "./network.mjs";

const SITE = process.env.SITE_URL ?? "https://finda.mobin-api.workers.dev";
const WASM = process.env.WASM ?? "target/wasm32v1-none/release/finda.wasm";
const address = (value) => new Address(value).toScVal();

const wasm = readFileSync(WASM);
const sponsor = (await (await fetch(`${SITE}/api/sponsor`)).json()).address;
console.log(`Fees are paid by ${sponsor}`);

const [issuer, charity] = await Promise.all([newAccount(), newAccount()]);
const asset = new Asset("TESTUSD", issuer.publicKey());
const token = asset.contractId(NETWORK);
await send(charity, Operation.changeTrust({ asset }));
await send(issuer, Operation.createStellarAssetContract({ asset }));
console.log(`Test dollars: ${token}`);

const uploaded = await send(issuer, Operation.uploadContractWasm({ wasm }));
const wasmHash = createHash("sha256").update(wasm).digest();
const made = await send(issuer, Operation.createCustomContract({
  address: new Address(issuer.publicKey()), wasmHash,
  constructorArgs: [address(token), nativeToScVal([new Address(charity.publicKey())])],
}));
const contract = scValToNative(made.value);
console.log(`Contract: ${contract}`);

const mint = (to) => send(issuer, Operation.invokeContractFunction({ contract: token, function: "mint", args: [address(to), nativeToScVal(200_000_000n, { type: "i128" })] }));
const { steps, proof } = await journey({ contract, asset, fund: mint });

// From here on only the sponsor can hand out test dollars.
await send(issuer, Operation.invokeContractFunction({ contract: token, function: "set_admin", args: [address(sponsor)] }));

const deployment = {
  network: "testnet", contract, token, asset: `${asset.getCode()}:${asset.getIssuer()}`, sponsor,
  charities: [{ name: "Test charity account", address: charity.publicKey() }],
  wasmHash: wasmHash.toString("hex"), deployedAt: new Date().toISOString(),
  transactions: { upload: uploaded.hash, deploy: made.hash }, steps, proof,
};
writeFileSync("deployment.json", JSON.stringify(deployment, null, 2));
console.log(JSON.stringify(deployment, null, 2));
