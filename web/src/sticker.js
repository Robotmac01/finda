// A sticker is a key. Its secret half is in the QR code, after the #, which
// browsers never send to a server. Its public half is what the contract stores.
import { Address, Keypair } from "@stellar/stellar-sdk";

const words = new TextEncoder();
const join = (...parts) => Uint8Array.from(parts.flatMap((part) => [...part]));
export const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
export const fromHex = (text) => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const base64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const newSecret = () => base64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** What follows the # in a sticker's link: its secret, then its mood. Older stickers have no mood. */
export function readLink(hash) {
  const [secret, mood] = hash.replace(/^#/, "").split(".");
  return { secret, mood: /^\d$/.test(mood ?? "") ? Number(mood) : undefined };
}

/** Opens a sticker from the text after the # in its link. Returns null if it is not one. */
export function openSticker(secret) {
  if (!/^[\w-]{43}$/.test(secret ?? "")) return null;
  const seed = fromBase64(secret.replace(/-/g, "+").replace(/_/g, "/"));
  const pair = Keypair.fromRawEd25519Seed(seed);
  const tag = pair.rawPublicKey();
  const address = (value) => new Address(value).toScVal().toXdr();
  let sealing;
  const sealKey = () => (sealing ??= crypto.subtle.importKey("raw", seed, "HKDF", false, ["deriveKey"]).then((key) =>
    crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: tag, info: words.encode("finda messages") }, key, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])));
  return {
    secret, tag, id: hex(tag),
    /** Proves this sticker was seen by whoever is registering it. */
    registerProof: (contract, owner) => pair.sign(join(words.encode("finda:register"), address(contract), address(owner))),
    /** Proves this sticker was seen by the finder. It names the finder, so nobody else can use it. */
    foundProof: (contract, number, finder) => {
      const count = new Uint8Array(4);
      new DataView(count.buffer).setUint32(0, number);
      return pair.sign(join(words.encode("finda:found"), address(contract), count, address(finder)));
    },
    /** Asks for alerts about this sticker on one phone. */
    alertProof: (endpoint) => base64(pair.sign(words.encode(`finda:alert${endpoint}`))),
    /** Encrypts a message so that only people with the sticker can read it. */
    seal: async (message) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await sealKey(), words.encode(JSON.stringify(message))));
      const box = base64(join(iv, sealed));
      return { box, proof: base64(pair.sign(words.encode(`finda:message${box}`))) };
    },
    unseal: async (box) => {
      try {
        const bytes = fromBase64(box);
        return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await sealKey(), bytes.slice(12))));
      } catch { return null; }
    },
  };
}
