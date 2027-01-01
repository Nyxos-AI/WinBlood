// One click, two windows: each opens after the time that was measured.
import "./windows.css";
import type { AppId } from "../../build/repo.ts";
import type { App, Keys, Side } from "../apps/app";
import { appIcon } from "../lib/controls";
import { $, $$, desk, hit } from "../lib/dom";
import { decimal } from "../lib/format";
import { repo } from "../repo";
import { every } from "./frames";
import { closeMenu } from "./menu";
import { toggleStart } from "./start";
import { markApp } from "./taskbar";

const race = $("#race");
const SIDES = ["Windows 11", "WinBlood"];

let apps: Record<AppId, App>;
/** Apps open one another through this module, so it can't import them. */
export const install = (all: typeof apps) => void (apps = all);

/** The app that is open. */
export let opened: AppId | null = null;
/** The window that was used last gets the keys. */
let front: HTMLElement | null = null;
const keys = new Map<HTMLElement, Keys>();
let onClose: (() => void)[] = [];
let counting = 0;

export function close() {
  cancelAnimationFrame(counting);
  closeMenu();
  onClose.forEach((end) => end());
  onClose = [];
  keys.clear();
  opened = front = null;
  race.innerHTML = "";
  desk.classList.remove("racing");
  markApp(null);
}

function tile(id: AppId, name: string, app: App, side: number) {
  const size = app.size ?? "";
  return `<article class="tile ${"ab"[side]}">
<header><div><b>${SIDES[side]}</b><span>${name}</span></div><strong><span>0</span><small>ms</small></strong></header>
<div class="slot"><div class="ghost ${size}">${appIcon(id)}</div><div class="win ${size} ${id}" inert>${app.html}</div></div>
</article>`;
}

/** Opens an app, perhaps with something in it. Once more closes it. */
export function open(id: AppId, arg?: unknown) {
  const again = opened === id && arg === undefined;
  close();
  if (again) return;
  toggleStart(false);
  opened = id;
  markApp(id);
  desk.classList.add("racing");

  const app = apps[id];
  const { name, ms, memory } = repo.apps[id];
  race.innerHTML = ms.map((_, side) => tile(id, name, app, side)).join("");
  const tiles = $$(".tile", race).map((element, side) => ({
    element,
    side: side as Side,
    window: $(".win", element),
    count: $("strong span", element),
    done: false,
  }));
  type Tile = (typeof tiles)[0];

  const show = ({ element, side, window }: Tile) => {
    element.classList.add("open");
    window.inert = false;
    const handlers = app.run(window, {
      side,
      arg,
      close,
      every: (frame) => onClose.push(every(frame)),
      end: (action) => onClose.push(action),
    });
    if (handlers) keys.set(window, handlers);
  };
  front = tiles[1].window;
  if (app.live) tiles.forEach(show);

  const began = performance.now();
  counting = requestAnimationFrame(function count(now) {
    const passed = Math.max(0, now - began);
    for (const tile of tiles) {
      if (tile.done) continue;
      const time = Math.min(passed, ms[tile.side]);
      tile.count.textContent = Math.round(time).toLocaleString();
      if (passed < ms[tile.side]) continue;
      tile.done = true;
      if (!app.live) show(tile);
      tile.element.classList.add("done");
      if (memory)
        $("div span", tile.element).textContent =
          `${decimal(memory[tile.side])} MiB memory`;
    }
    if (tiles.some((tile) => !tile.done))
      counting = requestAnimationFrame(count);
  });
}

/** Shows one window alone, or both again. */
export function maximize(window: HTMLElement) {
  const tile = window.closest(".tile")!;
  race.classList.toggle("full", tile.classList.toggle("max"));
}

export const use = (window: HTMLElement) => void (front = window);

/** What is going on in the front window ends first, then the window closes. */
export function stopOrClose() {
  if (!(front && keys.get(front)?.stop?.())) close();
}

/** Says whether the front window had a use for the key. */
export function press(e: KeyboardEvent) {
  if (!front || e.altKey || e.metaKey || hit(e, "input, textarea"))
    return false;
  // A focused button takes these itself, except in Calculator.
  const button = hit(e, ".win button");
  const pressed = button && front.contains(button) && /^( |Enter)$/.test(e.key);
  if (pressed && opened !== "calculator") return false;
  return keys.get(front)?.press?.(e) ?? false;
}
