import { encode } from "uqr";

/** Draws a QR code as an SVG. */
export function qr(text, label) {
  const { data, size } = encode(text, { ecc: "M", border: 2 });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  const shape = document.createElementNS(svg.namespaceURI, "path");
  shape.setAttribute("d", data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join(""));
  svg.append(shape);
  return svg;
}
