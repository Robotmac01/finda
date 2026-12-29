// The few pieces of Stellar's binary format that the server needs. The tests
// compare every one of them with the official SDK.

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const VERSION = { G: 6 << 3, C: 2 << 3 };

export const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
export const toBase64 = (bytes) => {
  let out = "";
  for (const byte of bytes) out += String.fromCharCode(byte);
  return btoa(out);
};
export const sha256 = async (bytes) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

export function join(...parts) {
  const out = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}
export const u32 = (value) => { const out = new Uint8Array(4); new DataView(out.buffer).setUint32(0, value); return out; };
export const u64 = (value) => { const out = new Uint8Array(8); new DataView(out.buffer).setBigUint64(0, BigInt(value)); return out; };
const opaque = (bytes) => join(u32(bytes.length), bytes, new Uint8Array((4 - (bytes.length % 4)) % 4));
const text = (value) => opaque(new TextEncoder().encode(value));

function checksum(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
  }
  return new Uint8Array([crc & 0xff, (crc >> 8) & 0xff]);
}

/** Writes 32 bytes as a Stellar address starting with G (account) or C (contract). */
export function encodeAddress(kind, key) {
  const body = join(new Uint8Array([VERSION[kind]]), key);
  let out = "", bits = 0, value = 0;
  for (const byte of join(body, checksum(body))) {
    value = (value << 8) | byte;
    for (bits += 8; bits >= 5; bits -= 5) out += ALPHABET[(value >> (bits - 5)) & 31];
    value &= (1 << bits) - 1;
  }
  return out;
}

/** Reads a G or C address. Returns null when it is not a real one. */
export function decodeAddress(address) {
  if (typeof address !== "string" || !/^[GC][A-Z2-7]{55}$/.test(address)) return null;
  const bytes = new Uint8Array(35);
  let at = 0, bits = 0, value = 0;
  for (const letter of address) {
    value = (value << 5) | ALPHABET.indexOf(letter);
    if ((bits += 5) >= 8) { bits -= 8; bytes[at++] = value >> bits; value &= (1 << bits) - 1; }
  }
  const key = bytes.slice(1, 33);
  return encodeAddress(address[0], key) === address ? { kind: address[0], key } : null;
}

function scAddress(address) {
  const read = decodeAddress(address);
  if (!read) throw new Error("Not a Stellar address");
  return read.kind === "G" ? join(u32(0), u32(0), read.key) : join(u32(1), read.key);
}

export const val = {
  address: (address) => join(u32(18), scAddress(address)),
  i128: (amount) => {
    const value = BigInt.asUintN(128, BigInt(amount));
    return join(u32(10), u64(value >> 64n), u64(value & 0xffffffffffffffffn));
  },
};

/** A call to a contract function, in the form a transaction carries it. */
export const invoke = (contract, name, args) =>
  join(u32(0), scAddress(contract), text(name), u32(args.length), ...args);

/** Says what a sponsored request wants to do, or null for anything not understood. */
export function describe(func) {
  try {
    const view = new DataView(func.buffer, func.byteOffset, func.byteLength);
    const kind = view.getUint32(0);
    if (kind === 0) {
      if (view.getUint32(4) !== 1) return null;
      const contract = encodeAddress("C", func.slice(8, 40));
      const size = view.getUint32(40);
      if (size > 32) return null;
      const args = 44 + Math.ceil(size / 4) * 4;
      // Finda's own actions name the sticker first, as 32 bytes.
      const names = func.length >= args + 44 && view.getUint32(args + 4) === 13 && view.getUint32(args + 8) === 32;
      return { type: "call", contract, name: new TextDecoder().decode(func.slice(44, 44 + size)), tag: names ? hex(func.slice(args + 12, args + 44)) : null };
    }
    if (kind === 3) {
      // From an account's address, with a salt, running code already on the network.
      if (view.getUint32(4) !== 0 || view.getUint32(8) !== 0 || view.getUint32(12) !== 0 || view.getUint32(80) !== 0) return null;
      if (func.length < 116) return null;
      return { type: "create", wasm: hex(func.slice(84, 116)) };
    }
  } catch { /* too short */ }
  return null;
}

/** An approval that leans on whoever pays the fee would let callers act as the sponsor. */
export const usesSponsor = (approval) => approval.length < 4 || hex(approval.slice(0, 4)) === "00000000";

/** Builds a transaction with one contract action. Returns its bytes and the bytes to sign. */
export async function transaction({ source, sequence, fee, expires, func, auth, resources, network }) {
  const body = join(
    u32(0), source, u32(fee), u64(sequence),
    u32(1), u64(0), u64(expires), // valid until
    u32(0), // no memo
    u32(1), u32(0), u32(24), func, u32(auth.length), ...auth,
    u32(1), resources,
  );
  const hash = await sha256(join(await sha256(new TextEncoder().encode(network)), u32(2), body));
  return {
    hash,
    signed: (signature) => join(u32(2), body, u32(1), source.slice(28), opaque(signature)),
  };
}
