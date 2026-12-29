// The small language menu on a finder's page. Many phones are set to English even when their owner is not.
import { el } from "./dom.js";
import { LANGUAGES, current, useLanguage } from "./language.js";

export const languageMenu = (redraw) => el("label", { class: "ui-language" }, el("span", {}, "Language"),
  el("select", { onchange: async ({ target }) => { await useLanguage(target.value); await redraw(); } },
    Object.entries(LANGUAGES).map(([code, name]) => el("option", { value: code, selected: code === current(), lang: code }, name))));
