// Makes a sticker and links it to its owner.
import { connect, look } from "../chain.js";
import { action, el, show, told } from "../dom.js";
import { icon } from "../icons.js";
import { writeMail } from "../mail.js";
import { newSecret, openSticker, readLink } from "../sticker.js";
import { approve } from "../wallet.js";
import { keepListening } from "./alerts.js";
import { frame, notice } from "./frame.js";
import { go, here, session, shelf } from "./session.js";

/** Names a thing. `link` is what a blank sticker from a sheet carries. Without one, a new sticker is made. */
export async function add(link) {
  const still = here();
  const { secret, mood } = readLink(link ?? "");
  const blank = openSticker(secret);
  frame("plus", blank ? "Name this sticker" : "Add a thing");
  if (link && !blank) return notice("Not a Finda sticker.");
  const taken = blank && await look(blank.tag);
  if (!still()) return;
  if (taken) return notice("Already in use.", "Somebody has named this sticker.");
  const name = el("input", { class: "m-field__input", id: "name", maxlength: 40, autocomplete: "off", placeholder: "Black backpack" });
  show(el("section", { class: "ui-block" },
    !blank && el("a", { class: "ui-text", href: "#sheet" }, "Print a sheet of 12 instead"),
    el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "name" }, "What is it?"), name),
    el("div", { class: "dash-chips" }, [["keys", "Keys"], ["wallet", "Wallet"], ["bag", "Bag"], ["phone", "Phone"], ["laptop", "Laptop"]].map(([kind, label]) =>
      el("button", { type: "button", onclick: () => { name.value = `My ${label.toLowerCase()}`; name.focus(); } }, icon(kind), label))),
    action(blank ? "Use this sticker" : "Make its sticker", "Making it", async (say) => {
      const label = name.value.trim();
      if (!label) throw told("Give it a name.");
      const { live } = await connect();
      const sticker = blank ?? openSticker(newSecret());
      say("Approve on your phone.");
      await approve("owner", "register", { tag: sticker.tag, owner: session.me, proof: sticker.registerProof(live.contract, session.me) });
      shelf.add({ secret: sticker.secret, name: label, look: mood });
      keepListening();
      await writeMail(sticker, { kind: "name", from: "owner", text: label });
      go(`#thing=${sticker.id}`);
    })));
}
