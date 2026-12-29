import { told } from "./dom.js";
import { post } from "./chain.js";

/** Reads a sticker's messages. Only someone holding the sticker can open them. */
export async function readMail(sticker) {
  const answer = await fetch(`/api/messages/${sticker.id}`);
  if (!answer.ok) throw told("Messages could not be loaded. Try again.");
  const opened = await Promise.all((await answer.json()).map(async ({ box, at }) => ({ at, ...(await sticker.unseal(box)) })));
  const name = opened.find((message) => message.kind === "name")?.text;
  const receipts = Object.fromEntries(opened.filter(({ kind, hash }) => kind === "receipt" && /^[0-9a-f]{64}$/.test(hash)).map(({ case: number, hash }) => [number, hash]));
  return { name, receipts, notes: opened.filter((message) => message.kind === "note") };
}

export const writeMail = async (sticker, message) => post(`/api/messages/${sticker.id}`, await sticker.seal({ ...message, id: crypto.randomUUID() }));

/** Tells the finder which transaction paid them, for their card. The payment does not depend on it. */
export const sendReceipt = (sticker, number, hash) => writeMail(sticker, { kind: "receipt", from: "owner", case: number, hash }).catch(console.warn);
