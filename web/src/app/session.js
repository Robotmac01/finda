// What this phone remembers: who is signed in, their stickers and their last dashboard.
import { openSticker } from "../sticker.js";
import { look } from "../chain.js";

export const session = { me: null };

export const shelf = {
  all() { try { return JSON.parse(localStorage.getItem("finda:things")) ?? []; } catch { return []; } },
  add(thing) {
    const things = this.all();
    const at = things.findIndex(({ secret }) => secret === thing.secret);
    things.splice(at < 0 ? things.length : at, 1, thing);
    localStorage.setItem("finda:things", JSON.stringify(things));
  },
};

/** This account's stickers on this phone, with what the contract says about them now. Two people can share a phone. */
export const load = async () => (await Promise.all(shelf.all().map(async (thing) => {
  const sticker = openSticker(thing.secret);
  return { ...thing, sticker, state: await look(sticker.tag) };
}))).filter(({ state }) => !state || state.owner === session.me);

/** Kept so that the next visit starts with this dashboard. early.js puts it back. */
export const last = {
  save: () => { try { localStorage.setItem("finda:last", JSON.stringify(Object.fromEntries(["top", "view", "tabs"].map((id) => [id, document.getElementById(id).innerHTML])))); } catch { /* A full phone only means a slower start. */ } },
  clear: () => localStorage.removeItem("finda:last"),
};

/** Says whether the person is still where they were. A slow screen asks before it draws, so it never covers a newer one. */
export const here = () => {
  const { hash } = location;
  return () => location.hash === hash;
};

/** Opens a screen, and opens it again when it is already the current one. */
export const go = (hash) => {
  if (location.hash === hash || (hash === "#" && !location.hash)) dispatchEvent(new Event("hashchange"));
  else location.hash = hash;
};
