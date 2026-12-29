if (matchMedia('(prefers-reduced-motion: no-preference)').matches && CSS.supports('animation-timeline: view()')) document.documentElement.setAttribute('data-8b-live', '');

// If a script does not arrive, such as in the seconds after an update, load the page again once.
addEventListener("error", ({ target }) => {
  // A photo that does not arrive leaves its plain panel, not a broken picture.
  if (target?.tagName === "IMG") target.style.visibility = "hidden";
  if (target?.tagName !== "SCRIPT") return;
  try {
    if (sessionStorage.getItem("finda:again")) return;
    sessionStorage.setItem("finda:again", "1");
  } catch { return; }
  setTimeout(() => location.reload(), 3000);
}, true);
