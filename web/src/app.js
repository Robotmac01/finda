import { balance, connect, explorer, look } from "./chain.js";
import { action, el, money, plain, short, show, told, when } from "./dom.js";
import { icon, kindOf, stellar } from "./icons.js";
import { readMail, writeMail } from "./mail.js";
import { LOOKS, face, picture } from "./face.js";
import { newSecret, openSticker, fromHex } from "./sticker.js";
import { thread } from "./thread.js";
import { approve, create, current, gift, signIn, signOut } from "./wallet.js";

const DOLLAR = 10_000_000n;
const DAY = 86_400;
let me;
const tabs = document.querySelector("#tabs");
const brand = document.querySelector(".app-brand");
const day = (seconds) => new Date(Number(seconds) * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" });

const shelf = {
  all() { try { return JSON.parse(localStorage.getItem("finda:things")) ?? []; } catch { return []; } },
  add(thing) {
    const things = this.all();
    const at = things.findIndex(({ secret }) => secret === thing.secret);
    things.splice(at < 0 ? things.length : at, 1, thing);
    localStorage.setItem("finda:things", JSON.stringify(things));
  },
};
const link = (sticker) => `${location.origin}/t#${sticker.secret}`;
const go = (hash) => { if (location.hash === hash || (hash === "#" && !location.hash)) route(); else location.hash = hash; };

const PHOTO = "https://images.unsplash.com/photo-1760909148912-1f3f45ab3f5c?w=900&h=1000&q=75&auto=format&fit=crop&crop=bottom";

function welcome() {
  document.querySelector("#top").replaceChildren(brand);
  tabs.hidden = true;
  const art = el("div", { class: "hello-face" });
  let look = 2;
  const draw = () => art.replaceChildren(el("div", { class: "face" }, face(location.origin, look)));
  draw();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const timer = setInterval(() => {
      if (!art.isConnected) return clearInterval(timer);
      look = (look + 1) % LOOKS.length;
      draw();
    }, 3500);
  }
  show(el("section", { class: "hello" },
    el("div", { class: "hello-top" }, el("img", { src: PHOTO, alt: "A yellow backpack left alone on a station bench" }), art),
    el("h1", {}, "Label it before you lose it."),
    el("p", {}, "No password. Just your fingerprint."),
    action("Create my account", "Creating", async (say) => {
      say("Follow the prompt on your phone.");
      me = await create("owner");
      say("Adding $20 in test money.");
      await gift(me).catch(console.warn);
      go("#");
    }),
    action("I have an account", "Opening", async () => { me = await signIn("owner"); go("#"); }, "ui-text"),
    el("p", { class: "on-stellar" }, "Built on ", stellar(), " Stellar")));
}

const round = (name, label, href) => el("a", { class: "dash-act", href }, el("span", {}, icon(name)), label);
const tile = (label) => el("span", { class: "dash-tile" }, icon(kindOf(label)));

/** The bar above and the tabs below. A title means there is a screen to go back from. */
function frame(tab, title) {
  const menu = el("details", { class: "app-menu" }, el("summary", { "aria-label": "Account" }, icon("user")),
    el("div", {},
      el("p", {}, "Account ", el("strong", {}, short(me))),
      el("a", { href: explorer("contract", me), target: "_blank", rel: "noopener" }, stellar(), "See it on Stellar"),
      el("a", { href: "/proof" }, "Proof"),
      el("a", { href: "/" }, "About Finda"),
      el("button", { type: "button", onclick: async () => { await signOut("owner"); me = null; last.clear(); go("#"); } }, "Sign out")));
  document.querySelector("#top").replaceChildren(
    title ? el("a", { class: "app-back", href: "#", "aria-label": "Back to my things" }, icon("back")) : brand, title && el("p", {}, title) || "", menu);
  const link = (name, label, href) => el("a", { href, class: name === "plus" ? "app-tabs__add" : "", "aria-current": tab === name && "page", "aria-label": label }, el("span", {}, icon(name)), label);
  tabs.replaceChildren(link("home", "Home", "#"), link("plus", "Add", "#add"), link("shield", "Proof", "/proof"));
  tabs.hidden = Boolean(title);
}

