import "./taskbar.css";
import { appIcon } from "../lib/controls";
import { $, $$ } from "../lib/dom";
import { shortTime } from "../lib/format";
import { appIds, repo } from "../repo";

const bar = $("#bar");
const button = (attributes: string, name: string, icon: string, i: number) =>
  `<button ${attributes} aria-label="${name}" style="--i:${i}">${icon}</button>`;
bar.innerHTML =
  button('id="logo"', "Start", appIcon("setup"), 0) +
  appIds
    .map((id, i) =>
      button(`data-app="${id}"`, repo.apps[id].name, appIcon(id), i + 1),
    )
    .join("") +
  '<div id="clock"></div>';

/** Marks the app that is open. */
export const markApp = (id: string | null) =>
  $$("[data-app]", bar).forEach((b) =>
    b.classList.toggle("on", b.dataset.app === id),
  );

/** In Windows the taskbar belongs to File Explorer, and comes back with it. */
export function restartTaskbar() {
  bar.classList.add("gone");
  setTimeout(() => bar.classList.remove("gone"), 1700);
}

// Short as in Windows, but with the whole year.
const short = new Intl.DateTimeFormat(undefined, { dateStyle: "short" });
function tick() {
  const now = new Date();
  const date = short
    .formatToParts(now)
    .map((p) => (p.type === "year" ? now.getFullYear() : p.value))
    .join("");
  $("#clock").innerText = `${shortTime(now)}\n${date}`;
  setTimeout(tick, 60500 - (now.getTime() % 60000));
}
tick();
