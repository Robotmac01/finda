// Runs Finda on this computer, against the real contract on Stellar testnet.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { Miniflare } from "miniflare";

const LIVE = "https://finda.mobin-api.workers.dev";
const port = Number(process.env.PORT ?? 8787);
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));

execFileSync(process.execPath, ["web/build.mjs"], { stdio: "inherit", cwd: new URL("..", import.meta.url) });

// Only the live site holds the key that makes test dollars, so gifts are asked for there.
const local = `
import worker from "./worker.js";
export { Sponsor, Mailbox } from "./worker.js";
export default { async fetch(request, env, ctx) {
  if (new URL(request.url).pathname !== "/api/gift") return worker.fetch(request, env, ctx);
  return fetch("${LIVE}/api/gift", { method: "POST", headers: { "content-type": "application/json" }, body: await request.text() });
} };`;

const { vars, compatibility_date } = JSON.parse(read("wrangler.json"));
const names = ["worker.js", "sponsor.js", "mailbox.js", "push.js", "github.js", "xdr.js"];
const mf = new Miniflare({
  host: "localhost", port, compatibilityDate: compatibility_date, modulesRoot: "/",
  modules: [{ type: "ESModule", path: "local.js", contents: local },
    ...names.map((path) => ({ type: "ESModule", path, contents: read(`api/${path}`).toString() }))],
  kvNamespaces: ["SITE"], bindings: vars,
  durableObjects: { SPONSOR: { className: "Sponsor", useSQLite: true }, MAILBOX: { className: "Mailbox", useSQLite: true } },
});
const site = await mf.getKVNamespace("SITE");
const put = (name, type, body, plain) => site.put(name, plain ? body : gzipSync(body), {
  metadata: { type, plain, hash: createHash("sha256").update(body).digest("hex").slice(0, 20) } });
await put("deployment.json", "application/json", read("deployment.json"), true);
for (const [name, type] of Object.entries(JSON.parse(read("web/dist/files.json")))) await put(name, type, read(`web/dist/${name}`));
console.log(`Finda is running at http://localhost:${port}`);
