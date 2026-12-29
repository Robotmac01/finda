// One thing: whether it is lost, its reward, its messages and its sticker.
import { balance, look } from "../chain.js";
import { action, el, money, short, show, told, when } from "../dom.js";
import { sendReceipt } from "../mail.js";
import { openSticker } from "../sticker.js";
import { thread } from "../thread.js";
import { approve } from "../wallet.js";
import { stickerCard } from "./card.js";
import { frame, notice, tile } from "./frame.js";
import { here, session, shelf } from "./session.js";
import { mark, watch } from "./watch.js";
import { summary, tone } from "./words.js";

const DOLLAR = 10_000_000n;
const DAY = 86_400;

export async function thing(id) {
  const still = here();
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  frame("home", kept?.name ?? "My things");
  if (!kept) return notice("Not on this phone.", "Scan the sticker, then tap \"This is mine\".");
  const sticker = openSticker(kept.secret);
  const state = await look(sticker.tag);
  const { latest } = state;
  const refresh = () => still() && thing(id);
  const talk = await thread(sticker, "owner");
  if (!still()) return;
  const head = el("section", { class: "dash-head" }, tile(kept.name), el("h1", {}, kept.name), el("span", { class: `ui-tag ui-tag--${tone(state)}` }, summary(state)));
  show(
    head,
    latest?.status === "Claimed" ? claimed(sticker, latest, refresh) : latest?.status === "Open" ? open(sticker, latest, refresh)
      : el("section", { class: "ui-block ui-block--warm" }, el("h2", { class: "m-text-3" }, "Lost it?"), lost(sticker, refresh)),
    talk,
    stickerCard(kept, sticker));
  watch(head, mark(state), async () => mark(await look(sticker.tag)), refresh);
}

function lost(sticker, refresh) {
  const choose = (name, title, options, chosen) => el("fieldset", { class: "ui-choice" }, el("legend", { class: "m-field__label" }, title),
    options.map(([label, value]) => el("label", {}, el("input", { type: "radio", name, value, checked: value === chosen }), el("span", {}, label))));
  const form = el("form", {},
    choose("reward", "Reward", [["$2", "2"], ["$5", "5"], ["$10", "10"]], "5"),
    choose("hold", "Time to pay, then charity", [["1 minute", "60"], ["7 days", String(7 * DAY)], ["30 days", String(30 * DAY)]], String(7 * DAY)));
  return el("div", {}, form,
    action("Lock the reward", "Locking", async (say) => {
      const { reward, hold } = Object.fromEntries(new FormData(form));
      const held = await balance(session.me);
      if (held < BigInt(reward) * DOLLAR) throw told(`You have ${money(held)}. Pick a smaller reward.`);
      say("Approve on your phone.");
      await approve("owner", "lost", { tag: sticker.tag, reward: BigInt(reward) * DOLLAR, hold: BigInt(hold), charity: 0 });
      await refresh();
    }));
}

const open = (sticker, latest, refresh) => el("section", { class: "ui-block ui-block--warm" },
  el("h2", { class: "m-text-3" }, `${money(latest.reward)} is waiting.`),
  el("p", { class: "m-text-4" }, "The finder sees it when they scan."),
  el("div", { class: "ui-pair" }, el("a", { class: "m-btn-2", href: `#poster=${sticker.id}` }, "Make a lost poster"),
    action("I found it myself", "Returning your money", async () => { await approve("owner", "cancel", { tag: sticker.tag, case: latest.number }); await refresh(); }, "ui-quiet")));

const claimed = (sticker, latest, refresh) => el("section", { class: "ui-block ui-block--act" },
  el("h2", { class: "m-text-3" }, "Someone has it."),
  el("p", { class: "m-text-4" }, `Finder ${short(latest.finder)}. Pay when it is in your hands, before ${when(latest.deadline)}.`),
  action(`Pay ${money(latest.reward)}`, "Paying", async () => { const hash = await approve("owner", "pay", { tag: sticker.tag, case: latest.number, finder: latest.finder }); await sendReceipt(sticker, latest.number, hash); await refresh(); }, "m-btn-2"),
  el("details", { class: "ui-more" }, el("summary", {}, "This claim is false"), el("p", {}, "Lock another reward for the real finder. This one stays locked."), lost(sticker, refresh)));
