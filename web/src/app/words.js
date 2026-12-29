// How a reward is described to its owner. No page elements here, so it can be tested alone.
import { money } from "../dom.js";

const day = (seconds) => new Date(Number(seconds) * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export const tone = (state) => ({ Open: "wait", Claimed: "act" })[state?.latest?.status] ?? "calm";
export const summary = (state) => ({ Open: "Lost", Claimed: "Found", Paid: "Returned", Donated: "Given to charity", Returned: "Safe" })[state?.latest?.status] ?? "Safe";

/** What became of one reward, for the history. */
export const past = ({ status, reward }) => ({
  Open: `Lost. ${money(reward)} is waiting`, Claimed: `Found. ${money(reward)} to pay`, Paid: `Returned. You paid ${money(reward)}`,
  Donated: `${money(reward)} went to charity`, Returned: `${money(reward)} came back to you`,
})[status] ?? summary({ latest: { status } });

export const status = ({ latest }) => ({
  Open: () => `Lost. ${money(latest.reward)} is waiting`,
  Claimed: () => `Found. Pay ${money(latest.reward)} by ${day(latest.deadline)}`,
})[latest?.status]?.() ?? summary({ latest });
