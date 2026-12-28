// Runs all four ways a reward can end, as real testnet transactions between new accounts.
//   npm run journey            uses the live contract
import { fileURLToPath } from "node:url";
import { Asset, Operation } from "@stellar/stellar-sdk";
import { newSecret, openSticker } from "../web/src/sticker.js";
import { connect, newAccount, send, wait } from "./network.mjs";

const DOLLAR = 10_000_000n;
const SHORT = 60n, LONG = 30n * 86_400n;

/** `fund` gives an account test dollars. Whoever controls the token supplies it. */
export async function journey({ contract, asset, fund, log = console.log }) {
  const [owner, finder] = await Promise.all([newAccount(), newAccount()]);
  for (const person of [owner, finder]) await send(person, Operation.changeTrust({ asset }));
  await fund(owner.publicKey());
  const asOwner = await connect(contract, owner), asFinder = await connect(contract, finder);
  const steps = [];
  const step = async (story, what, work) => {
    const { hash, result } = await work;
    steps.push({ story, what, hash });
    log(`${story}: ${what}  https://stellar.expert/explorer/testnet/tx/${hash}`);
    return result;
  };
  const begin = async (story, hold) => {
    const sticker = openSticker(newSecret());
    await step(story, "The owner registers a sticker", asOwner("register", { tag: sticker.tag, owner: owner.publicKey(), proof: sticker.registerProof(contract, owner.publicKey()) }));
    await step(story, "The owner locks $5", asOwner("lost", { tag: sticker.tag, reward: 5n * DOLLAR, hold, charity: 0 }));
    return sticker;
  };
  const claim = (story, sticker) => step(story, "A finder claims it with the sticker", asFinder("found", { tag: sticker.tag, case: 1, finder: finder.publicKey(), proof: sticker.foundProof(contract, 1, finder.publicKey()) }));

  const returned = await begin("Returned", LONG);
  await claim("Returned", returned);
  await step("Returned", "The owner pays the finder", asOwner("pay", { tag: returned.tag, case: 1, finder: finder.publicKey() }));

  const alone = await begin("Found it myself", LONG);
  await step("Found it myself", "The owner takes the reward back, before any claim", asOwner("cancel", { tag: alone.tag, case: 1 }));

  const unpaid = await begin("Owner never paid", SHORT);
  const deadline = Number(await claim("Owner never paid", unpaid)) * 1000;
  while (Date.now() < deadline + 8000) await wait(2000);
  await step("Owner never paid", "The time is up, so the reward goes to charity", asFinder("donate", { tag: unpaid.tag, case: 1 }));

  // Left claimed for 30 days, so that anyone can try to cheat it on the proof page.
  const open = await begin("Still claimed", LONG);
  await claim("Still claimed", open);
  return { steps, proof: { tag: open.id, case: 1, owner: owner.publicKey(), finder: finder.publicKey() } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = process.env.SITE_URL ?? "https://finda.mobin-api.workers.dev";
  const live = await (await fetch(`${site}/deployment.json`)).json();
  const [code, issuer] = live.asset.split(":");
  console.log(`Contract ${live.contract}\nEach step below is a real testnet transaction. The charity step waits one minute.\n`);
  await journey({ contract: live.contract, asset: new Asset(code, issuer), fund: async (address) => {
    const answer = await fetch(`${site}/api/gift`, { method: "POST", body: JSON.stringify({ address }) });
    const { success, error } = await answer.json();
    if (!success) throw new Error(error);
  } });
  console.log("\nAll four endings worked.");
}
