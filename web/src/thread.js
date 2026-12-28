import { action, el } from "./dom.js";
import { readMail, writeMail } from "./mail.js";

/** The conversation about one item. It refreshes while the page is open. */
export async function thread(sticker, from) {
  const list = el("ol", { class: "ui-thread", "aria-live": "polite" });
  const load = async () => {
    const { notes } = await readMail(sticker);
    list.replaceChildren(...(notes.length ? notes.map((note) => el("li", { class: note.from === from ? "ui-mine" : "" },
      el("p", { class: note.from === from ? "m-caption-2" : "m-caption" }, String(note.text)),
      el("span", { class: "m-text-7" }, note.from === from ? "You" : note.from === "owner" ? "Owner" : "Finder")))
      : [el("li", { class: "m-text-8" }, "No messages yet.")]));
  };
  await load();
  const timer = setInterval(() => { if (list.isConnected) load().catch(() => {}); else clearInterval(timer); }, 8000);
  const input = el("textarea", { class: "m-field__input", id: "note", rows: 2, maxlength: 500, placeholder: from === "owner" ? "Where can we meet?" : "I found this near the bus stop" });
  return el("section", { class: "ui-block" },
    el("h2", { class: "m-text-5" }, "Messages"),
    list,
    el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "note" }, from === "owner" ? "Write to the finder" : "Write to the owner"), input),
    action("Send message", "Sending", async () => {
      const text = input.value.trim();
      if (!text) throw new Error("Write a message first.");
      await writeMail(sticker, { kind: "note", from, text });
      input.value = "";
      await load();
    }, "m-btn-2"),
    el("p", { class: "m-text-7" }, "Only people who have the sticker can read these. Your phone number is not shared."));
}
