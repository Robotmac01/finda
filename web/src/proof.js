import { connect, explorer, lookCase, prepare } from "./chain.js";
import { action, el, money, plain, reason, show } from "./dom.js";
import { stellar } from "./icons.js";
import { fromHex } from "./sticker.js";

const outside = (text, href) => el("a", { class: "m-link", href, target: "_blank", rel: "noopener" }, text);

/** Sends an attempt to the real contract and shows what it answered. */
function attempt(title, name, args, expected) {
  const answer = el("p", { class: "ui-answer m-text-8", role: "status" });
  return el("li", { class: "m-card" }, el("h3", { class: "m-text-5" }, title),
    action("Try it", "Asking Stellar", async () => {
      answer.className = "ui-answer m-text-8";
      try {
        await prepare(name, args);
        answer.textContent = "Allowed. That should not happen.";
        answer.classList.add("ui-answer--bad");
      } catch (error) {
        const code = Number(/Error\(Contract, #(\d+)\)/.exec(error.message)?.[1]);
        if (!code) throw error;
        answer.textContent = `Refused. ${reason(code)}`;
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
  const photo = "https://images.unsplash.com/photo-1727893512947-8bdc773ceb02?w=1200&q=75&auto=format&fit=crop";
  show(
    el("section", { class: "ui-hero ui-hero--photo", style: `--photo:url(${photo})` }, el("h1", { class: "m-text-2" }, "Try to cheat it."),
      el("p", { class: "m-text-4" }, target.status === "Claimed" ? `A finder has claimed ${money(target.reward)} on Stellar testnet. Try to take it.` : "This reward is settled. See its transactions below.")),
    target.status === "Claimed" && el("section", { class: "ui-block" }, el("ul", { class: "ui-cards" },
      attempt("Take it back", "cancel", base, 8),
      attempt("Pay a friend", "pay", { ...base, finder: proof.owner }, 10),
      attempt("Swap the finder", "found", { ...base, finder: proof.owner, proof: new Uint8Array(64) }, 8),
      attempt("Send it to charity now", "donate", base, 12))),
    el("section", { class: "ui-block ui-block--warm" }, el("h2", { class: "m-text-3" }, stellar(), " Real transactions"),
      Object.entries(stories).map(([story, steps]) => el("div", { class: "ui-story" }, el("h3", { class: "m-text-5" }, story),
        el("ol", {}, steps.map(({ what, hash }) => el("li", {}, outside(what, explorer("tx", hash)))))))),
    el("section", { class: "ui-block" }, el("h2", { class: "m-text-3" }, "Contract"),
      el("dl", { class: "ui-terms m-text-8" },
        el("dt", {}, "Address"), el("dd", {}, outside(live.contract, explorer("contract", live.contract))),
        el("dt", {}, "Code on Stellar"), el("dd", {}, running),
        el("dt", {}, "Code we built"), el("dd", {}, live.wasmHash),
        el("dt", {}, "Match"), el("dd", {}, running === live.wasmHash ? "Yes" : "No"))));
}
page().catch((error) => { console.error(error); show(el("section", { class: "ui-hero", style: "min-height:100svh" }, el("h1", { class: "m-text-2" }, "That did not load."), el("p", { class: "m-text-4" }, plain(error)), action("Try again", "Loading", page))); });
