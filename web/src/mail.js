import { told } from "./dom.js";
import { post } from "./chain.js";

/** Reads a sticker's messages. Only someone holding the sticker can open them. */
export async function readMail(sticker) {
  const answer = await fetch(`/api/messages/${sticker.id}`);
  if (!answer.ok) throw told("Messages could not be loaded. Try again.");
  const opened = await Promise.all((await answer.json()).map(async ({ box, at }) => ({ at, ...(await sticker.unseal(box)) })));
  const name = opened.find((message) => message.kind === "name")?.text;
  return { name, notes: opened.filter((message) => message.kind === "note") };
}

export const writeMail = async (sticker, message) => post(`/api/messages/${sticker.id}`, await sticker.seal({ ...message, id: crypto.randomUUID() }));
