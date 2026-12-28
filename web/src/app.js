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
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

function welcome() {
  show(el("section", { class: "ui-hero" },
    el("h1", { class: "m-text-3" }, "Label it once. Get it back."),
    el("p", { class: "m-text-4" }, "Make a sticker for anything you would hate to lose. Your account opens with your fingerprint, face or screen lock. There is no password and no app."),
    action("Create my account", "Setting up your account", async (say) => {
      say("Follow the prompt on your phone, then wait about ten seconds.");
      me = await create("owner");
      say("Adding $20 in test money.");
      await gift(me).catch(console.warn);
      go("#");
    }),
    action("I already have one", "Opening", async () => { me = await signIn("owner"); go("#"); }, "ui-quiet"),
    el("p", { class: "m-text-7" }, "Finda runs on Stellar testnet. The money is test money and has no value.")));
}

async function home() {
  const things = shelf.all();
  const [held, states] = await Promise.all([balance(me), Promise.all(things.map(async (thing) => {
    const sticker = openSticker(thing.secret);
    return { ...thing, sticker, state: await look(sticker.tag) };
  }))]);
  const name = el("input", { class: "m-field__input", id: "name", maxlength: 40, autocomplete: "off", placeholder: "Black backpack" });
  show(
    el("section", { class: "ui-balance on-dark" },
      el("p", { class: "m-text-6" }, "Test money for rewards"),
      el("p", { class: "m-text-3" }, money(held)),
      held === 0n && action("Add $20 in test money", "Adding", async () => { await gift(me); await home(); }, "m-btn-3")),
    el("section", { class: "ui-block" },
      el("h1", { class: "m-text-5" }, "My things"),
      things.length ? el("ul", { class: "ui-list" }, states.map(({ name: label, sticker, state }) =>
        el("li", {}, el("a", { class: "ui-row", href: `#thing=${sticker.id}` }, el("span", { class: "m-text-5" }, label), el("span", { class: `ui-tag ui-tag--${tone(state)}` }, summary(state))))))
        : el("p", { class: "m-text-8" }, "Nothing here yet. Add the first thing you would want back.")),
    el("section", { class: "ui-block" },
      el("h2", { class: "m-text-5" }, "Add something"),
      el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "name" }, "What is it?"), name),
      action("Make its sticker", "Making the sticker", async (say) => {
        const label = name.value.trim();
        if (!label) throw new Error("Give it a name first.");
        const { live } = await connect();
        const sticker = openSticker(newSecret());
        say("Approve with your fingerprint or screen lock.");
        await approve("owner", "register", { tag: sticker.tag, owner: me, proof: sticker.registerProof(live.contract, me) });
        shelf.add({ secret: sticker.secret, name: label });
        await writeMail(sticker, { kind: "name", from: "owner", text: label });
        go(`#thing=${sticker.id}`);
      })),
    el("p", { class: "ui-foot m-text-7" }, `Account ${short(me)}. `, el("a", { class: "m-link", href: explorer("contract", me) }, "See it on Stellar"), " ",
      el("button", { class: "ui-text", type: "button", onclick: async () => { await signOut("owner"); me = null; route(); } }, "Sign out")));
}

const tone = (state) => ({ Open: "wait", Claimed: "act" })[state?.latest?.status] ?? "calm";
const summary = (state) => ({ Open: "Lost, reward waiting", Claimed: "Found, pay the finder", Paid: "Returned", Donated: "Reward went to charity", Returned: "Safe" })[state?.latest?.status] ?? "Safe";

async function thing(id) {
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  if (!kept) return show(el("section", { class: "ui-block" }, el("h1", { class: "m-text-5" }, "This sticker is not on this phone"),
    el("p", { class: "m-text-8" }, "Scan the sticker, or open a saved copy of it, then choose \"This is mine\"."), el("a", { class: "m-link", href: "#" }, "My things")));
  const sticker = openSticker(kept.secret);
  const state = await look(sticker.tag);
  const { latest } = state;
  const refresh = () => thing(id);
  const talk = await thread(sticker, "owner");
  show(
    el("a", { class: "m-link m-text-6", href: "#" }, "My things"),
    el("section", { class: "ui-title" }, el("h1", { class: "m-text-3" }, kept.name), el("span", { class: `ui-tag ui-tag--${tone(state)}` }, summary(state))),
    latest?.status === "Claimed" ? claimed(sticker, latest, refresh) : latest?.status === "Open" ? open(sticker, latest, refresh) : lost(sticker, refresh),
    talk,
    el("section", { class: "ui-block ui-sticker-block" },
      el("h2", { class: "m-text-5" }, "The sticker"),
      el("figure", { class: "ui-sticker" }, qr(link(sticker), "QR code for this sticker"), el("figcaption", {}, el("strong", {}, "Found this?"), el("span", {}, "Scan to return it. There may be a reward."))),
      el("div", { class: "ui-pair" },
        el("button", { class: "m-btn-2", type: "button", onclick: () => print() }, "Print it"),
        action("Copy its link", "Copying", async (say) => { await navigator.clipboard.writeText(link(sticker)); say("Copied. Anyone with this link can act as the finder, so keep it private."); }, "ui-quiet")),
      el("p", { class: "m-text-8" }, "Save a copy. If this phone is the thing you lose, open the copy on another phone and sign in.")));
}

