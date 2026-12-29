// The sticker's character. It blinks, and speaks when somebody taps it.
import { el } from "./dom.js";
import { character } from "./face.js";

const VOICES = [{ pitch: 1.7, rate: 1.15 }, { pitch: 0.8, rate: 0.95 }, { pitch: 1.5, rate: 1.05 }, { pitch: 1.2, rate: 0.85 }];
const HELLO = ["Help! I'm lost. Are you here to save me?", "Psst. You found me. Play it cool.", "Hi! You found me. Will you take me home?", "I miss my human. Can you take me back?"];

/** What it says, by mood and by what has happened. The first line is on the screen before anyone taps. */
export function lines(look, { reward, claimed, home } = {}) {
  if (home) return ["I'm home! You're my hero.", "My human is so happy. Thank you!"];
  if (claimed) return ["Thank you! Let's go and find my human.", "Meet somewhere busy, okay?"];
  return [HELLO[look], reward ? `There is ${reward} for you, and nobody can take it back.` : "I belong to somebody. Tell them where I am?"];
}

export function talker(look, said, happy) {
  const bubble = el("p", { class: "talk-bubble", "aria-live": "polite" }, said[0]);
  const body = character(look, happy);
  let next = 0, quiet;
  const move = (on) => button.classList.toggle("is-talking", on);
  const button = el("button", { class: "talk", type: "button", "aria-label": "Hear it talk", onclick: () => {
    const text = said[next++ % said.length];
    bubble.textContent = text;
    clearTimeout(quiet);
    move(true);
    // Some phones have no voice, or are muted. The mouth still moves, and the words are in the bubble.
    quiet = setTimeout(() => move(false), 600 + text.length * 65);
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { ...VOICES[look], lang: "en-US", onend: () => { clearTimeout(quiet); move(false); } }));
  } }, body);
  return el("div", { class: "talk-row" }, button, el("div", {}, bubble, el("small", {}, "Tap me. I talk.")));
}
