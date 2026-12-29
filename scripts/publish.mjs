// Sends built files to the live site. GitHub vouches for this workflow, so no password is stored.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const SITE = process.env.SITE_URL ?? "https://finda.mobin-api.workers.dev";
const files = JSON.parse(existsSync("web/dist/files.json") ? readFileSync("web/dist/files.json", "utf8") : "{}");

async function token() {
  const answer = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=finda-site`, { headers: { authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
  return (await answer.json()).value;
}
async function put(name, type, body) {
  const answer = await fetch(`${SITE}/_publish/${name}`, { method: "PUT", body, headers: {
    authorization: `Bearer ${await token()}`, "x-type": type, "x-sha256": createHash("sha256").update(body).digest("hex") } });
  if (!answer.ok) throw new Error(`${name}: ${answer.status} ${await answer.text()}`);
  console.log(`Published ${name}, ${body.length} bytes`);
}

if (process.argv.includes("--server")) {
  // The server is one bundled file. It waits in the store until the Cloudflare account's owner installs it.
  const { build } = await import("esbuild");
  const { outputFiles: [{ contents }] } = await build({ entryPoints: ["api/worker.js"], bundle: true, write: false, format: "esm", target: "es2022", external: ["cloudflare:workers"], legalComments: "none" });
  await put("a/server.js", "text/javascript; charset=utf-8", gzipSync(contents, { level: 9 }));
} else if (process.argv.includes("--deployment")) {
  await put("deployment.json", "application/json", readFileSync("deployment.json"));
} else {
  // Pages go last, so they never point at something that is not there yet.
  // Never ask for a file before sending it: the site's store remembers "not found".
  for (const [name, type] of Object.entries(files).sort(([a], [b]) => b.startsWith("a/") - a.startsWith("a/"))) {
    await put(name, type, gzipSync(readFileSync(`web/dist/${name}`), { level: 9 }));
  }
}
