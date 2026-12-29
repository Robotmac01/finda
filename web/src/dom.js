// Builds page elements. Text is always set as text, so a message can never become code.
export function el(name, props = {}, ...children) {
  const node = document.createElement(name);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export const show = (...children) => {
  const main = document.querySelector("#view");
  main.replaceChildren(...children.flat().filter(Boolean));
  document.querySelector(":root").classList.remove("is-loading");
};

/** A button that says what it is doing, cannot be pressed twice, and explains a failure. */
export function action(label, busy, work, style = "m-btn") {
  const note = el("p", { class: "ui-note", role: "status" });
  const button = el("button", { class: style, type: "button", onclick: async () => {
    button.disabled = true;
    button.textContent = busy;
    note.textContent = "";
    note.classList.remove("ui-note--bad");
    try {
      await work((text) => { note.textContent = text; });
    } catch (error) {
      console.error(error);
      note.textContent = plain(error);
      note.classList.add("ui-note--bad");
    }
    button.disabled = false;
    button.textContent = label;
  } }, label);
  return el("div", { class: "ui-action" }, button, note);
}

const REASONS = {
  1: "This sticker already belongs to someone.", 2: "This sticker is not registered yet.", 3: "There is no reward with that number.",
  4: "The reward must be more than zero.", 5: "Choose a time between one minute and 30 days.", 6: "That charity is not on the list.",
  7: "There is already a reward waiting for a finder.", 8: "Someone has already claimed this reward, so it cannot be changed.",
  9: "Nobody has claimed this reward, or it is already settled.", 10: "That is not the person who claimed it.",
  11: "An owner cannot claim their own reward.", 12: "There is still time to settle this. Charity comes after the deadline.",
};
export const reason = (code) => REASONS[code];

export function plain(error) {
  const text = String(error?.message ?? error);
  const code = /Error\(Contract, #(\d+)\)/.exec(text)?.[1];
  if (REASONS[code]) return REASONS[code];
  if (code === "10" || /balance is not sufficient|BalanceError/i.test(text)) return "There is not enough money in this account.";
  if (/NotAllowed|timed out or was not allowed|cancel|abort/i.test(text)) return "The fingerprint check was closed. Try again when you are ready.";
  if (/not supported|PublicKeyCredential|webauthn is not/i.test(text)) return "This browser cannot use a fingerprint or screen lock. Open the link in Chrome or Safari.";
  if (/queue full|retry later/i.test(text)) return "Stellar testnet is very busy. Wait a moment, then try again.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return "No connection. Check your internet and try again.";
  return text.length < 160 ? text : "Stellar did not accept that. Try again in a moment.";
}

export const money = (amount) => {
  const cents = Number(BigInt(amount) / 100_000n);
  return `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;
};
export const when = (seconds) => new Date(Number(seconds) * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
export const short = (address) => `${address.slice(0, 4)} ${address.slice(-4)}`;
