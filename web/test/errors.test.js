import assert from "node:assert/strict";
import test from "node:test";
import { plain, reason, told } from "../src/dom.js";

test("a stranger's error is never shown", () => {
  for (const raw of ["HostError: Error(Auth, InvalidAction) at CABC0xdeadbeef", "r.contractId is not a function", "Cannot read properties of undefined (reading 'finder')",
    "AAAAAgAAAAB txBadSeq", "Request failed with status code 500", "", undefined, null, { code: -32603, message: "internal" }]) {
    assert.equal(plain(raw instanceof Object ? raw : new Error(raw)), "That did not work. Try again in a moment.");
  }
});

test("known problems get a useful sentence", () => {
  assert.match(plain(new Error("NotAllowedError: The operation either timed out or was not allowed.")), /fingerprint check was closed/);
  assert.match(plain(new TypeError("Failed to fetch")), /No connection/);
  assert.match(plain({ code: -32004, message: "preflight queue full; retry later" }), /very busy/);
  assert.equal(plain(new Error("HostError: Error(Contract, #8)")), reason(8));
  assert.equal(plain(told("Give it a name.")), "Give it a name.");
});

test("too little money is not mistaken for a refusal with the same number", () => {
  assert.match(plain(new Error("HostError: Error(Contract, #10) data: balance is not sufficient to spend")), /not enough money/);
});