function lost(sticker, refresh) {
  const choose = (name, title, options, chosen) => el("fieldset", { class: "ui-choice" }, el("legend", { class: "m-field__label" }, title),
    options.map(([label, value]) => el("label", {}, el("input", { type: "radio", name, value, checked: value === chosen }), el("span", {}, label))));
  const form = el("form", {},
    choose("reward", "Reward", [["$2", "2"], ["$5", "5"], ["$10", "10"]], "5"),
    choose("hold", "Time you have to pay after someone claims it", [["1 minute", "60"], ["7 days", String(7 * DAY)], ["30 days", String(30 * DAY)]], String(7 * DAY)));
  return el("section", { class: "ui-block" },
    el("h2", { class: "m-text-5" }, "Lost it?"),
    el("p", { class: "m-text-8" }, "Lock a reward. You can take it back until someone claims it. After that it goes to the finder, or to charity if you never pay."),
    form,
    action("I lost it. Lock the reward", "Locking the reward", async (say) => {
      const { reward, hold } = Object.fromEntries(new FormData(form));
      say("Approve with your fingerprint or screen lock.");
      await approve("owner", "lost", { tag: sticker.tag, reward: BigInt(reward) * DOLLAR, hold: BigInt(hold), charity: 0 });
      await refresh();
    }));
}

const open = (sticker, latest, refresh) => el("section", { class: "ui-block" },
  el("h2", { class: "m-text-5" }, `${money(latest.reward)} is waiting for a finder`),
  el("p", { class: "m-text-8" }, "Whoever scans the sticker will see it."),
  action("I found it myself", "Taking the reward back", async () => { await approve("owner", "cancel", { tag: sticker.tag, case: latest.number }); await refresh(); }, "m-btn-2"));

const claimed = (sticker, latest, refresh) => el("section", { class: "ui-block ui-block--act" },
  el("h2", { class: "m-text-5" }, `Someone has it. ${money(latest.reward)} is set aside for them`),
  el("p", { class: "m-text-8" }, `Pay only when the item is in your hands. The finder's code is ${short(latest.finder)}. If you do not pay by ${when(latest.deadline)}, the reward can go to charity.`),
  action(`I have it back. Pay ${money(latest.reward)}`, "Paying the finder", async () => { await approve("owner", "pay", { tag: sticker.tag, case: latest.number, finder: latest.finder }); await refresh(); }),
  el("details", { class: "ui-more" }, el("summary", {}, "This claim is false"),
    el("p", { class: "m-text-8" }, "You can lock a second reward so that the real finder can claim it. The first one stays locked until it is paid, given up or sent to charity."), lost(sticker, refresh)));

/** The finder's phone shows a code. Scanning it opens this page, and the contract checks the name. */
async function payPage(text) {
  const [id, number, finder] = text.split(".");
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  const state = /^[0-9a-f]{64}$/.test(id) ? await look(fromHex(id)) : null;
  if (!state) throw new Error("That code is not from a Finda sticker.");
  if (state.owner !== me) return show(el("section", { class: "ui-block" }, el("h1", { class: "m-text-5" }, "This belongs to another account"), el("p", { class: "m-text-8" }, "Sign out, then sign in with the account that made the sticker."), el("a", { class: "m-link", href: "#" }, "My things")));
  const { latest } = state;
  if (latest?.status !== "Claimed" || latest.finder !== finder || latest.number !== Number(number)) return show(el("section", { class: "ui-block" }, el("h1", { class: "m-text-5" }, "This code is no longer waiting for payment"), el("a", { class: "m-link", href: kept ? `#thing=${id}` : "#" }, "See the item")));
  show(el("section", { class: "ui-block ui-block--act" },
    el("h1", { class: "m-text-3" }, `Pay ${money(latest.reward)}?`),
    el("p", { class: "m-text-4" }, `${kept?.name ?? "Your item"} was found by ${short(finder)}. Check that you have it in your hands.`),
    action(`Pay ${money(latest.reward)}`, "Paying the finder", async () => {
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
    show(el("section", { class: "ui-block" }, el("h1", { class: "m-text-5" }, "That did not load"), el("p", { class: "m-text-8" }, plain(error)), action("Try again", "Loading", route)));
  }
}
addEventListener("hashchange", route);
route();
