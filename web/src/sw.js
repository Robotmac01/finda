// Shows an alert when one of the owner's things is claimed. The alert itself arrives empty.
addEventListener("push", (event) => event.waitUntil(registration.showNotification("Your thing was found!", {
  body: "Someone has it. Open Finda to meet and pay.", icon: "/a/{{icon192}}", tag: "finda-found", renotify: true })));

addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const open = (await clients.matchAll({ type: "window" })).find(({ url }) => new URL(url).pathname === "/app");
    return open ? open.focus() : clients.openWindow("/app");
  })());
});
