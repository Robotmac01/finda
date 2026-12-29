import { action, el, told } from "./dom.js";
import { icon } from "./icons.js";
import { t } from "./language.js";
import { readMail, writeMail } from "./mail.js";
import { mapLink } from "./place.js";

/** Asks the phone where it is, to about ten metres. */
const whereAmI = () => new Promise((done, fail) => {
  if (!navigator.geolocation) return fail(told("This browser cannot share a place."));
  navigator.geolocation.getCurrentPosition(({ coords }) => done({ lat: Number(coords.latitude.toFixed(4)), lon: Number(coords.longitude.toFixed(4)) }),
    ({ code }) => fail(told(code === 1 ? "Location is blocked. Allow it for Finda in your browser." : "Your phone could not find its place. Try again outside.")),
    { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 });
});

// A message somebody is writing survives when the page draws itself again.
const drafts = {};

/** The conversation about one item. It refreshes while the page is open. */
export async function thread(sticker, from) {
  const list = el("ol", { class: "ui-thread", "aria-live": "polite" });
  const load = async () => {
    const { notes } = await readMail(sticker);
    list.replaceChildren(...(notes.length ? notes.map((note) => el("li", { class: note.from === from ? "ui-mine" : "" },
      el("p", { dir: "auto", class: note.from === from ? "m-caption-2" : "m-caption" }, mapLink(note.spot)
        ? el("a", { class: "ui-place", href: mapLink(note.spot), target: "_blank", rel: "noopener noreferrer" }, icon("pin"), t("Open this place in Maps")) : String(note.text))))
      : []));
  };
  await load();
  const timer = setInterval(() => { if (list.isConnected) load().catch(() => {}); else clearInterval(timer); }, 8000);
  const input = el("textarea", { class: "m-field__input", id: "note", rows: 2, maxlength: 500, placeholder: from === "owner" ? "Where can we meet?" : t("I have it"), oninput: ({ target }) => { drafts[sticker.id] = target.value; } });
  input.value = drafts[sticker.id] ?? "";
  return el("section", { class: "ui-block ui-block--dark" },
    el("h2", { class: "m-text-3" }, t("Messages")),
    list,
    el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "note" }, from === "owner" ? "To the finder" : t("To the owner")), input),
    el("div", { class: "ui-pair" }, action(t("Send"), t("Sending"), async () => {
      const text = input.value.trim();
      if (!text) throw told("Write something first.");
      await writeMail(sticker, { kind: "note", from, text });
      input.value = drafts[sticker.id] = "";
      await load();
    }),
    action(t("Share my spot"), t("Finding you"), async () => {
      await writeMail(sticker, { kind: "note", from, text: "Shared a place", spot: await whereAmI() });
      await load();
    }, "ui-quiet")),
    el("p", { class: "m-text-8" }, t("Anyone with the sticker can read this. Meet somewhere public.")));
}
