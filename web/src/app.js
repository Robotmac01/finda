// The owner's side of Finda. Each screen has its own file in app/, and this opens the right one.
import { action, el, plain, show } from "./dom.js";
import { add } from "./app/add.js";
import { home, lostPage } from "./app/home.js";
import { posterPage } from "./app/poster.js";
import { payPage, restore } from "./app/pay.js";
import { last, session } from "./app/session.js";
import { sheetPage } from "./app/sheet.js";
import { thing } from "./app/thing.js";
import { welcome } from "./app/welcome.js";
import { current } from "./wallet.js";

const SCREENS = { add: () => add(), start: add, sheet: sheetPage, lost: lostPage, thing, pay: payPage, poster: posterPage, restore };

async function route(event) {
  document.documentElement.classList.add("is-loading");
  try {
    session.me ??= await current("owner");
    if (!session.me) { last.clear(); return welcome(); }
    const [name, value] = location.hash.slice(1).split("=");
    if (Object.hasOwn(SCREENS, name)) await SCREENS[name](value);
    else { await home(); last.save(); }
    if (event) scrollTo(0, 0);
  } catch (error) {
    console.error(error);
    show(el("section", { class: "ui-hero" }, el("h1", { class: "m-text-2" }, "That did not load."), el("p", { class: "m-text-4" }, plain(error)), action("Try again", "Loading", route)));
  }
}
addEventListener("hashchange", route);
route();