const status = ({ latest }) => ({
  Open: () => `Lost. ${money(latest.reward)} is waiting`,
  Claimed: () => `Found. Pay ${money(latest.reward)} by ${day(latest.deadline)}`,
})[latest?.status]?.() ?? summary({ latest });

const row = ({ name, sticker, state }) => el("li", {}, el("a", { class: "dash-row", href: `#thing=${sticker.id}` },
  tile(name), el("span", { class: "dash-name" }, el("strong", {}, name), el("small", {}, status(state))),
  el("i", { class: `dash-dot dash-dot--${tone(state)}` }), icon("next")));

const load = () => Promise.all(shelf.all().map(async (thing) => {
  const sticker = openSticker(thing.secret);
  return { ...thing, sticker, state: await look(sticker.tag) };
}));

async function home() {
  const [held, things] = await Promise.all([balance(me), load()]);
  const found = things.filter(({ state }) => state.latest?.status === "Claimed");
  frame("home");
  show(
    el("section", { class: "dash-money" },
      el("p", {}, "Test money"),
      el("h1", {}, money(held)),
      held === 0n && action("Add $20", "Adding", async () => { await gift(me); await home(); }),
      el("div", { class: "dash-acts" }, round("plus", "Add thing", "#add"), round("search", "I lost it", "#lost"), round("clock", "Activity", explorer("contract", me)))),
    found.map(({ name, sticker, state }) => el("a", { class: "dash-alert", href: `#thing=${sticker.id}` },
      tile(name), el("span", { class: "dash-name" }, el("strong", {}, `${name} was found`), el("small", {}, `Pay ${money(state.latest.reward)} when you have it`)), icon("next"))),
    el("section", { class: "dash-things" },
      el("h2", {}, "My things", things.length > 0 && el("small", {}, String(things.length))),
      things.length ? el("ul", { class: "dash-list" }, things.map(row))
        : el("div", { class: "dash-empty" }, el("div", {}, ["keys", "bag", "wallet"].map((name) => el("span", { class: "dash-tile" }, icon(name)))),
          el("p", {}, "Nothing labelled yet."), el("a", { class: "m-btn-2", href: "#add" }, "Add your first thing"))));
}

/** Kept so that the next visit starts with this dashboard. early.js puts it back. */
const last = {
  save: () => { try { localStorage.setItem("finda:last", JSON.stringify(Object.fromEntries(["top", "view", "tabs"].map((id) => [id, document.getElementById(id).innerHTML])))); } catch { /* A full phone only means a slower start. */ } },
  clear: () => localStorage.removeItem("finda:last"),
};

function add() {
  frame("plus", "Add a thing");
  const name = el("input", { class: "m-field__input", id: "name", maxlength: 40, autocomplete: "off", placeholder: "Black backpack" });
  show(el("section", { class: "ui-block" },
    el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "name" }, "What is it?"), name),
    el("div", { class: "dash-chips" }, [["keys", "Keys"], ["wallet", "Wallet"], ["bag", "Bag"], ["phone", "Phone"], ["laptop", "Laptop"]].map(([kind, label]) =>
      el("button", { type: "button", onclick: () => { name.value = `My ${label.toLowerCase()}`; name.focus(); } }, icon(kind), label))),
    action("Make its sticker", "Making it", async (say) => {
      const label = name.value.trim();
      if (!label) throw told("Give it a name.");
      const { live } = await connect();
      const sticker = openSticker(newSecret());
      say("Approve on your phone.");
      await approve("owner", "register", { tag: sticker.tag, owner: me, proof: sticker.registerProof(live.contract, me) });
      shelf.add({ secret: sticker.secret, name: label });
      await writeMail(sticker, { kind: "name", from: "owner", text: label });
      go(`#thing=${sticker.id}`);
    })));
}

