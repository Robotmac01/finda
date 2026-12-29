// The finder could be anyone, so the finder's pages speak 24 languages. The English sentence is the key.
export const LANGUAGES = {
  en: "English", pcm: "Naijá (Pidgin)", ha: "Hausa", yo: "Yorùbá", ig: "Igbo", sw: "Kiswahili", ar: "العربية", bn: "বাংলা", de: "Deutsch",
  es: "Español", fr: "Français", hi: "हिन्दी", id: "Bahasa Indonesia", it: "Italiano", ja: "日本語", ko: "한국어", nl: "Nederlands",
  pl: "Polski", pt: "Português", ru: "Русский", tr: "Türkçe", ur: "اردو", vi: "Tiếng Việt", zh: "中文",
};
const RIGHT_TO_LEFT = new Set(["ar", "ur"]);
const KEPT = "finda:language";
let words = {}, now = "en";

/** The first language that the person chose, or that their phone uses, and that we have. */
export function pick(chosen, wanted) {
  return [chosen, ...wanted.map((tag) => tag.toLowerCase().split("-")[0])].find((code) => Object.hasOwn(LANGUAGES, code ?? "")) ?? "en";
}

/** A sentence in the page's language, with its {gaps} filled. Anything not translated stays English. */
export const t = (sentence, gaps = {}) => (words[sentence] ?? sentence).replace(/\{(\w+)\}/g, (gap, name) => gaps[name] ?? gap);
export const current = () => now;

export async function useLanguage(choice) {
  let kept;
  try { if (choice) localStorage.setItem(KEPT, choice); kept = localStorage.getItem(KEPT); } catch { /* A private window forgets. */ }
  const code = pick(choice ?? kept, navigator.languages ?? []);
  // If the words do not arrive, English is better than nothing.
  words = code === "en" ? {} : await import(`./languages/${code}.js`).then((file) => file.default).catch((error) => { console.warn(error); return {}; });
  now = code;
  // Only the finder's part changes. The page itself stays English, so a browser can still offer to translate it.
  Object.assign(document.querySelector("#view"), { lang: code, dir: RIGHT_TO_LEFT.has(code) ? "rtl" : "ltr" });
}
