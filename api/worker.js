// Serves the site, pays fees for Finda's own actions, and passes on messages it cannot read.
import { githubKeys, trusted } from "./github.js";
import { decodeAddress, describe, fromBase64, hex, sha256, usesSponsor } from "./xdr.js";
export { Sponsor } from "./sponsor.js";
export { Mailbox } from "./mailbox.js";

const ACTIONS = new Set(["register", "lost", "cancel", "found", "pay", "give_up", "donate"]);
const PAGES = { "/": "index.html", "/app": "app.html", "/t": "sticker.html", "/proof": "proof.html" };

const SAFE = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=31536000",
  "permissions-policy": "camera=(self), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
};
const json = (body, status = 200) => Response.json(body, { status, headers: { ...SAFE, "cache-control": "no-store" } });
const refuse = (error, status = 400) => json({ success: false, error }, status);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/_publish/")) return await publish(request, env, url);
      if (url.pathname.startsWith("/api/")) return await api(request, env, url);
      if (request.method !== "GET" && request.method !== "HEAD") return refuse("Not allowed", 405);
      return await page(request, env, url);
    } catch (error) {
      console.error(error);
      return refuse("Something went wrong here. Try again", 500);
    }
  },
};

const sponsor = (env) => env.SPONSOR.getByName("sponsor");
const deployment = (env) => env.SITE.get("deployment.json", { type: "json", cacheTtl: 60 });

async function api(request, env, url) {
  if (url.pathname === "/api/sponsor" && request.method === "GET") return json({ address: await sponsor(env).address() });
  const box = /^\/api\/messages\/([0-9a-f]{64})$/.exec(url.pathname)?.[1];
  if (box && request.method === "GET") return json(await env.MAILBOX.getByName(box).list());
  if (request.method !== "POST") return refuse("Not found", 404);

  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return refuse("This address only serves Finda", 403);
  if (env.LIMIT && !(await env.LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "none" })).success) {
    return refuse("Too many requests. Wait a minute, then try again", 429);
  }
  const text = await request.text();
  if (text.length > 60_000) return refuse("Too large", 413);
  let body;
  try { body = JSON.parse(text); } catch { return refuse("Not JSON"); }

  if (box) return message(env, box, body);
  if (url.pathname === "/api/relay") return relay(env, body);
  if (url.pathname === "/api/gift") return gift(env, body);
  return refuse("Not found", 404);
}

