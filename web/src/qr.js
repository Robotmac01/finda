import { encode } from "uqr";

/** A QR code as one SVG path, with its width in squares. */
export function modules(text) {
  const { data, size } = encode(text, { ecc: "M", border: 2 });
  return { size, path: data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("") };
}

/** Draws a QR code as an SVG. */
export function qr(text, label) {
  const { path, size } = modules(text);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  const shape = document.createElementNS(svg.namespaceURI, "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
}
