// Pays a finder, and brings a sticker back after a change of phone.
import { look } from "../chain.js";
import { action, el, money, short, show, told } from "../dom.js";
import { readMail, sendReceipt } from "../mail.js";
import { fromHex, openSticker } from "../sticker.js";
import { approve } from "../wallet.js";
import { frame, notice } from "./frame.js";
import { go, here, session, shelf } from "./session.js";

/** The finder's phone shows a code. Scanning it opens this page, and the contract checks the name. */
export async function payPage(text) {
  const still = here();
  const [id, number, finder] = text.split(".");
  frame("home", "Pay the finder");
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  const state = /^[0-9a-f]{64}$/.test(id) ? await look(fromHex(id)) : null;
  if (!still()) return;
  if (!state) return notice("Not a Finda code.");
  if (state.owner !== session.me) return notice("Not your item.", "Sign in with the account that made its sticker.");
  const { latest } = state;
  if (latest?.status !== "Claimed" || latest.finder !== finder || latest.number !== Number(number)) return notice("Already settled.");
  show(el("section", { class: "ui-hero" },
    el("p", { class: "m-text-6" }, kept?.name ?? "Your item"),
    el("h1", { class: "m-text-2" }, `Pay ${money(latest.reward)}?`),
    el("p", { class: "m-text-4" }, `To finder ${short(finder)}. Check that you have it first.`),
    action(`Pay ${money(latest.reward)}`, "Paying", async () => {
      const hash = await approve("owner", "pay", { tag: fromHex(id), case: latest.number, finder });
      if (kept) await sendReceipt(openSticker(kept.secret), latest.number, hash);
      go(kept ? `#thing=${id}` : "#");
    })));
}

/** Brings a sticker back after a change of phone. */
export async function restore(secret) {
  const sticker = openSticker(secret);
  const state = sticker && await look(sticker.tag);
  if (!state || state.owner !== session.me) throw told("That sticker belongs to another account.");
  shelf.add({ secret, name: (await readMail(sticker)).name ?? "My item" });
  go(`#thing=${sticker.id}`);
}
