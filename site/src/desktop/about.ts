import "./about.css";
import { appIcon } from "../lib/controls";
import { $$, desk } from "../lib/dom";
import { symbol } from "../lib/symbols";
import { repo } from "../repo";

/** Says whether there was one to close. */
export function closeAbout() {
  const open = $$(".about");
  open.forEach((box) => box.remove());
  return open.length > 0;
}

export function showAbout() {
  closeAbout();
  desk.insertAdjacentHTML(
    "beforeend",
    `<div class="about" role="dialog" aria-label="About WinBlood">
<header>About WinBlood<button data-ok aria-label="Close">${symbol("close")}</button></header>
<h2>${appIcon("setup")}WinBlood</h2>
<hr>
<p>Familiar apps, rebuilt in Blood<br>Version ${repo.release.version}</p>
<p>This product is licensed under the MIT license to:<br>everyone</p>
<button class="btn p" data-ok>OK</button>
</div>`,
  );
}
