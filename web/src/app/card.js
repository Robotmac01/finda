// The sticker itself: its face, and ways to print, save or copy it.
import { action, el } from "../dom.js";
import { LOOKS, face, moodOf, picture } from "../face.js";
import { shelf } from "./session.js";

/** The mood travels in the link, so the character a finder meets is the one on the sticker. */
const link = (sticker, look) => `${location.origin}/t#${sticker.secret}.${look}`;

export function stickerCard(kept, sticker) {
  const art = el("div", { class: "face", id: "sticker" });
  const chosen = moodOf(sticker.id, kept.look);
  let mood;
  const draw = (look) => { mood = look; art.replaceChildren(face(link(sticker, look), look)); };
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
      action("Copy link", "Copying", async (say) => { await navigator.clipboard.writeText(link(sticker, mood)); say("Copied. Keep it private."); }, "ui-quiet")),
    el("p", { class: "m-text-8" }, "Keep a copy in case you lose this phone."));
}
