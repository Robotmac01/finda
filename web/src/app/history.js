// What happened to every reward this account has locked, newest first. The contract keeps them all.
import { explorer, lookCase } from "../chain.js";
import { el, show } from "../dom.js";
import { icon } from "../icons.js";
import { readMail } from "../mail.js";
import { frame, tile } from "./frame.js";
import { here, load } from "./session.js";
import { past, tone } from "./words.js";

/** One thing's rewards, each with the payment behind it when the owner's phone sent one. */
async function rewards({ name, sticker, state }) {
  if (!state?.cases) return [];
  const older = Array.from({ length: state.cases - 1 }, (_, i) => lookCase(sticker.tag, state.cases - 1 - i));
  const [cases, { receipts }] = await Promise.all([Promise.all([state.latest, ...older]), readMail(sticker).catch(() => ({ receipts: {} }))]);
  return cases.map((reward) => ({ name, sticker, reward, receipt: reward.status === "Paid" && receipts[reward.number] }));
}

export async function historyPage() {
  const still = here();
  frame("home", "History");
  // A phone lists its things in the order they were made.
  const all = (await Promise.all((await load()).reverse().map(rewards))).flat();
  if (!still()) return;
  show(el("section", { class: "dash-things" }, all.length
    ? el("ul", { class: "dash-list" }, all.map(({ name, sticker, reward, receipt }) => el("li", {},
      el("a", { class: "dash-row", ...(receipt ? { href: explorer("tx", receipt), target: "_blank", rel: "noopener" } : { href: `#thing=${sticker.id}` }) },
        tile(name), el("span", { class: "dash-name" }, el("strong", {}, name), el("small", {}, past(reward)), receipt && el("small", { class: "dash-proof" }, "See the payment on Stellar")),
        el("i", { class: `dash-dot dash-dot--${tone({ latest: reward })}` }), icon("next")))))
    : el("div", { class: "dash-empty" }, el("p", {}, "No rewards yet. They show here once you lock one."), el("a", { class: "m-btn-2", href: "#" }, "My things"))));
}
