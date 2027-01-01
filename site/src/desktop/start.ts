import "./start.css";
import { appIcon } from "../lib/controls";
import { $, desk } from "../lib/dom";
import { symbol } from "../lib/symbols";
import { appIds, repo } from "../repo";

const { installer, pairs, release, url } = repo;
const size = (release.size / 1048576).toLocaleString(undefined, {
  maximumFractionDigits: 1,
});
const link = (name: string, text: string, href: string) =>
  `<a href="${href}" target="_blank" rel="noopener">${name}<span>${text}</span></a>`;

$("#start").innerHTML = `<h2>Apps</h2>
<div class="pins">${appIds
  .map(
    (id) =>
      `<button data-app="${id}">${appIcon(id)}${repo.apps[id].name}</button>`,
  )
  .join("")}</div>
<h2>WinBlood ${release.version}</h2>
<div class="links">
<a data-get href="${installer}">Download<span>Version ${release.version}, ${size} MB</span></a>
${link("Benchmarks", `${pairs} measured pairs`, `${url}/blob/main/benchmarks/README.md`)}
${link("Apps and compatibility", "What to expect from each app", `${url}/blob/main/apps/README.md`)}
${link("Switch back", "Restore one app or all of them", `${url}#update-or-switch-back`)}
</div>
<footer><span>MIT license. Not affiliated with Microsoft.</span><button id="again">${symbol("power")}Restart</button></footer>`;

/** Opens or closes Start; without a wish, whatever it isn't. */
export const toggleStart = (on?: boolean) => desk.classList.toggle("menu", on);
export const startIsOpen = () => desk.classList.contains("menu");