const SAYABLE = /^(Stellar |No answer from the network|This action costs)/;
/** The contract's numbered refusals and our own sentences may leave. Anything else stays in the log. */
function safe(error) {
  if (/balance is not sufficient|not within the allowed range/i.test(error)) return "There is not enough money in this account";
  const code = /Error\(Contract, #\d+\)/.exec(error)?.[0];
  if (code || SAYABLE.test(error)) return code ?? error;
  console.warn(error);
  return "Stellar did not accept that. Try again";
}

/** Checks that a request is one of Finda's own actions, then pays for it. */
async function relay(env, { func, auth }) {
  const isText = (value) => typeof value === "string" && /^[A-Za-z0-9+/]+=*$/.test(value);
  if (!isText(func) || !Array.isArray(auth) || auth.length > 4 || !auth.every(isText)) return refuse("Bad request");
  const wanted = describe(fromBase64(func));
  const live = await deployment(env);
  const allowed = wanted?.type === "create" ? wanted.wasm === env.WALLET_WASM
    : wanted?.type === "call" && live && (
      (wanted.contract === live.contract && ACTIONS.has(wanted.name)) || (wanted.contract === live.token && wanted.name === "transfer"));
  if (!allowed) return refuse("Finda only pays for its own actions", 403);
  if (auth.some((approval) => usesSponsor(fromBase64(approval)))) return refuse("The sponsor does not approve actions", 403);
  const { hash, error } = await sponsor(env).submit(func, auth);
  return error ? json({ success: false, error: safe(error), hash }, 422) : json({ success: true, hash, status: "confirmed" });
}

async function gift(env, { address }) {
  if (!decodeAddress(address)) return refuse("That is not a Stellar address");
  const live = await deployment(env);
  if (!live) return refuse("Not deployed yet", 503);
  const { hash, already, error } = await sponsor(env).gift(address, live.token);
  return error ? json({ success: false, error: safe(error) }, 422) : json({ success: true, hash, already });
}

/** Only someone holding the sticker can write, because its key must sign the message. */
async function message(env, tag, { box, proof }) {
  if (typeof box !== "string" || box.length > 3000 || !/^[A-Za-z0-9+/]+=*$/.test(box) || typeof proof !== "string") return refuse("Bad message");
  const open = Uint8Array.from(tag.match(/../g), (pair) => parseInt(pair, 16));
  let valid = false;
  try {
    const key = await crypto.subtle.importKey("raw", open, "Ed25519", false, ["verify"]);
    valid = await crypto.subtle.verify("Ed25519", key, fromBase64(proof), new TextEncoder().encode(`finda:message${box}`));
  } catch { /* not a key or not a signature */ }
  if (!valid) return refuse("Scan the sticker to write to its owner", 403);
  await env.MAILBOX.getByName(tag).add(box);
  return json({ success: true });
}

async function page(request, env, url) {
  const name = PAGES[url.pathname.replace(/(.)\/$/, "$1")] ?? url.pathname.slice(1);
  const asset = name.startsWith("a/");
  // The store also remembers misses for this long, so keep it short. Browsers keep assets for good.
  let found = await env.SITE.getWithMetadata(name, { type: "stream", cacheTtl: 60 });
  let status = 200;
  if (!found.value) {
    if (asset) return refuse("Not found", 404);
    found = await env.SITE.getWithMetadata("404.html", { type: "stream" });
    status = 404;
    if (!found.value) return refuse("Not found", 404);
  }
  const { type, hash, plain } = found.metadata;
  const headers = new Headers({ ...SAFE, "content-type": type,
    "cache-control": asset ? "public, max-age=31536000, immutable" : "no-cache" });
  if (type.startsWith("text/html")) headers.set("content-security-policy", policy(env));
  if (!asset && status === 200) headers.set("etag", `"${hash}"`);
  if (!asset && status === 200 && request.headers.get("if-none-match")?.includes(hash)) return new Response(null, { status: 304, headers });
  if (plain) return new Response(request.method === "HEAD" ? null : found.value, { status, headers });
  headers.set("content-encoding", "gzip");
  headers.set("vary", "accept-encoding");
  return new Response(request.method === "HEAD" ? null : found.value, { status, headers, encodeBody: "manual" });
}

const policy = (env) => ["default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  "img-src 'self' data: blob: https://images.unsplash.com", `connect-src 'self' ${new URL(env.RPC_URL).origin} https://testnet.mercurydata.app`, "media-src 'self' blob:",
  "base-uri 'none'", "form-action 'self' https://github.com", "frame-ancestors 'none'"].join("; ");

async function publish(request, env, url) {
  if (request.method !== "PUT") return refuse("Not allowed", 405);
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!await trusted(token, env, githubKeys)) return refuse("Not allowed", 403);
  const name = url.pathname.slice("/_publish/".length);
  if (!/^(a\/[\w.-]+|(index|app|sticker|proof|404)\.html|deployment\.json)$/.test(name)) return refuse("Bad name");
  const body = await request.arrayBuffer();
  const digest = hex(await sha256(body));
  if (digest !== request.headers.get("x-sha256")) return refuse("The file was damaged on the way");
  const metadata = { type: request.headers.get("x-type"), hash: digest.slice(0, 20), plain: name === "deployment.json" };
  await env.SITE.put(name, body, { metadata });
  return json({ stored: name, bytes: body.byteLength });
}
