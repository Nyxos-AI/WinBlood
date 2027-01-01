// What clicks and keys do that don't belong to a single part of the desktop.
import { desk } from "../lib/dom";
import { closeAbout } from "./about";
import { explainInstaller } from "./installer";
import { closeMenu, menuIsOpen } from "./menu";
import { startIsOpen, toggleStart } from "./start";
import { dismissToast } from "./toast";
import { intro } from "./wallpaper";
import {
  close,
  maximize,
  open,
  opened,
  press,
  stopOrClose,
  use,
} from "./windows";
import type { AppId } from "../../build/repo.ts";

// A click that began in a window never closes it, even if what was clicked is
// gone by now.
let inside = false;
desk.addEventListener(
  "pointerdown",
  (e) => {
    const target = e.target as Element;
    const window = target.closest<HTMLElement>(".win");
    if (window) use(window);
    inside = target.closest(".win, .fly, .shade, .about") !== null;
  },
  true,
);

desk.addEventListener("click", (e) => {
  const path = e.composedPath().filter((x) => x instanceof HTMLElement);
  const hit = (selector: string) => path.find((x) => x.matches(selector));
  const app = hit("[data-app]");
  const window = hit(".win");

  if (hit("[data-ok]")) return void closeAbout();
  if (hit("[data-get]")) {
    toggleStart(false);
    return explainInstaller();
  }
  if (hit("#logo")) return void toggleStart();
  if (app) return open(app.dataset.app as AppId);
  if (hit("#again")) {
    toggleStart(false);
    close();
    return intro();
  }
  if (hit("#toast button")) return dismissToast();
  if (window && hit("[data-x], [data-min]")) return close();
  if (window && hit("[data-max]")) return maximize(window);
  if (inside || window || hit("#start, #toast")) return;
  if (startIsOpen()) return void toggleStart(false);
  if (opened && !hit("#bar, a")) close();
});

addEventListener("keydown", (e) => {
  if (e.key !== "Escape") {
    if (press(e)) e.preventDefault();
  } else if (menuIsOpen()) closeMenu();
  else if (closeAbout()) return;
  else if (startIsOpen()) toggleStart(false);
  else stopOrClose();
});