async function lostPage() {
  const things = (await load()).filter(({ state }) => !["Open", "Claimed"].includes(state.latest?.status));
  if (things.length === 1) return go(`#thing=${things[0].sticker.id}`);
  frame("home", "What did you lose?");
  show(el("section", { class: "dash-things" }, things.length ? el("ul", { class: "dash-list" }, things.map(row))
    : el("div", { class: "dash-empty" }, el("p", {}, "Nothing here to mark as lost."), el("a", { class: "m-btn-2", href: "#add" }, "Add a thing"))));
}

const tone = (state) => ({ Open: "wait", Claimed: "act" })[state?.latest?.status] ?? "calm";
const summary = (state) => ({ Open: "Lost", Claimed: "Found", Paid: "Returned", Donated: "Given to charity", Returned: "Safe" })[state?.latest?.status] ?? "Safe";

async function thing(id) {
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  frame("home", kept?.name ?? "My things");
  if (!kept) return notice("Not on this phone.", "Scan the sticker, then tap \"This is mine\".");
  const sticker = openSticker(kept.secret);
  const state = await look(sticker.tag);
  const { latest } = state;
  const refresh = () => thing(id);
  const talk = await thread(sticker, "owner");
  show(
    el("section", { class: "dash-head" }, tile(kept.name), el("h1", {}, kept.name), el("span", { class: `ui-tag ui-tag--${tone(state)}` }, summary(state))),
    latest?.status === "Claimed" ? claimed(sticker, latest, refresh) : latest?.status === "Open" ? open(sticker, latest, refresh)
      : el("section", { class: "ui-block ui-block--warm" }, el("h2", { class: "m-text-3" }, "Lost it?"), lost(sticker, refresh)),
    talk,
    stickerCard(kept, sticker));
}

function stickerCard(kept, sticker) {
  const art = el("div", { class: "face", id: "sticker" });
  const draw = (look) => art.replaceChildren(face(link(sticker), look));
  // Until somebody chooses, each sticker gets a face from its own number.
  const chosen = LOOKS[kept.look] ? kept.look : parseInt(sticker.id[0], 16) % LOOKS.length;
  draw(chosen);
  return el("section", { class: "ui-block" },
    el("h2", { class: "m-text-3" }, "Sticker"),
    art,
    el("fieldset", { class: "face-pick" }, el("legend", {}, "Pick its mood"), LOOKS.map(({ name, color }, look) =>
      el("label", {}, el("input", { type: "radio", name: "look", checked: look === chosen, onchange: () => { draw(look); shelf.add({ ...kept, look }); } }), el("span", { style: `background:${color}` }), name))),
    el("div", { class: "ui-pair" },
      action("Save picture", "Saving", async (say) => {
        const file = URL.createObjectURL(await picture(art.firstChild));
        el("a", { href: file, download: `Finda ${kept.name.replace(/[^\p{L}\p{N} _-]/gu, "")}.png` }).click();
        setTimeout(() => URL.revokeObjectURL(file), 10_000);
        say("Saved. Print it about 5 cm wide.");
      }, "m-btn-2"),
      el("button", { class: "ui-quiet", type: "button", onclick: () => print() }, "Print"),
      action("Copy link", "Copying", async (say) => { await navigator.clipboard.writeText(link(sticker)); say("Copied. Keep it private."); }, "ui-quiet")),
    el("p", { class: "m-text-8" }, "Keep a copy in case you lose this phone."));
}

const notice = (title, text) => show(el("section", { class: "ui-hero" }, el("h1", { class: "m-text-2" }, title), text && el("p", { class: "m-text-4" }, text), el("a", { class: "m-btn", href: "/app" }, "My things")));

function lost(sticker, refresh) {
  const choose = (name, title, options, chosen) => el("fieldset", { class: "ui-choice" }, el("legend", { class: "m-field__label" }, title),
    options.map(([label, value]) => el("label", {}, el("input", { type: "radio", name, value, checked: value === chosen }), el("span", {}, label))));
  const form = el("form", {},
    choose("reward", "Reward", [["$2", "2"], ["$5", "5"], ["$10", "10"]], "5"),
    choose("hold", "Time to pay, then charity", [["1 minute", "60"], ["7 days", String(7 * DAY)], ["30 days", String(30 * DAY)]], String(7 * DAY)));
  return el("div", {}, form,
    action("Lock the reward", "Locking", async (say) => {
      const { reward, hold } = Object.fromEntries(new FormData(form));
      const held = await balance(me);
      if (held < BigInt(reward) * DOLLAR) throw told(`You have ${money(held)}. Pick a smaller reward.`);
      say("Approve on your phone.");
      await approve("owner", "lost", { tag: sticker.tag, reward: BigInt(reward) * DOLLAR, hold: BigInt(hold), charity: 0 });
      await refresh();
    }));
}

