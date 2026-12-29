import assert from "node:assert/strict";
import test from "node:test";

const full = () => Response.json({ jsonrpc: "2.0", id: 1, error: { code: -32004, message: "preflight queue full; retry later" } });
const fine = () => Response.json({ jsonrpc: "2.0", id: 1, result: { status: "healthy", latestLedger: 5, oldestLedger: 1, ledgerRetentionWindow: 4 } });
const answers = [];
let asked = 0;
globalThis.fetch = async () => { asked++; return answers.shift()(); };
await import("../src/patient.js");
const { rpc } = await import("@stellar/stellar-sdk");

test("a full testnet server is asked again, by the official SDK too", async () => {
  answers.push(full, full, fine);
  asked = 0;
  const health = await new rpc.Server("https://soroban-testnet.stellar.org").getHealth();
  assert.equal(health.status, "healthy");
  assert.equal(asked, 3);
});

test("a refusal from the contract is not repeated", async () => {
  answers.push(() => Response.json({ jsonrpc: "2.0", id: 1, result: { error: "HostError: Error(Contract, #8)" } }));
  asked = 0;
  await fetch("https://soroban-testnet.stellar.org", { method: "POST", body: "{}" });
  assert.equal(asked, 1);
});

test("other addresses are left alone", async () => {
  answers.push(full);
  asked = 0;
  await fetch("https://example.org/");
  assert.equal(asked, 1);
});
