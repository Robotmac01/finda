// The printed sticker: a little character who peeks over the QR code and asks for help.
import { modules } from "./qr.js";

export const LOOKS = [
  { name: "Worried", color: "#ff8a66", dark: "#e2623b", line: "Help! I'm lost.", pupils: [0, -5], brows: "M88 32l34-12 M212 32l-34-12" },
  { name: "Sneaky", color: "#ffcc47", dark: "#e3a50f", line: "Psst. Over here.", pupils: [12, 2], lids: true },
  { name: "Hopeful", color: "#34cf7d", dark: "#17a65b", line: "Take me home?", pupils: [0, -3], big: true },
  { name: "Homesick", color: "#8cc4ff", dark: "#4f97e0", line: "I miss my human.", pupils: [-2, 7], tear: true, brows: "M90 26l30-7 M210 26l-30-7" },
];
const INK = "#1b1411";
const WIDTH = 300, HEIGHT = 380;

function shape(name, props, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  node.append(...children.filter(Boolean));
  return node;
}

export function face(text, look) {
  const { name, color, dark, line, pupils: [dx, dy], brows, lids, big, tear } = LOOKS[look];
  const eye = (x) => shape("g", { class: "face-eye" },
    shape("circle", { cx: x, cy: 68, r: 31, fill: "#fff", stroke: dark, "stroke-width": 2.5 }),
    shape("circle", { cx: x + dx, cy: 66 + dy, r: big ? 19 : 14, fill: INK }),
    shape("circle", { cx: x + dx + 5, cy: 60 + dy, r: big ? 6 : 4.5, fill: "#fff" }),
    big && shape("circle", { cx: x + dx - 6, cy: 72 + dy, r: 3, fill: "#fff" }),
    lids && shape("path", { d: `M${x - 32} 60a32 32 0 0 1 64 0z`, fill: dark }));
  const hand = (x) => [0, 17, 34].map((step) => shape("rect", { x: x + step, y: 86, width: 15, height: 25, rx: 7.5, fill: color, stroke: dark, "stroke-width": 2.5 }));
  const { path, size } = modules(text);
  const words = (y, weight, points, content) => {
    const node = shape("text", { x: WIDTH / 2, y, "text-anchor": "middle", fill: INK, style: `font:${weight} ${points}px "Host Grotesk",sans-serif;letter-spacing:-.02em` });
    node.textContent = content;
    return node;
  };
  return shape("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, width: WIDTH, height: HEIGHT, xmlns: "http://www.w3.org/2000/svg", role: "img", "aria-label": `${name} sticker: ${line} Scan the QR code to return it.` },
    shape("rect", { width: WIDTH, height: HEIGHT, rx: 46, fill: "#fff" }),
    shape("rect", { x: 10, y: 10, width: WIDTH - 20, height: HEIGHT - 20, rx: 37, fill: color }),
    eye(113), eye(187),
    brows && shape("path", { d: brows, stroke: INK, "stroke-width": 6, "stroke-linecap": "round", fill: "none" }),
    shape("rect", { x: 46, y: 96, width: 208, height: 208, rx: 24, fill: "#fff" }),
    shape("svg", { x: 56, y: 106, width: 188, height: 188, viewBox: `0 0 ${size} ${size}`, "shape-rendering": "crispEdges" }, shape("path", { d: path, fill: "#000" })),
    ...hand(58), ...hand(193),
    tear && shape("path", { d: "M236 46c7 10 10 14 10 18a10 10 0 0 1-20 0c0-4 3-8 10-18z", fill: "#fff", stroke: dark, "stroke-width": 2.5 }),
    words(336, 700, 27, line), words(357, 500, 14.5, "Scan me to send me home."));
}

/** The same sticker as a picture, for a print shop. Text is drawn apart because pictures cannot load our font. */
export async function picture(svg) {
  const scale = 4;
  const copy = svg.cloneNode(true);
  const texts = [...svg.querySelectorAll("text")];
  copy.querySelectorAll("text").forEach((node) => node.remove());
  const image = new Image();
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH * scale, height: HEIGHT * scale });
  const pen = canvas.getContext("2d");
  pen.scale(scale, scale);
  pen.drawImage(image, 0, 0, WIDTH, HEIGHT);
  pen.textAlign = "center";
  pen.fillStyle = INK;
  for (const node of texts) {
    const { font, letterSpacing } = getComputedStyle(node);
    pen.font = font;
    pen.letterSpacing = letterSpacing;
    pen.fillText(node.textContent, WIDTH / 2, Number(node.getAttribute("y")));
  }
  return new Promise((done) => canvas.toBlob(done, "image/png"));
}
