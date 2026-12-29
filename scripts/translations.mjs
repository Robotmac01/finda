// Writes docs/TRANSLATIONS.md, so people can check a language without reading code: node scripts/translations.mjs
import { writeFileSync } from "node:fs";
import { LANGUAGES } from "../web/src/language.js";

const parts = [];
for (const [code, name] of Object.entries(LANGUAGES).filter(([code]) => code !== "en")) {
  const { default: words } = await import(`../web/src/languages/${code}.js`);
  parts.push(`## ${name}\n\n| English | ${name} |\n|---|---|\n${Object.entries(words).map(([en, theirs]) => `| ${en} | ${theirs} |`).join("\n")}\n`);
}
writeFileSync(new URL("../docs/TRANSLATIONS.md", import.meta.url), `# Translations

Written with AI help. **No fluent speaker has checked them yet.** To correct one, change the sentence in \`web/src/languages/\`, or open an issue.

The finder's pages use these. The owner's app is in English. Words in {brackets} are filled in by the app.

${parts.join("\n")}`);
