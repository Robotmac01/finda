// Builds the site into web/dist. Each asset is named after its contents.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const src = (name) => readFileSync(`web/src/${name}`, "utf8");
const files = new Map();
const asset = (name, type, content) => {
  const dot = name.lastIndexOf(".");
  const named = `${name.slice(0, dot)}.${createHash("sha256").update(content).digest("hex").slice(0, 12)}${name.slice(dot)}`;
  files.set(`a/${named}`, { type, content });
  return named;
};
const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (_, key) => { if (!(key in values)) throw new Error(`Missing ${key}`); return values[key]; });
const JS = "text/javascript; charset=utf-8", CSS = "text/css; charset=utf-8", HTML = "text/html; charset=utf-8";

const font = asset("host.woff2", "font/woff2", readFileSync("node_modules/@fontsource-variable/host-grotesk/files/host-grotesk-latin-wght-normal.woff2"));
const icon = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1b1411"/><g fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M46 20A20 20 0 1 0 52 34" stroke="#faf5f0"/><path d="M22 32l10 10L56 16" stroke="#33cc7a"/></g></svg>');

// The app's screens reuse the landing page's own colours, type and buttons.
const landing = src("index.html");
const part = (name) => {
  const found = new RegExp(`<style data-8b-part="${name}">([\\s\\S]*?)</style>`).exec(landing);
  if (!found) throw new Error(`The template has no part called ${name}`);
  return found[1];
};
const face = `@font-face { font-family: "Host Grotesk"; src: url(/a/${font}) format("woff2"); font-weight: 300 800; font-display: swap; }`;
const css = asset("app.css", CSS, [face, ...["layers", "tokens", "base", "system"].map(part), src("ui.css")].join("\n"));

const bundle = await build({
  entryPoints: ["app", "found", "proof"].map((name) => `web/src/${name}.js`), outdir: "web/dist/a", entryNames: "[name].[hash]", chunkNames: "shared.[hash]",
  bundle: true, splitting: true, format: "esm", minify: true, target: "es2022", platform: "browser", write: false, metafile: true, legalComments: "none",
});
const scripts = {};
for (const file of bundle.outputFiles) {
  const name = file.path.split("/").pop();
  files.set(`a/${name}`, { type: JS, content: file.contents });
  scripts[name.split(".")[0]] = name;
}

files.set("index.html", { type: HTML, content: fill(landing, { font, icon, linea: asset("linea.js", JS, src("linea.js")) }) });
const page = (file, values) => files.set(file, { type: HTML, content: fill(src("shell.html"), { font, icon, css, robots: "index", ...values }) });
page("app.html", { title: "My things: Finda", description: "Make stickers for your things, and lock a reward when one goes missing.", script: scripts.app, link: "/proof", label: "Proof", loading: "Opening your things." });
page("sticker.html", { title: "You found something: Finda", description: "Return a lost item and collect its reward.", robots: "noindex", script: scripts.found, link: "/app", label: "My things", loading: "Looking up this sticker on Stellar." });
page("proof.html", { title: "Try to cheat it: Finda", description: "Test Finda's contract yourself on Stellar testnet. No account needed.", script: scripts.proof, link: "/app", label: "Make a sticker", loading: "Reading the contract on Stellar." });
files.set("404.html", { type: HTML, content: fill(src("404.html"), { css }) });

rmSync("web/dist", { recursive: true, force: true });
mkdirSync("web/dist/a", { recursive: true });
for (const [name, { content }] of files) writeFileSync(`web/dist/${name}`, content);
writeFileSync("web/dist/files.json", JSON.stringify(Object.fromEntries([...files].map(([name, { type }]) => [name, type]))));
console.log(`Built ${files.size} files`);
