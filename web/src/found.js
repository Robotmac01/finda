import { balance, connect, explorer, look, relay } from "./chain.js";
import { heroCard, share } from "./art.js";
import { action, el, money, plain, short, show, when } from "./dom.js";
import { stellar } from "./icons.js";
import { readMail } from "./mail.js";
import { qr } from "./qr.js";
import { mark } from "./app/watch.js";
import { t, useLanguage } from "./language.js";
import { languageMenu } from "./picker.js";
import { moodOf } from "./face.js";
import { openSticker, readLink } from "./sticker.js";
import { lines, talker } from "./talk.js";
import { thread } from "./thread.js";
import { approve, create, current } from "./wallet.js";

const { secret, mood } = readLink(location.hash);
const sticker = openSticker(secret);
const face = sticker && moodOf(sticker.id, mood);

const PHOTO = "https://images.unsplash.com/photo-1614330315526-166f2d71e544?w=1200&q=75&auto=format&fit=crop";
const hero = (...children) => el("section", { class: "ui-hero ui-hero--photo", style: `--photo:url(${PHOTO})` }, [languageMenu(() => page()), ...children]);
const title = (text) => el("h1", { class: "m-text-2" }, text);

let shown;
async function page() {
  if (!sticker) return show(hero(title(t("Scan a sticker.")), el("a", { class: "m-btn", href: "/app" }, t("Make one"))));
  const state = await look(sticker.tag);
  shown = mark(state);
  if (!state) return show(hero(talker(face, lines(face, { fresh: true })), title(t("This sticker is new.")), el("p", { class: "m-text-4" }, t("Is it yours? Put it on something you love.")), el("a", { class: "m-btn", href: `/app#start=${secret}.${face}` }, t("Use this sticker"))));
  const [me, owner, { name, receipts }] = await Promise.all([current("finder"), current("owner"), readMail(sticker)]);
  const item = name ?? t("Someone's item");
  const { latest } = state;
  const talk = await thread(sticker, "finder");
  talk.append(el("a", { class: "ui-text", href: `/app#restore=${sticker.secret}` }, owner === state.owner ? t("Back to my side") : t("This is mine")));
  show(
    latest?.status === "Open" ? waiting(item, latest)
      : latest?.status === "Claimed" ? (me && latest.finder === me ? handover(latest) : hero(el("p", { class: "m-text-6" }, item), title(t("Already claimed.")), el("p", { class: "m-text-4" }, t("Is it with you? Tell the owner."))))
      : latest?.status === "Paid" && latest.paidTo === me ? await paid(item, latest, me, receipts[latest.number])
      : hero(talker(face, lines(face)), el("p", { class: "m-text-6" }, item), title(t("You found it.")), el("p", { class: "m-text-4" }, t("No reward yet. Tell the owner."))),
    talk);
}

const waiting = (item, latest) => hero(
  talker(face, lines(face, { reward: money(latest.reward) })),
  el("p", { class: "m-text-6" }, item),
  title(t("{money} to bring it back.", { money: money(latest.reward) })),
  el("p", { class: "m-text-4" }, t("Locked for you. The owner cannot take it back once you claim.")),
  action(t("Claim it"), t("Claiming"), async (say) => {
    const { live } = await connect();
    let me = await current("finder");
    if (!me) { say(t("Follow the prompt on your phone.")); me = await create("finder"); }
    say(t("Reserving it for you."));
    await relay("found", { tag: sticker.tag, case: latest.number, finder: me, proof: sticker.foundProof(live.contract, latest.number, me) });
    await page();
  }));

function handover(latest) {
  const target = `${location.origin}/app#pay=${sticker.id}.${latest.number}.${latest.finder}`;
  return el("section", { class: "ui-hero" },
    languageMenu(() => page()),
    talker(face, lines(face, { claimed: true }), true),
    title(t("{money} is yours when you meet.", { money: money(latest.reward) })),
    el("p", { class: "m-text-4" }, t("Ask the owner to scan this.")),
    el("figure", { class: "ui-sticker ui-sticker--small" }, qr(target, "Code for the owner to scan"), el("figcaption", {}, el("strong", {}, short(latest.finder)))),
    el("p", { class: "m-text-8" }, t("They have until {time}. Meet somewhere public.", { time: when(latest.deadline) })),
    el("a", { class: "ui-text", href: target }, t("Owner is on this phone")),
    action(t("I cannot return it"), t("Giving it up"), async () => { await approve("finder", "give_up", { tag: sticker.tag, case: latest.number }); await page(); }, "ui-quiet"));
}

async function paid(item, latest, me, receipt) {
  const link = receipt ? explorer("tx", receipt) : explorer("contract", me);
  const [held, card] = await Promise.all([balance(me), heroCard({ look: face, name: item, reward: money(latest.reward), link, site: location.host })]);
  return hero(
    talker(face, lines(face, { home: true }), true),
    title(t("{money} is yours.", { money: money(latest.reward) })),
    el("p", { class: "m-text-4" }, t("You have {money} in test money.", { money: money(held) })),
    el("img", { class: "poster", src: URL.createObjectURL(card), alt: `Card: I brought it home. ${item}, ${money(latest.reward)} paid on Stellar` }),
    el("div", { class: "ui-pair" },
      action(t("Share my card"), t("Sharing"), async (say) => say(t(await share(card, "I brought it home", `I brought it home with Finda. ${link}`)))),
      el("a", { class: "ui-quiet ui-link", href: link }, stellar(), t("See it on Stellar"))));
}

async function watch() {
  // Notices the owner's payment without the finder doing anything.
  if (!sticker || document.hidden) return;
  const seen = shown;
  const now = mark(await look(sticker.tag));
  // The page may have drawn itself again while we were asking.
  if (seen && seen === shown && now !== seen) { await page(); scrollTo({ top: 0, behavior: "smooth" }); }
}
const start = () => useLanguage().then(page).catch((error) => { console.error(error); show(hero(title(t("That did not load.")), el("p", { class: "m-text-4" }, t(plain(error))), action(t("Try again"), t("Loading"), start))); });
start().then(() => setInterval(() => watch().catch(() => {}), 6000));
addEventListener("hashchange", () => location.reload());
