// Puts YouTube's player in place of the picture once somebody presses it. Until then nothing is asked of YouTube.
document.querySelector("[data-film]")?.addEventListener("click", (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const cover = event.currentTarget;
  const frame = Object.assign(document.createElement("iframe"), {
    title: "Finda, the film", allow: "autoplay; encrypted-media; fullscreen; picture-in-picture", allowFullscreen: true,
    referrerPolicy: "strict-origin-when-cross-origin", src: `https://www.youtube-nocookie.com/embed/${cover.dataset.film}?autoplay=1&rel=0&playsinline=1`,
  });
  const film = Object.assign(document.createElement("div"), { className: "watch__film" });
  film.append(frame);
  cover.replaceWith(film);
  frame.focus();
});
