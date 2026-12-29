// Makes a sticker and links it to its owner.
import { connect } from "../chain.js";
import { action, el, show, told } from "../dom.js";
import { icon } from "../icons.js";
import { writeMail } from "../mail.js";
import { newSecret, openSticker } from "../sticker.js";
import { approve } from "../wallet.js";
import { keepListening } from "./alerts.js";
import { frame } from "./frame.js";
import { go, session, shelf } from "./session.js";

export function add() {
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
      await approve("owner", "register", { tag: sticker.tag, owner: session.me, proof: sticker.registerProof(live.contract, session.me) });
      shelf.add({ secret: sticker.secret, name: label });
      keepListening();
      await writeMail(sticker, { kind: "name", from: "owner", text: label });
      go(`#thing=${sticker.id}`);
    })));
}
