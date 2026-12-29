import { balance, connect, explorer, look, relay } from "./chain.js";
import { action, el, money, plain, short, show, when } from "./dom.js";
import { stellar } from "./icons.js";
import { readMail } from "./mail.js";
import { qr } from "./qr.js";
import { openSticker } from "./sticker.js";
import { thread } from "./thread.js";
import { approve, create, current } from "./wallet.js";

const sticker = openSticker(location.hash.slice(1));

const PHOTO = "https://images.unsplash.com/photo-1614330315526-166f2d71e544?w=1200&q=75&auto=format&fit=crop";
const hero = (...children) => el("section", { class: "ui-hero ui-hero--photo", style: `--photo:url(${PHOTO})` }, children);

async function page() {
  if (!sticker) return show(hero(el("h1", { class: "m-text-2" }, "Scan a sticker."), el("a", { class: "m-btn", href: "/app" }, "Make one")));
  const state = await look(sticker.tag);
  if (!state) return show(hero(el("h1", { class: "m-text-2" }, "Not in use."), el("a", { class: "m-btn", href: "/app" }, "Make your own")));
  const [me, owner, { name }] = await Promise.all([current("finder"), current("owner"), readMail(sticker)]);
  const item = name ?? "Someone's item";
  const { latest } = state;
  const talk = await thread(sticker, "finder");
  talk.append(el("a", { class: "ui-text", href: `/app#restore=${sticker.secret}` }, owner === state.owner ? "Back to my side" : "This is mine"));
  show(
    latest?.status === "Open" ? waiting(item, latest)
      : latest?.status === "Claimed" ? (me && latest.finder === me ? handover(latest) : hero(el("p", { class: "m-text-6" }, item), el("h1", { class: "m-text-2" }, "Already claimed."), el("p", { class: "m-text-4" }, "Is it with you? Tell the owner.")))
      : latest?.status === "Paid" && latest.paidTo === me ? await paid(latest, me)
      : hero(el("p", { class: "m-text-6" }, item), el("h1", { class: "m-text-2" }, "You found it."), el("p", { class: "m-text-4" }, "No reward yet. Tell the owner.")),
    talk);
}

const waiting = (item, latest) => hero(
  el("p", { class: "m-text-6" }, item),
  el("h1", { class: "m-text-2" }, `${money(latest.reward)} to bring it back.`),
  el("p", { class: "m-text-4" }, "Locked for you. The owner cannot take it back once you claim."),
  action("Claim it", "Claiming", async (say) => {
    const { live } = await connect();
    let me = await current("finder");
    if (!me) { say("Follow the prompt on your phone."); me = await create("finder"); }
    say("Reserving it for you.");
    await relay("found", { tag: sticker.tag, case: latest.number, finder: me, proof: sticker.foundProof(live.contract, latest.number, me) });
    await page();
  }));

function handover(latest) {
  const target = `${location.origin}/app#pay=${sticker.id}.${latest.number}.${latest.finder}`;
  return el("section", { class: "ui-hero" },
    el("h1", { class: "m-text-2" }, `${money(latest.reward)} is yours when you meet.`),
    el("p", { class: "m-text-4" }, "Ask the owner to scan this."),
    el("figure", { class: "ui-sticker ui-sticker--small" }, qr(target, "Code for the owner to scan"), el("figcaption", {}, el("strong", {}, short(latest.finder)))),
    el("p", { class: "m-text-8" }, `They have until ${when(latest.deadline)}. Meet somewhere public.`),
    el("a", { class: "ui-text", href: target }, "Owner is on this phone"),
    action("I cannot return it", "Giving it up", async () => { await approve("finder", "give_up", { tag: sticker.tag, case: latest.number }); await page(); }, "ui-quiet"));
}

const paid = async (latest, me) => hero(el("h1", { class: "m-text-2" }, `${money(latest.reward)} is yours.`), el("p", { class: "m-text-4" }, `You have ${money(await balance(me))} in test money.`), el("a", { class: "m-btn", href: explorer("contract", me) }, stellar(), "See it on Stellar"));

let last = "";
async function watch() {
  // Notices the owner's payment without the finder doing anything.
  if (!sticker || document.hidden) return;
  const state = await look(sticker.tag);
  const now = `${state?.cases}${state?.latest?.status}`;
  if (last && now !== last) await page();
  last = now;
}
const start = () => page().catch((error) => { console.error(error); show(hero(el("h1", { class: "m-text-2" }, "That did not load."), el("p", { class: "m-text-4" }, plain(error)), action("Try again", "Loading", start))); });
start().then(() => setInterval(() => watch().catch(() => {}), 6000));
addEventListener("hashchange", () => location.reload());
