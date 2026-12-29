// The page behind a lost poster. Anyone can see that the reward is real. Only the sticker can claim it.
import { mark, watch } from "./app/watch.js";
import { connect, explorer, look } from "./chain.js";
import { action, el, money, plain, show } from "./dom.js";
import { t, useLanguage } from "./language.js";
import { languageMenu } from "./picker.js";
import { moodOf } from "./face.js";
import { stellar } from "./icons.js";
import { readPublic } from "./public.js";
import { fromHex } from "./sticker.js";
import { lines, talker } from "./talk.js";

const poster = readPublic(location.hash);
const hero = (...children) => el("section", { class: "ui-hero" }, languageMenu(() => page()), children);
const title = (text) => el("h1", { class: "m-text-2" }, text);
const say = (text) => el("p", { class: "m-text-4" }, text);

const TELLS = {
  Open: ({ reward }) => [title(t("{money} to bring it back.", { money: money(reward) })), say(t("The test money is already locked on Stellar testnet. If you have it, scan the sticker on it to claim."))],
  Claimed: () => [title(t("Someone has found it.")), say(t("The finder and the owner are meeting."))],
  Paid: ({ reward }) => [title(t("It is home.")), say(t("The finder was paid {money}.", { money: money(reward) }))],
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
    ...(TELLS[latest?.status]?.(latest) ?? [title(t("Not lost right now.")), say(t("Its owner has no reward waiting."))]),
    el("a", { class: "m-btn", href: explorer("contract", live.contract), target: "_blank", rel: "noopener" }, stellar(), t("See the contract")));
  show(screen);
  watch(screen, mark(state), async () => mark(await look(tag)), page);
}
const start = () => useLanguage().then(page).catch((error) => { console.error(error); show(hero(title(t("That did not load.")), say(t(plain(error))), action(t("Try again"), t("Loading"), start))); });
start();
addEventListener("hashchange", () => location.reload());