const open = (sticker, latest, refresh) => el("section", { class: "ui-block ui-block--warm" },
  el("h2", { class: "m-text-3" }, `${money(latest.reward)} is waiting.`),
  el("p", { class: "m-text-4" }, "The finder sees it when they scan."),
  action("I found it myself", "Returning your money", async () => { await approve("owner", "cancel", { tag: sticker.tag, case: latest.number }); await refresh(); }, "m-btn-2"));

const claimed = (sticker, latest, refresh) => el("section", { class: "ui-block ui-block--act" },
  el("h2", { class: "m-text-3" }, "Someone has it."),
  el("p", { class: "m-text-4" }, `Finder ${short(latest.finder)}. Pay when it is in your hands, before ${when(latest.deadline)}.`),
  action(`Pay ${money(latest.reward)}`, "Paying", async () => { await approve("owner", "pay", { tag: sticker.tag, case: latest.number, finder: latest.finder }); await refresh(); }, "m-btn-2"),
  el("details", { class: "ui-more" }, el("summary", {}, "This claim is false"), el("p", {}, "Lock another reward for the real finder. This one stays locked."), lost(sticker, refresh)));

/** The finder's phone shows a code. Scanning it opens this page, and the contract checks the name. */
async function payPage(text) {
  const [id, number, finder] = text.split(".");
  frame("home", "Pay the finder");
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  const state = /^[0-9a-f]{64}$/.test(id) ? await look(fromHex(id)) : null;
  if (!state) return notice("Not a Finda code.");
  if (state.owner !== me) return notice("Not your item.", "Sign in with the account that made its sticker.");
  const { latest } = state;
  if (latest?.status !== "Claimed" || latest.finder !== finder || latest.number !== Number(number)) return notice("Already settled.");
  show(el("section", { class: "ui-hero" },
    el("p", { class: "m-text-6" }, kept?.name ?? "Your item"),
    el("h1", { class: "m-text-2" }, `Pay ${money(latest.reward)}?`),
    el("p", { class: "m-text-4" }, `To finder ${short(finder)}. Check that you have it first.`),
    action(`Pay ${money(latest.reward)}`, "Paying", async () => {
      await approve("owner", "pay", { tag: fromHex(id), case: latest.number, finder });
      go(kept ? `#thing=${id}` : "#");
    })));
}

/** Brings a sticker back after a change of phone. */
async function restore(secret) {
  const sticker = openSticker(secret);
  const state = sticker && await look(sticker.tag);
  if (!state || state.owner !== me) throw told("That sticker belongs to another account.");
  shelf.add({ secret, name: (await readMail(sticker)).name ?? "My item" });
  go(`#thing=${sticker.id}`);
}

async function route(event) {
  document.documentElement.classList.add("is-loading");
  try {
    me ??= await current("owner");
    if (!me) { last.clear(); return welcome(); }
    const [name, value] = location.hash.slice(1).split("=");
    if (name === "thing") await thing(value);
    else if (name === "add") add();
    else if (name === "lost") await lostPage();
    else if (name === "pay") await payPage(value);
    else if (name === "restore") await restore(value);
    else { await home(); last.save(); }
    if (event) scrollTo(0, 0);
  } catch (error) {
    console.error(error);
    show(el("section", { class: "ui-hero" }, el("h1", { class: "m-text-2" }, "That did not load."), el("p", { class: "m-text-4" }, plain(error)), action("Try again", "Loading", route)));
  }
}
addEventListener("hashchange", route);
route();
