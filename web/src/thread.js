import { action, el, told } from "./dom.js";
import { readMail, writeMail } from "./mail.js";

/** The conversation about one item. It refreshes while the page is open. */
export async function thread(sticker, from) {
  const list = el("ol", { class: "ui-thread", "aria-live": "polite" });
  const load = async () => {
    const { notes } = await readMail(sticker);
    list.replaceChildren(...(notes.length ? notes.map((note) => el("li", { class: note.from === from ? "ui-mine" : "" },
      el("p", { class: note.from === from ? "m-caption-2" : "m-caption" }, String(note.text))))
      : []));
  };
  await load();
  const timer = setInterval(() => { if (list.isConnected) load().catch(() => {}); else clearInterval(timer); }, 8000);
  const input = el("textarea", { class: "m-field__input", id: "note", rows: 2, maxlength: 500, placeholder: from === "owner" ? "Where can we meet?" : "I have it" });
  return el("section", { class: "ui-block ui-block--dark" },
    el("h2", { class: "m-text-3" }, "Messages"),
    list,
    el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "note" }, from === "owner" ? "To the finder" : "To the owner"), input),
    action("Send", "Sending", async () => {
      const text = input.value.trim();
      if (!text) throw told("Write something first.");
      await writeMail(sticker, { kind: "note", from, text });
      input.value = "";
      await load();
    }));
}
