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

// Lets the app live on a home screen, which iPhones need before they allow alerts.
const icon192 = asset("icon.png", "image/png", readFileSync("web/src/icon-192.png")), icon512 = asset("icon.png", "image/png", readFileSync("web/src/icon-512.png"));
files.set("manifest.json", { type: "application/manifest+json", content: JSON.stringify({ name: "Finda", short_name: "Finda", start_url: "/app", scope: "/", display: "standalone", background_color: "#faf5f0", theme_color: "#faf5f0",
  icons: [[icon192, "192x192"], [icon512, "512x512"]].map(([file, sizes]) => ({ src: `/a/${file}`, sizes, type: "image/png" })) }) });
files.set("sw.js", { type: JS, content: fill(src("sw.js"), { icon192 }) });

// The app's screens reuse the landing page's own colours, type and buttons.
const stellar = src("stellar.svg").replace(/<title>.*?<\/title>/, "").replace('role="img"', 'aria-hidden="true" style="display:inline-block;width:1.15em;height:1.15em;margin:0;fill:currentColor;stroke:none;vertical-align:-.2em"');
const landing = src("index.html").replaceAll("{{stellar}}", stellar);
const part = (name) => {
  const found = new RegExp(`<style data-8b-part="${name}">([\\s\\S]*?)</style>`).exec(landing);
  if (!found) throw new Error(`The template has no part called ${name}`);
  return found[1];
};
const face = `@font-face { font-family: "Host Grotesk"; src: url(/a/${font}) format("woff2"); font-weight: 300 800; font-display: swap; }`;
const css = asset("app.css", CSS, [face, ...["layers", "tokens", "base", "system", "layout", "section:nav", "section:footer"].map(part), src("ui.css")].join("\n"));

const bundle = await build({
  entryPoints: ["app", "found", "proof", "lost"].map((name) => `web/src/${name}.js`), outdir: "web/dist/a", entryNames: "[name].[hash]", chunkNames: "shared.[hash]",
  bundle: true, splitting: true, format: "esm", minify: true, target: "es2022", platform: "browser", write: false, metafile: true, loader: { ".svg": "text" }, legalComments: "none",
});
const scripts = {};
for (const file of bundle.outputFiles) {
  const name = file.path.split("/").pop();
  files.set(`a/${name}`, { type: JS, content: file.contents });
  scripts[name.split(".")[0]] = name;
}

const nav = asset("nav.js", JS, src("nav.js"));
const early = asset("early.js", JS, src("early.js"));
const gate = asset("gate.js", JS, src("gate.js"));
files.set("index.html", { type: HTML, content: fill(landing, { font, icon, nav, gate, linea: asset("linea.js", JS, src("linea.js")) }) });
// The app has its own menu, in the landing page's design. The footer is for pages, not for the app.
const cut = (from, to) => landing.slice(landing.indexOf(from), landing.indexOf(to) + to.length);
const links = [["/app", "My things"], ["/proof", "Proof"], ["/", "About Finda"]].map(([to, name]) => `<li><a class="m-link-2" href="${to}">${name}</a></li>`).join("");
const header = cut("<header", "</header>").replace(/(<ul class="(?:nav|menu)__links[^"]*"(?:[^">]|"[^"]*")*>)[\s\S]*?<\/ul>/g, `$1${links}</ul>`).replaceAll('href="#hero"', 'href="/"').replace("Finda, back to top", "Finda, home");
const footer = cut("<footer", "</footer>").replace('href="#hero">Back to the top', 'href="#view">Back to the top').replaceAll(/href="#(?!view)/g, 'href="/#');
const mark = /<svg[\s\S]*?<\/svg>/.exec(header)[0];
// Asks for everything a page will need at the start, so nothing waits for something else to be read first.
const ahead = (script) => {
  const wanted = new Set();
  const add = (name) => {
    const { imports } = Object.entries(bundle.metafile.outputs).find(([path]) => path.endsWith(`/${name}`))[1];
    for (const { path, kind } of imports) {
      const next = path.split("/").pop();
      if (kind === "import-statement" && !wanted.has(next)) { wanted.add(next); add(next); }
    }
  };
  add(script);
  return [...[...wanted].map((name) => `<link rel="modulepreload" href="/a/${name}">`),
    '<link rel="preload" href="/deployment.json" as="fetch" crossorigin>', '<link rel="preconnect" href="https://soroban-testnet.stellar.org" crossorigin>'].join("\n");
};
const page = (file, values, shell = "shell.html") => files.set(file, { type: HTML, content: fill(src(shell), { icon192, mark, early, ahead: ahead(values.script), loader: fill(src("loader.html"), values), font, icon, css, nav, gate, header, footer, robots: "index", ...values }) });
page("app.html", { title: "My things: Finda", description: "Stickers and rewards for your things.", wait: "Finding your things", script: scripts.app }, "app.html");
page("sticker.html", { title: "You found something: Finda", description: "Return it and get the reward.", robots: "noindex", wait: "Checking the sticker", script: scripts.found });
page("lost.html", { title: "Lost, with a reward: Finda", description: "Check that the reward is real.", robots: "noindex", wait: "Checking the reward", script: scripts.lost });
page("proof.html", { title: "Try to cheat it: Finda", description: "Test Finda's contract on Stellar testnet.", wait: "Asking Stellar", script: scripts.proof });
files.set("404.html", { type: HTML, content: fill(src("404.html"), { css }) });

rmSync("web/dist", { recursive: true, force: true });
mkdirSync("web/dist/a", { recursive: true });
for (const [name, { content }] of files) writeFileSync(`web/dist/${name}`, content);
writeFileSync("web/dist/files.json", JSON.stringify(Object.fromEntries([...files].map(([name, { type }]) => [name, type]))));
console.log(`Built ${files.size} files`);
