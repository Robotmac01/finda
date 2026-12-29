// Notices what the other person did, so an open screen changes without a refresh.
const EVERY = 6000;

/** What matters about a sticker: which case it is on, and how that case stands. */
export const mark = (state) => `${state?.cases ?? 0}:${state?.latest?.status ?? "none"}`;

/** Reads the marks again while `node` is on the screen, and redraws once they differ. */
export function watch(node, known, read, redraw) {
  let busy = false;
  const check = async () => {
    if (!node.isConnected) return stop();
    // Nobody should lose a message they are in the middle of writing.
    if (busy || document.hidden || document.activeElement?.value && document.activeElement.matches("textarea")) return;
    busy = true;
    try {
      const now = await read();
      if (now !== known && node.isConnected) { stop(); await redraw(); }
    } catch (error) { console.warn(error); } finally { busy = false; }
  };
  const timer = setInterval(check, EVERY);
  document.addEventListener("visibilitychange", check);
  function stop() { clearInterval(timer); document.removeEventListener("visibilitychange", check); }
}
