// Twelve blank stickers on one page. Nothing is on Stellar until somebody scans one and names their thing.
import { save } from "../art.js";
import { action, el, show } from "../dom.js";
import { LOOKS, face, picture } from "../face.js";
import { newSecret } from "../sticker.js";
import { frame } from "./frame.js";

const COUNT = 12, ACROSS = 3;
// A4 at 300 dots an inch.
const PAGE = { width: 2480, height: 3508, sticker: 640 };

async function drawn(faces) {
  const canvas = Object.assign(document.createElement("canvas"), { width: PAGE.width, height: PAGE.height });
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, PAGE.width, PAGE.height);
  const tall = PAGE.sticker * 380 / 300;
  const gapX = (PAGE.width - ACROSS * PAGE.sticker) / (ACROSS + 1), gapY = (PAGE.height - COUNT / ACROSS * tall) / (COUNT / ACROSS + 1);
  for (const [i, art] of faces.entries()) {
    const image = await createImageBitmap(await picture(art));
    pen.drawImage(image, gapX + (i % ACROSS) * (PAGE.sticker + gapX), gapY + Math.floor(i / ACROSS) * (tall + gapY), PAGE.sticker, tall);
    image.close();
  }
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}

export function sheetPage() {
  frame("home", "Sticker sheet");
  const faces = Array.from({ length: COUNT }, (_, i) => face(`${location.origin}/t#${newSecret()}.${i % LOOKS.length}`, i % LOOKS.length));
  show(el("section", { class: "ui-block" },
    el("p", { class: "m-text-4" }, "12 blank stickers. Stick one on, scan it, and give it a name."),
    el("div", { class: "sheet" }, faces),
    el("div", { class: "ui-pair" },
      action("Save sheet", "Drawing it", async (say) => { save(new File([await drawn(faces)], "Finda stickers.png", { type: "image/png" })); say("Saved. Print it on A4."); }, "m-btn-2"),
      el("button", { class: "ui-quiet", type: "button", onclick: () => print() }, "Print")),
    el("p", { class: "m-text-8" }, "Save or print before you leave. This page makes new stickers each time. Keep blank ones private, because whoever scans one first owns it.")));
}
