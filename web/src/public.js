// The link on a lost poster. It names a sticker by its public half, which cannot be used to claim.
const base64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const bytes = (text) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hex = (list) => [...list].map((b) => b.toString(16).padStart(2, "0")).join("");
const LONGEST = 40;

export const publicLink = (origin, id, name, mood) => `${origin}/lost#${base64(id.match(/../g).map((pair) => parseInt(pair, 16)))}.${base64(new TextEncoder().encode(name))}.${mood}`;

/** Reads a poster's link. Returns null if it is not one. */
export function readPublic(hash) {
  const [, id, coded, mood] = /^#?([\w-]{43})(?:\.([\w-]{1,240}))?(?:\.(\d))?$/.exec(hash) ?? [];
  if (!id) return null;
  let name = "";
  try { name = new TextDecoder("utf-8", { fatal: true }).decode(bytes(coded ?? "")); } catch { /* A damaged name is left out. */ }
  return { id: hex(bytes(id)), mood: mood && Number(mood), name: [...name].slice(0, LONGEST).join("").trim() || "Someone's item" };
}
