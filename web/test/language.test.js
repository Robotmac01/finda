import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { LANGUAGES, pick, t } from "../src/language.js";
import { voiceFor } from "../src/talk.js";

const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
const said = new Set(["found.js", "lost.js", "talk.js", "thread.js"].flatMap((name) => [...read(name).matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)].map(([, text]) => text)));
for (const [, hello] of /const HELLO = \[(.*)\];/.exec(read("talk.js"))[1].matchAll(/"([^"]+)"/g)) said.add(hello);
const gaps = (text) => [...text.matchAll(/\{\w+\}/g)].map(([gap]) => gap).sort();
const others = Object.keys(LANGUAGES).filter((code) => code !== "en");
const words = Object.fromEntries(await Promise.all(others.map(async (code) => [code, (await import(`../src/languages/${code}.js`)).default])));

test("every sentence a finder sees is in every language", () => {
  assert.ok(said.size > 50, String(said.size));
  for (const code of others) assert.deepEqual([...said].filter((text) => !words[code][text]), [], code);
});

test("translations keep the same gaps, and cover the same sentences", () => {
  const all = Object.keys(words.fr).sort();
  for (const code of others) {
    assert.deepEqual(Object.keys(words[code]).sort(), all, code);
    for (const [english, theirs] of Object.entries(words[code])) assert.deepEqual(gaps(theirs), gaps(english), `${code}: ${english}`);
  }
});

test("translated errors are ones that Finda really says", () => {
  const source = read("dom.js") + read("thread.js") + read("art.js");
  for (const text of Object.keys(words.fr).filter((text) => !said.has(text))) assert.ok(source.includes(`"${text}"`), text);
});

test("a person's own choice comes first, then their phone's language", () => {
  assert.equal(pick("ig", ["fr-FR"]), "ig");
  assert.equal(pick(null, ["fr-CA", "en"]), "fr");
  assert.equal(pick(null, ["fi", "yo-NG"]), "yo");
  assert.equal(pick("constructor", ["fi"]), "en");
  assert.equal(pick(undefined, []), "en");
});

test("gaps are filled, and a missing sentence stays English", () => {
  assert.equal(t("{money} is yours.", { money: "$5" }), "$5 is yours.");
  assert.equal(t("Nobody wrote this."), "Nobody wrote this.");
});

test("a language without a voice is not read by another one", () => {
  const voices = [{ lang: "en-US" }, { lang: "fr_FR" }];
  for (const code of ["ha", "yo", "de"]) assert.equal(voiceFor(code, voices), null);
  assert.equal(voiceFor("yo", [...voices, { lang: "yo-NG" }]), "yo-NG");
  assert.equal(voiceFor("fr", voices), "fr_FR");
  assert.equal(voiceFor("pcm", voices), "en-US");
  assert.deepEqual([voiceFor("es", []), voiceFor("ig", [])], ["es", null]);
});

test("the list for checkers is up to date", () => {
  const list = readFileSync(new URL("../../docs/TRANSLATIONS.md", import.meta.url), "utf8");
  for (const code of others) for (const [english, theirs] of Object.entries(words[code])) assert.ok(list.includes(`| ${english} | ${theirs} |`), `${code}: ${english}. Run node scripts/translations.mjs`);
});
