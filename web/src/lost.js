// The page behind a lost poster. Anyone can see that the reward is real. Only the sticker can claim it.
import { mark, watch } from "./app/watch.js";
import { connect, explorer, look } from "./chain.js";
import { action, el, money, plain, show } from "./dom.js";
import { moodOf } from "./face.js";
import { stellar } from "./icons.js";
import { readPublic } from "./public.js";
import { fromHex } from "./sticker.js";
import { lines, talker } from "./talk.js";

const poster = readPublic(location.hash);
const hero = (...children) => el("section", { class: "ui-hero" }, children);
const title = (text) => el("h1", { class: "m-text-2" }, text);
const say = (text) => el("p", { class: "m-text-4" }, text);

const TELLS = {
  Open: ({ reward }) => [title(`${money(reward)} to bring it back.`), say("The test money is already locked on Stellar testnet. If you have it, scan the sticker on it to claim.")],
  Claimed: () => [title("Someone has found it."), say("The finder and the owner are meeting.")],
  Paid: ({ reward }) => [title("It is home."), say(`The finder was paid ${money(reward)}.`)],
};

async function page() {
  if (!poster) return show(hero(title("This is not a poster."), el("a", { class: "m-btn", href: "/" }, "About Finda")));
  const tag = fromHex(poster.id);
  const [state, { live }] = await Promise.all([look(tag), connect()]);
  const { latest } = state ?? {};
  const mood = moodOf(poster.id, poster.mood);
  const screen = hero(
    talker(mood, lines(mood, { reward: latest?.status === "Open" && money(latest.reward), home: latest?.status === "Paid" }), latest?.status === "Paid"),
    el("p", { class: "m-text-6" }, poster.name),
    ...(TELLS[latest?.status]?.(latest) ?? [title("Not lost right now."), say("Its owner has no reward waiting.")]),
    el("a", { class: "m-btn", href: explorer("contract", live.contract), target: "_blank", rel: "noopener" }, stellar(), "See the contract"));
  show(screen);
  watch(screen, mark(state), async () => mark(await look(tag)), page);
}
const start = () => page().catch((error) => { console.error(error); show(hero(title("That did not load."), say(plain(error)), action("Try again", "Loading", start))); });
start();
addEventListener("hashchange", () => location.reload());
