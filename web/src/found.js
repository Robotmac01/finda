import { balance, connect, explorer, look, relay } from "./chain.js";
import { action, el, money, plain, short, show, when } from "./dom.js";
import { readMail } from "./mail.js";
import { qr } from "./qr.js";
import { openSticker } from "./sticker.js";
import { thread } from "./thread.js";
import { approve, create, current } from "./wallet.js";

const sticker = openSticker(location.hash.slice(1));

async function page() {
  if (!sticker) return show(el("section", { class: "ui-hero" }, el("h1", { class: "m-text-3" }, "Scan a Finda sticker"), el("p", { class: "m-text-4" }, "This page opens from the code on a sticker. Part of the link seems to be missing, so scan it again."), el("a", { class: "m-btn", href: "/app" }, "Make a sticker")));
  const state = await look(sticker.tag);
  if (!state) return show(el("section", { class: "ui-hero" }, el("h1", { class: "m-text-3" }, "This sticker is not in use"), el("p", { class: "m-text-4" }, "Nobody has registered it, so Finda cannot reach an owner."), el("a", { class: "m-btn", href: "/app" }, "Make your own")));
  const [me, owner, { name }] = await Promise.all([current("finder"), current("owner"), readMail(sticker)]);
  const item = name ?? "this item";
  const { latest } = state;
  const mine = me && latest?.finder === me;
  const talk = await thread(sticker, "finder");
  const isOwner = owner === state.owner;
  show(
    isOwner && el("aside", { class: "ui-banner" }, el("p", { class: "m-text-8" }, "This is your own sticker. You are seeing what a finder sees."), el("a", { class: "m-link m-text-6", href: `/app#restore=${sticker.secret}` }, "Open it in My things")),
    latest?.status === "Open" ? waiting(item, latest)
      : latest?.status === "Claimed" ? (mine ? handover(item, latest) : taken(item))
      : latest?.status === "Paid" && latest.paidTo === me ? await paid(latest, me)
      : safe(item),
    talk,
    !isOwner && el("p", { class: "ui-foot m-text-7" }, "Is this yours? ", el("a", { class: "m-link", href: `/app#restore=${sticker.secret}` }, "This is mine")));
}

const waiting = (item, latest) => el("section", { class: "ui-hero" },
  el("p", { class: "m-text-6" }, `You found: ${item}`),
  el("h1", { class: "m-text-2" }, money(latest.reward)),
  el("p", { class: "m-text-4" }, "The owner has already locked this reward. Claim it, give the item back, and it is paid to you."),
  action("Claim the reward", "Claiming", async (say) => {
    const { live } = await connect();
    let me = await current("finder");
    if (!me) { say("Use your fingerprint or screen lock. This makes your account."); me = await create("finder"); }
    say("Reserving the reward for you.");
    await relay("found", { tag: sticker.tag, case: latest.number, finder: me, proof: sticker.foundProof(live.contract, latest.number, me) });
    await page();
  }),
  el("ul", { class: "ui-facts m-text-8" },
    el("li", {}, "No app, no password and no fees."),
    el("li", {}, "Once you claim it, the owner cannot take it back."),
    el("li", {}, "If the owner never pays, it goes to charity. They gain nothing by refusing.")),
  el("p", { class: "m-text-7" }, "On Stellar testnet. The money is test money and has no value."));

function handover(item, latest) {
  const target = `${location.origin}/app#pay=${sticker.id}.${latest.number}.${latest.finder}`;
  return el("section", { class: "ui-block ui-block--act" },
    el("h1", { class: "m-text-3" }, `${money(latest.reward)} is reserved for you`),
    el("p", { class: "m-text-4" }, `Arrange to return ${item}. When you meet, ask the owner to scan this code.`),
    el("figure", { class: "ui-sticker ui-sticker--small" }, qr(target, "Code for the owner to scan"), el("figcaption", {}, el("strong", {}, short(latest.finder)), el("span", {}, "Your code"))),
    el("p", { class: "m-text-8" }, `The owner has until ${when(latest.deadline)}. After that the reward can go to charity.`),
    el("p", { class: "m-text-8" }, "Meet somewhere public. Is the owner using this phone? ", el("a", { class: "m-link", href: target }, "Open the owner's side")),
    action("I cannot return it", "Giving it up", async () => { await approve("finder", "give_up", { tag: sticker.tag, case: latest.number }); await page(); }, "ui-quiet"));
}

const taken = (item) => el("section", { class: "ui-hero" }, el("h1", { class: "m-text-3" }, "Someone has already claimed this reward"), el("p", { class: "m-text-4" }, `If you are the one holding ${item}, write to the owner below. They can lock a new reward for you.`));
const safe = (item) => el("section", { class: "ui-hero" }, el("p", { class: "m-text-6" }, `You found: ${item}`), el("h1", { class: "m-text-3" }, "Tell the owner you have it"), el("p", { class: "m-text-4" }, "They may not know it is missing yet, so there is no reward so far. Write to them below."));
const paid = async (latest, me) => el("section", { class: "ui-hero" }, el("h1", { class: "m-text-2" }, `${money(latest.reward)} is yours`), el("p", { class: "m-text-4" }, `Thank you for bringing it back. Your account now holds ${money(await balance(me))} in test money.`), el("a", { class: "m-link m-text-6", href: explorer("contract", me) }, "See it on Stellar"));

let last = "";
async function watch() {
  // Notices the owner's payment without the finder doing anything.
  if (!sticker || document.hidden) return;
  const state = await look(sticker.tag);
  const now = `${state?.cases}${state?.latest?.status}`;
  if (last && now !== last) await page();
  last = now;
}
const start = () => page().catch((error) => { console.error(error); show(el("section", { class: "ui-block" }, el("h1", { class: "m-text-5" }, "That did not load"), el("p", { class: "m-text-8" }, plain(error)), action("Try again", "Loading", start))); });
start().then(() => setInterval(() => watch().catch(() => {}), 6000));
addEventListener("hashchange", () => location.reload());
