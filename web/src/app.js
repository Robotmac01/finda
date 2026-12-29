import { balance, connect, explorer, look } from "./chain.js";
import { action, el, money, plain, short, show, when } from "./dom.js";
import { readMail, writeMail } from "./mail.js";
import { qr } from "./qr.js";
import { newSecret, openSticker, fromHex } from "./sticker.js";
import { thread } from "./thread.js";
import { approve, create, current, gift, signIn, signOut } from "./wallet.js";

const DOLLAR = 10_000_000n;
const DAY = 86_400;
let me;

const shelf = {
  all() { try { return JSON.parse(localStorage.getItem("finda:things")) ?? []; } catch { return []; } },
  add(thing) { localStorage.setItem("finda:things", JSON.stringify([...this.all().filter(({ secret }) => secret !== thing.secret), thing])); },
};
const link = (sticker) => `${location.origin}/t#${sticker.secret}`;
const go = (hash) => { if (location.hash === hash || (hash === "#" && !location.hash)) route(); else location.hash = hash; };

const PHOTO = "https://images.unsplash.com/photo-1760909148912-1f3f45ab3f5c?w=1200&q=75&auto=format&fit=crop";

function welcome() {
  show(el("section", { class: "ui-hero ui-hero--photo", style: `--photo:url(${PHOTO})` },
    el("h1", { class: "m-text-2" }, "Label it before you lose it."),
    el("p", { class: "m-text-4" }, "No password. Just your fingerprint."),
    action("Create my account", "Creating", async (say) => {
      say("Follow the prompt on your phone.");
      me = await create("owner");
      say("Adding $20 in test money.");
      await gift(me).catch(console.warn);
      go("#");
    }),
    action("I have an account", "Opening", async () => { me = await signIn("owner"); go("#"); }, "ui-quiet")));
}

async function home() {
  const things = shelf.all();
  const [held, states] = await Promise.all([balance(me), Promise.all(things.map(async (thing) => {
    const sticker = openSticker(thing.secret);
    return { ...thing, sticker, state: await look(sticker.tag) };
  }))]);
  const name = el("input", { class: "m-field__input", id: "name", maxlength: 40, autocomplete: "off", placeholder: "Black backpack" });
  show(
    el("section", { class: "ui-hero" },
      el("p", { class: "m-text-6" }, "Test money"),
      el("h1", { class: "m-text-2" }, money(held)),
      held === 0n && action("Add $20", "Adding", async () => { await gift(me); await home(); })),
    things.length > 0 && el("section", { class: "ui-block" },
      el("h2", { class: "m-text-3" }, "My things"),
      el("ul", { class: "ui-list" }, states.map(({ name: label, sticker, state }) =>
        el("li", {}, el("a", { class: "ui-row", href: `#thing=${sticker.id}` }, el("span", { class: "m-text-5" }, label), el("span", { class: `ui-tag ui-tag--${tone(state)}` }, summary(state))))))),
    el("section", { class: "ui-block ui-block--warm" },
      el("h2", { class: "m-text-3" }, "Add a thing"),
      el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "name" }, "What is it?"), name),
      action("Make its sticker", "Making it", async (say) => {
        const label = name.value.trim();
        if (!label) throw new Error("Give it a name.");
        const { live } = await connect();
        const sticker = openSticker(newSecret());
        say("Approve on your phone.");
        await approve("owner", "register", { tag: sticker.tag, owner: me, proof: sticker.registerProof(live.contract, me) });
        shelf.add({ secret: sticker.secret, name: label });
        await writeMail(sticker, { kind: "name", from: "owner", text: label });
        go(`#thing=${sticker.id}`);
      }),
      el("div", { class: "ui-pair" }, el("a", { class: "ui-text", href: explorer("contract", me) }, "My account on Stellar"),
        el("button", { class: "ui-text", type: "button", onclick: async () => { await signOut("owner"); me = null; route(); } }, "Sign out"))));
}

const tone = (state) => ({ Open: "wait", Claimed: "act" })[state?.latest?.status] ?? "calm";
const summary = (state) => ({ Open: "Lost", Claimed: "Found", Paid: "Returned", Donated: "Given to charity", Returned: "Safe" })[state?.latest?.status] ?? "Safe";

