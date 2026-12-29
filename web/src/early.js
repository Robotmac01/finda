// Shows the last dashboard at once, while the app loads and asks Stellar for the newest one.
(() => {
  if (location.hash.length > 1) return;
  try {
    const last = JSON.parse(localStorage.getItem("finda:last"));
    if (!last) return;
    for (const id of ["top", "view", "tabs"]) document.getElementById(id).innerHTML = last[id];
    document.getElementById("tabs").hidden = false;
    document.documentElement.classList.add("is-loading");
  } catch { /* Nothing saved, so the loading screen stays. */ }
})();
