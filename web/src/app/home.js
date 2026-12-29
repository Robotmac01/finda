// The dashboard, and the list to pick from when something is lost.
import { balance, explorer } from "../chain.js";
import { action, el, money, show } from "../dom.js";
import { icon } from "../icons.js";
import { gift } from "../wallet.js";
import { alertCard, keepListening } from "./alerts.js";
import { frame, row, tile } from "./frame.js";
import { go, here, last, load, session } from "./session.js";
import { mark, watch } from "./watch.js";

const round = (name, label, href) => el("a", { class: "dash-act", href }, el("span", {}, icon(name)), label);

export async function home() {
  const still = here();
  const again = () => still() && home();
  const [held, things] = await Promise.all([balance(session.me), load()]);
  if (!still()) return;
  const found = things.filter(({ state }) => state.latest?.status === "Claimed");
  frame("home");
  const purse = el("section", { class: "dash-money" },
    el("p", {}, "Test money"),
    el("h1", {}, money(held)),
    held === 0n && action("Add $20", "Adding", async () => { await gift(session.me); await again(); }),
    el("div", { class: "dash-acts" }, round("plus", "Add thing", "#add"), round("search", "I lost it", "#lost"), round("clock", "Activity", explorer("contract", session.me))));
  show(
    purse,
    found.map(({ name, sticker, state }) => el("a", { class: "dash-alert", href: `#thing=${sticker.id}` },
      tile(name), el("span", { class: "dash-name" }, el("strong", {}, `${name} was found`), el("small", {}, `Pay ${money(state.latest.reward)} when you have it`)), icon("next"))),
    things.length > 0 && alertCard(again),
    el("section", { class: "dash-things" },
      el("h2", {}, "My things", things.length > 0 && el("small", {}, String(things.length))),
      things.length ? el("ul", { class: "dash-list" }, things.map(row))
        : el("div", { class: "dash-empty" }, el("div", {}, ["keys", "bag", "wallet"].map((name) => el("span", { class: "dash-tile" }, icon(name)))),
          el("p", {}, "Nothing labelled yet."), el("a", { class: "m-btn-2", href: "#add" }, "Add your first thing"))));
  keepListening();
  const marks = (all) => all.map(({ state }) => mark(state)).join();
  watch(purse, marks(things), async () => marks(await load()), async () => { await home(); if (still()) last.save(); });
}

export async function lostPage() {
  const still = here();
  const things = (await load()).filter(({ state }) => !["Open", "Claimed"].includes(state.latest?.status));
  if (!still()) return;
  if (things.length === 1) return go(`#thing=${things[0].sticker.id}`);
  frame("home", "What did you lose?");
  show(el("section", { class: "dash-things" }, things.length ? el("ul", { class: "dash-list" }, things.map(row))
    : el("div", { class: "dash-empty" }, el("p", {}, "Nothing here to mark as lost."), el("a", { class: "m-btn-2", href: "#add" }, "Add a thing"))));
}
