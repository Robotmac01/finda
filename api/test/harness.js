import http from "node:http";
import { readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { Keypair, Networks, SorobanDataBuilder, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";

export const WALLET_WASM = "ab".repeat(32);
export const contract = (n) => StrKey.encodeContract(new Uint8Array(32).fill(n));
export const LIVE = { contract: contract(1), token: contract(2) };

/** Stands in for Stellar. It checks each transaction with the official SDK, as the network would. */
export async function network() {
  const accounts = new Map(), sent = [], state = { price: "1000", refuse: false, busy: 0 };
  const read = (envelope) => TransactionBuilder.fromXDR(envelope, Networks.TESTNET);
  const answers = {
    simulateTransaction: ({ transaction }) => {
      read(transaction);
      if (state.refuse) return { error: state.refuse === true ? "HostError: Error(Contract, #8)" : state.refuse };
      return { transactionData: new SorobanDataBuilder().setResourceFee(state.price).build().toXdr("base64"), minResourceFee: state.price, results: [{ auth: [], xdr: "AAAAAQ==" }] };
    },
    sendTransaction: ({ transaction }) => {
      const tx = read(transaction);
      const known = accounts.get(tx.source);
      const signed = Keypair.fromPublicKey(tx.source).verify(tx.hash(), tx.signatures[0].signature.toBytes?.() ?? tx.signatures[0].signature);
      if (!signed) return { status: "ERROR", errorResultXdr: "bad signature" };
      if (BigInt(tx.sequence) !== known + 1n) return { status: "ERROR", errorResultXdr: "bad sequence" };
      accounts.set(tx.source, known + 1n);
      sent.push(tx);
      return { status: "PENDING", hash: Buffer.from(tx.hash()).toString("hex") };
    },
    getTransaction: ({ hash }) => ({ status: sent.some((tx) => Buffer.from(tx.hash()).toString("hex") === hash) ? "SUCCESS" : "NOT_FOUND" }),
  };
  const server = http.createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const url = new URL(req.url, "http://x");
    if (url.searchParams.has("addr")) { accounts.set(url.searchParams.get("addr"), 100n); return res.end("{}"); }
    if (url.pathname.startsWith("/accounts/")) {
      const sequence = accounts.get(url.pathname.split("/")[2]);
      if (sequence === undefined) { res.statusCode = 404; return res.end("{}"); }
      return res.end(JSON.stringify({ sequence: String(sequence) }));
    }
    const { method, params } = JSON.parse(body);
    let result, error;
    if (state.busy > 0) { state.busy--; return res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32004, message: "preflight queue full; retry later" } })); }
    try { result = answers[method](params); } catch (cause) { error = { message: cause.message }; }
    res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result, error }));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}`, sent, state, close: () => server.close() };
}

/** `outside` answers for every address but Stellar's stand-in. */
export async function start(url, live = LIVE, outside) {
  const names = ["worker.js", "sponsor.js", "mailbox.js", "push.js", "github.js", "xdr.js"];
  const mf = new Miniflare({
    modules: names.map((path) => ({ type: "ESModule", path, contents: readFileSync(new URL(`../${path}`, import.meta.url), "utf8") })),
    modulesRoot: "/", compatibilityDate: "2026-08-01", kvNamespaces: ["SITE"],
    durableObjects: { SPONSOR: { className: "Sponsor", useSQLite: true }, MAILBOX: { className: "Mailbox", useSQLite: true } },
    bindings: { RPC_URL: url, HORIZON_URL: url, FRIENDBOT_URL: url, NETWORK: Networks.TESTNET, WALLET_WASM, POLL_MS: "5", REPOSITORY: "a/b", REPOSITORY_ID: "1" },
    ...(outside && { outboundService: (request) => (request.url.startsWith(url) ? fetch(request.url, { method: request.method, headers: request.headers, body: request.body, duplex: "half" }) : outside(request)) }),
  });
  const site = await mf.getKVNamespace("SITE");
  if (live) await site.put("deployment.json", JSON.stringify(live));
  const post = async (path, body, headers = {}) => {
    const answer = await mf.dispatchFetch(`https://finda.test${path}`, { method: "POST", body: JSON.stringify(body), headers });
    return { status: answer.status, body: await answer.json() };
  };
  const get = async (path) => mf.dispatchFetch(`https://finda.test${path}`);
  return { mf, site, post, get };
}
