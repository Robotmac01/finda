// Rings an owner's phone. The alert is empty: it does not say what was found, or whose it is.
const SERVICES = ["fcm.googleapis.com", "updates.push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"];
const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const words = (value) => new TextEncoder().encode(value);

/** Only the browser makers' own services, so nobody can point our server at another address. */
export function isPushService(endpoint, services = SERVICES) {
  try {
    const { protocol, host } = new URL(endpoint);
    return endpoint.length < 1000 && protocol === "https:" && services.some((name) => (name.startsWith(".") ? host.endsWith(name) : host === name));
  } catch { return false; }
}

export async function makeKey() {
  const made = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  return { secret: new Uint8Array(await crypto.subtle.exportKey("pkcs8", made.privateKey)), open: new Uint8Array(await crypto.subtle.exportKey("raw", made.publicKey)) };
}

export const openHalf = ({ open }) => base64url(open);

/** The signed pass that push services ask for. It names one service and lasts 12 hours. */
export async function pass(pair, audience, contact) {
  const claims = { aud: audience, exp: Math.floor(Date.now() / 1000) + 43_200, sub: contact };
  const content = [{ typ: "JWT", alg: "ES256" }, claims].map((part) => base64url(words(JSON.stringify(part)))).join(".");
  const key = await crypto.subtle.importKey("pkcs8", pair.secret, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, words(content));
  return `vapid t=${content}.${base64url(signature)}, k=${openHalf(pair)}`;
}
