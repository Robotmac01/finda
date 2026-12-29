import { DurableObject } from "cloudflare:workers";
import { makeKey, openHalf, pass } from "./push.js";
import { encodeAddress, fromBase64, hex, invoke, toBase64, transaction, val } from "./xdr.js";

const GIFT = 200_000_000n; // 20 test dollars, with 7 decimals
const MAX_FEE = 50_000_000; // 5 test XLM
const BASE_FEE = 100_000;
const BUSY = -32004; // the public server's "queue full, retry later"

/**
 * Pays network fees so that people need no XLM. It makes its own testnet key the
 * first time it runs. One object holds the key because its payments must be sent
 * one after another: each uses the next number in the account's sequence.
 */
export class Sponsor extends DurableObject {
  queue = Promise.resolve();

  async key() {
    const { storage } = this.ctx;
    let pair = await storage.get("key");
    if (!pair) {
      const made = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
      pair = {
        secret: new Uint8Array(await crypto.subtle.exportKey("pkcs8", made.privateKey)),
        open: new Uint8Array(await crypto.subtle.exportKey("raw", made.publicKey)),
      };
      await storage.put("key", pair);
    }
    return { ...pair, address: encodeAddress("G", pair.open) };
  }

  /** The key that signs alerts. It is made once, because phones remember it. */
  async pushKey() {
    const { storage } = this.ctx;
    let pair = await storage.get("push");
    if (!pair) await storage.put("push", pair = await makeKey());
    return pair;
  }
  async pushAddress() { return openHalf(await this.pushKey()); }
  async pushPass(audience, contact) { return pass(await this.pushKey(), audience, contact); }

  /** The sponsor's address, topped up from the testnet faucet if it is new or was reset. */
  async address() {
    const { address } = await this.key();
    if (await this.sequence(address) === null) {
      const answer = await fetch(`${this.env.FRIENDBOT_URL}/?addr=${address}`);
      if (!answer.ok && await this.sequence(address) === null) throw new Error("The testnet faucet did not answer");
    }
    return address;
  }

  async sequence(address) {
    const answer = await fetch(`${this.env.HORIZON_URL}/accounts/${address}`);
    if (answer.status === 404) return null;
    if (!answer.ok) throw new Error("Stellar did not answer. Try again");
    return BigInt((await answer.json()).sequence);
  }

  async rpc(method, params) {
    for (let tries = 1; ; tries++) {
      const answer = await fetch(this.env.RPC_URL, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const full = answer.status === 429 || answer.status === 503;
      const { result, error } = full ? { error: { code: BUSY } } : await answer.json();
      if (!error) return result;
      if (error.code !== BUSY) throw new Error(error.message);
      if (tries === 5) throw new Error("Stellar testnet is very busy. Wait a moment, then try again");
      await new Promise((done) => setTimeout(done, tries * Number(this.env.POLL_MS ?? 1000)));
    }
  }

  /** Sends one action and waits for the network's answer. */
  submit(func, auth) {
    const work = this.queue.then(() => this.send(fromBase64(func), auth.map(fromBase64)));
    this.queue = work.catch(() => {});
    return work.catch((error) => ({ error: error.message }));
  }

  /** Gives an account 20 test dollars, once. */
  async gift(address, token) {
    const key = `gift:${token}:${address}`;
    if (await this.ctx.storage.get(key)) return { already: true };
    await this.ctx.storage.put(key, true);
    const func = invoke(token, "mint", [val.address(address), val.i128(GIFT)]);
    const work = this.queue.then(() => this.send(func, null));
    this.queue = work.catch(() => {});
    try {
      const sent = await work;
      if (sent.error) await this.ctx.storage.delete(key);
      return sent;
    } catch (error) {
      await this.ctx.storage.delete(key);
      return { error: error.message };
    }
  }

  async send(func, auth) {
    const { secret, open } = await this.key();
    const address = await this.address();
    const known = await this.ctx.storage.get("sequence");
    const seen = await this.sequence(address);
    // Horizon can be a moment behind the payment we have just made.
    const last = known && known > seen && known - seen < 5n ? known : seen;
    const build = (fee, resources, approvals) => transaction({
      source: open, sequence: last + 1n, fee, resources, func, auth: approvals,
      expires: Math.floor(Date.now() / 1000) + 60, network: this.env.NETWORK,
    });
    // Empty resources are allowed while asking for the price.
    const draft = await build(BASE_FEE, new Uint8Array(4 + 4 + 4 + 4 + 4 + 4 + 8), auth ?? []);
    const quote = await this.rpc("simulateTransaction", { transaction: toBase64(draft.signed(new Uint8Array(64))) });
    if (quote.error) return { error: quote.error };
    const fee = BASE_FEE + Number(quote.minResourceFee);
    if (!(fee <= MAX_FEE)) return { error: "This action costs too much to sponsor" };
    // Only our own gift may lean on the sponsor's approval, so only it takes the suggested ones.
    const approvals = auth ?? (quote.results?.[0]?.auth ?? []).map(fromBase64);
    const final = await build(fee, fromBase64(quote.transactionData), approvals);
    const key = await crypto.subtle.importKey("pkcs8", secret, "Ed25519", false, ["sign"]);
    const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", key, final.hash));
    const hash = hex(final.hash);
    const sent = await this.rpc("sendTransaction", { transaction: toBase64(final.signed(signature)) });
    if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") {
      await this.ctx.storage.delete("sequence");
      return { error: `The network refused it: ${sent.errorResultXdr ?? sent.status}` };
    }
    await this.ctx.storage.put("sequence", last + 1n);
    for (let i = 0; i < 40; i++) {
      await new Promise((done) => setTimeout(done, Number(this.env.POLL_MS ?? 1000)));
      const { status } = await this.rpc("getTransaction", { hash });
      if (status === "SUCCESS") return { hash };
      if (status === "FAILED") return { hash, error: "The network ran it and it failed" };
    }
    return { hash, error: "No answer from the network yet. Check before trying again" };
  }
}
