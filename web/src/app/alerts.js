// Alerts on this phone when a finder claims one of the owner's things.
import { post } from "../chain.js";
import { action, el, told } from "../dom.js";
import { icon } from "../icons.js";
import { openSticker } from "../sticker.js";
import { shelf } from "./session.js";

const KEPT = "finda:alerts";
const possible = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isApple = () => /iPhone|iPad/.test(navigator.userAgent);
const remembered = () => { try { return JSON.parse(localStorage.getItem(KEPT)); } catch { return null; } };
export const areOn = () => possible() && Notification.permission === "granted" && Boolean(remembered());

/** Tells the server to ring this phone for every sticker on it. Safe to call again. */
async function listen() {
  const worker = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  let subscription = await worker.pushManager.getSubscription();
  if (!subscription) {
    const { key } = await (await fetch("/api/push-key")).json();
    subscription = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .catch((error) => { console.warn(error); throw told("This browser could not turn on alerts. Try Chrome or Safari."); });
  }
  const { endpoint } = subscription;
  const kept = remembered();
  const done = kept?.endpoint === endpoint ? kept.ids : [];
  for (const { secret } of shelf.all()) {
    const sticker = openSticker(secret);
    if (done.includes(sticker.id)) continue;
    await post(`/api/alerts/${sticker.id}`, { endpoint, proof: sticker.alertProof(endpoint) });
    done.push(sticker.id);
  }
  localStorage.setItem(KEPT, JSON.stringify({ endpoint, ids: done }));
}

/** Covers stickers made since alerts were turned on. */
export const keepListening = () => (areOn() ? listen().catch(console.warn) : undefined);

/** Someone who signs out should not hear about these things any more. */
export async function stopListening() {
  localStorage.removeItem(KEPT);
  if (!possible()) return;
  const subscription = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  await subscription?.unsubscribe();
}

/** Offers alerts, while they are off and this phone can have them. */
export function alertCard(redraw) {
  if (areOn()) return null;
  const card = (...parts) => el("section", { class: "dash-bell" }, el("span", { class: "dash-tile" }, icon("bell")), el("div", {}, el("h2", {}, "Hear it the moment it is found"), parts));
  if (!possible()) return isApple() ? card(el("p", {}, "On iPhone, tap Share, then Add to Home Screen. Open Finda from there and sign in.")) : null;
  if (Notification.permission === "denied") return null;
  return card(action("Turn on alerts", "Turning on", async () => {
    if (await Notification.requestPermission() !== "granted") throw told("Alerts are off. Allow notifications for Finda in your browser.");
    await listen();
    await redraw();
  }, "m-btn-2"));
}
