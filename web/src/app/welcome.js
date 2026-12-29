// The first screen: make an account, or open one.
import { action, el, show } from "../dom.js";
import { LOOKS, face } from "../face.js";
import { stellar } from "../icons.js";
import { create, gift, signIn } from "../wallet.js";
import { bare } from "./frame.js";
import { go, session } from "./session.js";

const PHOTO = "https://images.unsplash.com/photo-1760909148912-1f3f45ab3f5c?w=900&h=1000&q=75&auto=format&fit=crop&crop=bottom";

/** Afterwards the person goes where they were heading, such as to a sticker they have just scanned. */
export function welcome() {
  bare();
  const art = el("div", { class: "hello-face" });
  let look = 2;
  const draw = () => art.replaceChildren(el("div", { class: "face" }, face(location.origin, look)));
  draw();
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const timer = setInterval(() => {
      if (!art.isConnected) return clearInterval(timer);
      look = (look + 1) % LOOKS.length;
      draw();
    }, 3500);
  }
  show(el("section", { class: "hello" },
    el("div", { class: "hello-top" }, el("img", { src: PHOTO, alt: "A yellow backpack left alone on a station bench" }), art),
    el("h1", {}, "Label it before you lose it."),
    el("p", {}, "No password. Just your fingerprint."),
    action("Create my account", "Creating", async (say) => {
      say("Follow the prompt on your phone.");
      session.me = await create("owner");
      say("Adding $20 in test money.");
      await gift(session.me).catch(console.warn);
      go(location.hash || "#");
    }),
    action("I have an account", "Opening", async () => { session.me = await signIn("owner"); go(location.hash || "#"); }, "ui-text"),
    el("p", { class: "on-stellar" }, "Built on ", stellar(), " Stellar")));
}
