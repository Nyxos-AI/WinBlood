import { desk, hit, visit } from "../lib/dom";
import { repo } from "../repo";
import { showAbout } from "./about";
import { menu, type MenuItem } from "./menu";
import { nextWallpaper } from "./wallpaper";

function refresh() {
  desk.classList.add("blink");
  setTimeout(() => desk.classList.remove("blink"), 90);
}

const ITEMS: MenuItem[] = [
  { text: "Refresh", action: refresh, symbol: "sync" },
  { text: "Next desktop background", action: nextWallpaper, symbol: "wand" },
  { text: "View source", action: () => visit(repo.url), symbol: "link" },
  { text: "About WinBlood", action: showAbout, symbol: "info" },
];
/** As it was before Windows 11. */
const OLD = [
  ...ITEMS.map(({ text, action }) => ({ text, action })),
  null,
  { text: "Show fewer options" },
];

desk.oncontextmenu = (e) => {
  if (hit(e, ".win, #start, #toast, #bar, a, .about")) return;
  e.preventDefault();
  const at = { x: e.clientX, y: e.clientY };
  const more = () => menu(at, OLD, "old");
  menu(at, [
    ...ITEMS,
    null,
    { text: "Show more options", action: more, symbol: "share" },
  ]);
};
