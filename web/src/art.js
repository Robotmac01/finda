// Pictures to share: a poster for a lost thing, and a card for the person who brought it back.
import { told } from "./dom.js";
import { LOOKS, character } from "./face.js";
import { modules } from "./qr.js";

const WIDTH = 1080, HEIGHT = 1350, INK = "#1b1411", PAPER = "#faf5f0";
const FONT = '"Host Grotesk", sans-serif';

/** The longest start of the text that fits, over at most `most` lines. */
export function wrap(measure, text, width, most = 2) {
  const lines = [""];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (measure(longer) <= width || !lines.at(-1)) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  const kept = lines.slice(0, most);
  return kept.map((line, i) => {
    const cut = i === most - 1 && lines.length > most;
    let shown = line;
    while (shown.length > 1 && measure(cut || shown !== line ? `${shown}…` : shown) > width) shown = shown.slice(0, -1);
    return cut || shown !== line ? `${shown.trimEnd()}…` : shown;
  });
}

async function sheet(paint) {
  await Promise.all([400, 500, 600, 800].map((weight) => document.fonts.load(`${weight} 40px "Host Grotesk"`)));
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height: HEIGHT });
  const pen = canvas.getContext("2d");
  const tools = {
    pen,
    text(content, x, y, size, { weight = 600, align = "left", width = WIDTH - 2 * x, most = 1, color = INK, gap = 1.08, spacing = -0.03 } = {}) {
      pen.font = `${weight} ${size}px ${FONT}`;
      pen.letterSpacing = `${spacing * size}px`;
      pen.textAlign = align;
      pen.fillStyle = color;
      const lines = wrap((part) => pen.measureText(part).width, content, width, most);
      lines.forEach((line, i) => pen.fillText(line, x, y + i * size * gap));
      return y + (lines.length - 1) * size * gap;
    },
    box(x, y, width, height, radius, color) { pen.fillStyle = color; pen.beginPath(); pen.roundRect(x, y, width, height, radius); pen.fill(); },
    pill(content, x, y, size, color, ink = INK) {
      pen.font = `600 ${size}px ${FONT}`;
      pen.letterSpacing = "0px";
      const width = pen.measureText(content).width + size * 1.4;
      tools.box(x, y, width, size * 1.9, size, color);
      tools.text(content, x + size * 0.7, y + size * 1.3, size, { width, color: ink, spacing: 0 });
    },
    code(content, x, y, side) {
      const { path, size } = modules(content);
      tools.box(x, y, side, side, 28, "#fff");
      pen.save();
      pen.translate(x + 14, y + 14);
      pen.scale((side - 28) / size, (side - 28) / size);
      pen.fillStyle = "#000";
      pen.fill(new Path2D(path));
      pen.restore();
    },
    async body(look, happy, x, y, width) {
      const image = new Image();
      image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(character(look, happy)))}`;
      await image.decode();
      pen.drawImage(image, x, y, width, width * 230 / 300);
    },
  };
  await paint(tools);
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}

export const poster = ({ look, name, reward, seen, link }) => sheet(async ({ text, box, pill, code, body }) => {
  box(0, 0, WIDTH, HEIGHT, 0, LOOKS[look].color);
  text("LOST", WIDTH / 2, 268, 290, { weight: 800, align: "center", width: WIDTH });
  await body(look, false, 270, 300, 540);
  box(60, 660, 960, 630, 72, PAPER);
  const end = text(name, 120, 780, 92, { most: 2, width: 840 });
  if (seen) text(`Last seen: ${seen}`, 120, end + 66, 42, { weight: 500, width: 840, spacing: -0.01 });
  pill(`${reward} reward`, 120, 978, 56, INK, PAPER);
  text("Test money, locked on Stellar testnet. Scan to check.", 120, 1140, 35, { weight: 500, width: 470, most: 2, spacing: -0.01, gap: 1.25 });
  text("Found it? Scan its sticker.", 120, 1246, 38, { width: 480, spacing: -0.01 });
  code(link, 610, 880, 370);
});

export const heroCard = ({ look, name, reward, link, site }) => sheet(async ({ text, box, pill, code, body }) => {
  box(0, 0, WIDTH, HEIGHT, 0, LOOKS[look].color);
  await body(look, true, 210, 90, 660);
  box(60, 570, 960, 720, 72, PAPER);
  text("I brought it home.", 120, 700, 98, { width: 850 });
  text(name, 120, 790, 54, { weight: 500, width: 840, spacing: -0.02 });
  pill(`${reward} paid`, 120, 880, 52, INK, PAPER);
  text("Test money, on Stellar testnet. Scan to see it.", 120, 1040, 35, { weight: 500, width: 470, most: 2, spacing: -0.01, gap: 1.25 });
  text("Finda", 120, 1180, 60, { width: 500 });
  text(site, 120, 1236, 33, { weight: 500, width: 480, spacing: -0.01 });
  code(link, 610, 880, 370);
});

/** Opens the phone's share sheet, or saves the picture where there is none. */
export async function share(blob, name, words) {
  const file = new File([blob], `${name.replace(/[^\p{L}\p{N} _-]/gu, "")}.png`, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: words }); return ""; } catch (error) {
      if (error.name === "AbortError") return "";
      if (error.name !== "NotAllowedError") throw told("Sharing did not work. Save the picture instead.");
    }
  }
  save(file);
  return "Saved to this device.";
}

export function save(file) {
  const address = URL.createObjectURL(file);
  Object.assign(document.createElement("a"), { href: address, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}
