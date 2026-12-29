// Makes a poster for a lost thing. Its link shows the reward, but never the sticker's key.
import { poster, save, share } from "../art.js";
import { look } from "../chain.js";
import { action, el, money, show } from "../dom.js";
import { moodOf } from "../face.js";
import { publicLink } from "../public.js";
import { openSticker } from "../sticker.js";
import { frame, notice } from "./frame.js";
import { here, shelf } from "./session.js";

export async function posterPage(id) {
  const still = here();
  frame("home", "Lost poster", `#thing=${id}`);
  const kept = shelf.all().find(({ secret }) => openSticker(secret)?.id === id);
  const { latest } = kept ? await look(openSticker(kept.secret).tag) : {};
  if (!still()) return;
  if (latest?.status !== "Open") return notice("No poster needed.", "This is not waiting for a finder.");
  const mood = moodOf(id, kept.look);
  const link = publicLink(location.origin, id, kept.name, mood);
  const reward = money(latest.reward);
  const picture = el("img", { class: "poster", alt: `Poster: lost, ${kept.name}, ${reward} reward` });
  const seen = el("input", { class: "m-field__input", id: "seen", maxlength: 60, autocomplete: "off", placeholder: "Ikeja bus stop, Monday" });
  let blob, drawing;
  // Ready before it is needed, because phones only share straight after a tap.
  const draw = async () => {
    const mine = drawing = Symbol();
    const made = await poster({ look: mood, name: kept.name, reward, seen: seen.value.trim(), link });
    if (mine !== drawing) return;
    URL.revokeObjectURL(picture.src);
    blob = made;
    picture.src = URL.createObjectURL(made);
  };
  seen.addEventListener("input", draw);
  await draw();
  if (!still()) return;
  show(el("section", { class: "ui-block" },
    picture,
    el("div", { class: "m-field" }, el("label", { class: "m-field__label", for: "seen" }, "Last seen (optional)"), seen),
    el("div", { class: "ui-pair" },
      action("Share poster", "Sharing", async (tell) => tell(await share(blob, `Lost ${kept.name}`, `Lost: ${kept.name}. ${reward} in test money, already locked. ${link}`)), "m-btn-2"),
      action("Save", "Saving", async (tell) => { save(new File([blob], `Lost ${kept.name.replace(/[^\p{L}\p{N} _-]/gu, "")}.png`, { type: "image/png" })); tell("Saved."); }, "ui-quiet"),
      action("Copy link", "Copying", async (tell) => { await navigator.clipboard.writeText(link); tell("Copied. Safe to post anywhere."); }, "ui-quiet")),
    el("p", { class: "m-text-8" }, "Anyone can see this poster. Only the sticker itself can claim the money.")));
}