async function thing(id) {
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  if (!kept) return notice("Not on this phone.", "Scan the sticker, then tap \"This is mine\".");
  const sticker = openSticker(kept.secret);
  const state = await look(sticker.tag);
  const { latest } = state;
  const refresh = () => thing(id);
  const talk = await thread(sticker, "owner");
  show(
    el("section", { class: "ui-hero" }, el("h1", { class: "m-text-2" }, kept.name), el("span", { class: `ui-tag ui-tag--${tone(state)}` }, summary(state))),
    latest?.status === "Claimed" ? claimed(sticker, latest, refresh) : latest?.status === "Open" ? open(sticker, latest, refresh)
      : el("section", { class: "ui-block ui-block--warm" }, el("h2", { class: "m-text-3" }, "Lost it?"), lost(sticker, refresh)),
    talk,
    el("section", { class: "ui-block" },
      el("h2", { class: "m-text-3" }, "Sticker"),
      el("figure", { class: "ui-sticker" }, qr(link(sticker), "QR code for this sticker"), el("figcaption", {}, el("strong", {}, "Found me?"), el("span", {}, "Scan to return me."))),
      el("div", { class: "ui-pair" },
        el("button", { class: "m-btn-2", type: "button", onclick: () => print() }, "Print"),
        action("Copy link", "Copying", async (say) => { await navigator.clipboard.writeText(link(sticker)); say("Copied. Keep it private."); }, "ui-quiet")),
      el("p", { class: "m-text-8" }, "Keep a copy in case you lose this phone.")));
}

const notice = (title, text) => show(el("section", { class: "ui-hero", style: "min-height:100svh" }, el("h1", { class: "m-text-2" }, title), text && el("p", { class: "m-text-4" }, text), el("a", { class: "m-btn", href: "/app" }, "My things")));

function lost(sticker, refresh) {
  const choose = (name, title, options, chosen) => el("fieldset", { class: "ui-choice" }, el("legend", { class: "m-field__label" }, title),
    options.map(([label, value]) => el("label", {}, el("input", { type: "radio", name, value, checked: value === chosen }), el("span", {}, label))));
  const form = el("form", {},
    choose("reward", "Reward", [["$2", "2"], ["$5", "5"], ["$10", "10"]], "5"),
    choose("hold", "Time to pay, then charity", [["1 minute", "60"], ["7 days", String(7 * DAY)], ["30 days", String(30 * DAY)]], String(7 * DAY)));
  return el("div", {}, form,
    action("Lock the reward", "Locking", async (say) => {
      const { reward, hold } = Object.fromEntries(new FormData(form));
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
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  const state = /^[0-9a-f]{64}$/.test(id) ? await look(fromHex(id)) : null;
  if (!state) return notice("Not a Finda code.");
  if (state.owner !== me) return notice("Not your item.", "Sign in with the account that made its sticker.");
  const { latest } = state;
  if (latest?.status !== "Claimed" || latest.finder !== finder || latest.number !== Number(number)) return notice("Already settled.");
  show(el("section", { class: "ui-hero", style: "min-height:100svh" },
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
  if (!state || state.owner !== me) throw new Error("That sticker belongs to another account.");
  shelf.add({ secret, name: (await readMail(sticker)).name ?? "My item" });
  go(`#thing=${sticker.id}`);
}

async function route() {
  document.documentElement.classList.add("is-loading");
  try {
    me ??= await current("owner");
    if (!me) return welcome();
    const [name, value] = location.hash.slice(1).split("=");
    if (name === "thing") await thing(value);
    else if (name === "pay") await payPage(value);
    else if (name === "restore") await restore(value);
    else await home();
  } catch (error) {
    console.error(error);
    show(el("section", { class: "ui-hero", style: "min-height:100svh" }, el("h1", { class: "m-text-2" }, "That did not load."), el("p", { class: "m-text-4" }, plain(error)), action("Try again", "Loading", route)));
  }
}
addEventListener("hashchange", route);
route();
