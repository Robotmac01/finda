// The parts that every screen of the app shares.
import { explorer } from "../chain.js";
import { el, short, show } from "../dom.js";
import { icon, kindOf, stellar } from "../icons.js";
import { signOut } from "../wallet.js";
import { stopListening } from "./alerts.js";
import { go, last, session } from "./session.js";
import { status, tone } from "./words.js";

const tabs = document.querySelector("#tabs");
const brand = document.querySelector(".app-brand");

/** Only the name at the top, for somebody without an account. */
export function bare() {
  document.querySelector("#top").replaceChildren(brand);
  tabs.hidden = true;
}

export const tile = (label) => el("span", { class: "dash-tile" }, icon(kindOf(label)));

/** The bar above and the tabs below. A title means there is a screen to go back from. */
export function frame(tab, title, back = "#") {
  const menu = el("details", { class: "app-menu" }, el("summary", { "aria-label": "Account" }, icon("user")),
    el("div", {},
      el("p", {}, "Account ", el("strong", {}, short(session.me))),
      el("a", { href: explorer("contract", session.me), target: "_blank", rel: "noopener" }, stellar(), "See it on Stellar"),
      el("a", { href: "#sheet" }, "Print a sticker sheet"),
      el("a", { href: "/proof" }, "Proof"),
      el("a", { href: "/" }, "About Finda"),
      el("button", { type: "button", onclick: async () => { await stopListening().catch(console.warn); await signOut("owner"); session.me = null; last.clear(); go("#"); } }, "Sign out")));
  document.querySelector("#top").replaceChildren(
    title ? el("a", { class: "app-back", href: back, "aria-label": "Back" }, icon("back")) : brand, title && el("p", {}, title) || "", menu);
  const link = (name, label, href) => el("a", { href, class: name === "plus" ? "app-tabs__add" : "", "aria-current": tab === name && "page", "aria-label": label }, el("span", {}, icon(name)), label);
  tabs.replaceChildren(link("home", "Home", "#"), link("plus", "Add", "#add"), link("shield", "Proof", "/proof"));
  tabs.hidden = Boolean(title);
}

export const row = ({ name, sticker, state }) => el("li", {}, el("a", { class: "dash-row", href: `#thing=${sticker.id}` },
  tile(name), el("span", { class: "dash-name" }, el("strong", {}, name), el("small", {}, status(state))),
  el("i", { class: `dash-dot dash-dot--${tone(state)}` }), icon("next")));

export const notice = (title, text) => show(el("section", { class: "ui-hero" }, el("h1", { class: "m-text-2" }, title), text && el("p", { class: "m-text-4" }, text), el("a", { class: "m-btn", href: "/app" }, "My things")));
