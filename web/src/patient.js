// The public testnet server is shared by everyone. When it says it is full, wait and ask again.
import { RPC_URL } from "./network.js";

const WAITS = [600, 1200, 2400, 4000];

export async function busy(answer) {
  if (answer.status === 429 || answer.status === 503) return true;
  const { error } = await answer.clone().json().catch(() => ({}));
  return error?.code === -32004 || /queue full|retry later/i.test(error?.message ?? "");
}

const send = globalThis.fetch;
globalThis.fetch = async function patient(input, init) {
  const url = String(input?.url ?? input);
  if (!url.startsWith(RPC_URL)) return send.call(globalThis, input, init);
  for (const wait of WAITS) {
    // A Request can be read once, so each attempt gets its own copy.
    const answer = await send.call(globalThis, input instanceof Request ? input.clone() : input, init);
    if (!await busy(answer)) return answer;
    await new Promise((done) => setTimeout(done, wait * (0.75 + Math.random() / 2)));
  }
  return send.call(globalThis, input, init);
};
