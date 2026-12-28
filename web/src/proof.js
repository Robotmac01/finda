import { connect, explorer, lookCase, prepare } from "./chain.js";
import { action, el, money, plain, reason, show, when } from "./dom.js";
import { fromHex } from "./sticker.js";

const outside = (text, href) => el("a", { class: "m-link", href, target: "_blank", rel: "noopener" }, text);

/** Sends an attempt to the real contract and shows what it answered. */
function attempt(title, story, name, args, expected) {
  const answer = el("p", { class: "ui-answer m-text-8", role: "status" });
  return el("li", { class: "m-card" }, el("h3", { class: "m-text-5" }, title), el("p", { class: "m-text-8" }, story),
    action("Try it", "Asking the contract", async () => {
      answer.className = "ui-answer m-text-8";
      try {
        await prepare(name, args);
        answer.textContent = "The contract allowed it. That is not what we expected.";
        answer.classList.add("ui-answer--bad");
      } catch (error) {
        const code = Number(/Error\(Contract, #(\d+)\)/.exec(error.message)?.[1]);
        if (!code) throw error;
        answer.textContent = `Refused with error ${code}. ${reason(code)}`;
        answer.classList.add(code === expected ? "ui-answer--good" : "ui-answer--bad");
      }
    }, "m-btn-2"), answer);
}

async function page() {
  const { live, server } = await connect();
  const { proof } = live;
  const tag = fromHex(proof.tag);
  const [target, running] = await Promise.all([lookCase(tag, proof.case), server.getContractWasmByContractId(live.contract)
    .then(async (code) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", code))].map((b) => b.toString(16).padStart(2, "0")).join(""))]);
  const base = { tag, case: proof.case };
  const stories = Object.groupBy(live.steps, ({ story }) => story);
  show(
    el("section", { class: "ui-hero" }, el("h1", { class: "m-text-3" }, "Try to cheat it"),
      el("p", { class: "m-text-4" }, target.status === "Claimed"
        ? `A real reward of ${money(target.reward)} is locked on Stellar testnet and a finder has claimed it. Try to take it from them. Each button asks the live contract, and you need no account.`
        : "The reward used for this test has been settled since. The transactions below still show every ending.")),
    target.status === "Claimed" && el("ul", { class: "ui-cards" },
      attempt("Take it back", "The owner changes their mind after a finder has claimed it.", "cancel", base, 8),
      attempt("Pay a friend instead", "The owner pays someone who did not claim it.", "pay", { ...base, finder: proof.owner }, 10),
      attempt("Swap the finder", "The owner lets a second person claim the same reward.", "found", { ...base, finder: proof.owner, proof: new Uint8Array(64) }, 8),
      attempt("Send it to charity early", `Someone tries before the deadline, ${when(target.deadline)}.`, "donate", base, 12)),
    el("section", { class: "ui-block" }, el("h2", { class: "m-text-5" }, "Every way a reward can end"),
      el("p", { class: "m-text-8" }, "Run by our script between new testnet accounts. Open any step to see it on an independent explorer."),
      Object.entries(stories).map(([story, steps]) => el("div", { class: "ui-story" }, el("h3", { class: "m-text-6" }, story),
        el("ol", {}, steps.map(({ what, hash }) => el("li", { class: "m-text-8" }, outside(what, explorer("tx", hash)))))))),
    el("section", { class: "ui-block" }, el("h2", { class: "m-text-5" }, "The contract"),
      el("dl", { class: "ui-terms m-text-8" },
        el("dt", {}, "Address"), el("dd", {}, outside(live.contract, explorer("contract", live.contract))),
        el("dt", {}, "Code running now"), el("dd", {}, running),
        el("dt", {}, "Code we built"), el("dd", {}, live.wasmHash),
        el("dt", {}, "Do they match?"), el("dd", {}, running === live.wasmHash ? "Yes" : "No"))));
}
page().catch((error) => { console.error(error); show(el("section", { class: "ui-block" }, el("h1", { class: "m-text-5" }, "That did not load"), el("p", { class: "m-text-8" }, plain(error)), action("Try again", "Loading", page))); });
