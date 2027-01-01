// A flyout menu, at a button or at a point.
import "./menu.css";
import { desk, hit } from "../lib/dom";
import { clamp } from "../lib/format";
import { numberOf } from "../lib/controls";
import { symbol, type SymbolName } from "../lib/symbols";

export interface MenuItem {
  text: string;
  action?: () => void;
  symbol?: SymbolName | false;
  hint?: string;
}
type Place = HTMLElement | { x: number; y: number };

let shown: { at: Place; remove: () => void } | null = null;
export const closeMenu = () => shown?.remove();
export const menuIsOpen = () => shown !== null;

/** Null is a divider. The button that opened a menu closes it, too. */
export function menu(at: Place, items: (MenuItem | null)[], classes = "") {
  const again = shown?.at === at;
  closeMenu();
  if (again) return;

  const symbols = items.some((item) => item?.symbol);
  const box = document.createElement("div");
  box.className = `fly ${classes}`;
  box.setAttribute("role", "menu");
  box.innerHTML = items
    .map((item, n) => {
      if (!item) return "<hr>";
      const mark = item.symbol ? symbol(item.symbol) : "";
      return `<button role="menuitem" data-n="${n}">${symbols ? `<span class="mk">${mark}</span>` : ""}${item.text}<kbd>${item.hint ?? ""}</kbd></button>`;
    })
    .join("");
  desk.append(box);

  const around = desk.getBoundingClientRect();
  const { left, top, bottom } =
    at instanceof HTMLElement
      ? at.getBoundingClientRect()
      : { left: at.x, top: at.y, bottom: at.y };
  const fits = bottom + 4 + box.offsetHeight < around.bottom - 6;
  const y = fits ? bottom + 4 : top - box.offsetHeight - 4;
  const place = (v: number, room: number) => `${clamp(v, 6, room - 6)}px`;
  box.style.left = place(left - around.left, around.width - box.offsetWidth);
  box.style.top = place(y - around.top, around.height - box.offsetHeight);

  const leave = (e: PointerEvent) => {
    const target = e.target as Node;
    const button = at instanceof HTMLElement && at.contains(target);
    if (!box.contains(target) && !button) closeMenu();
  };
  addEventListener("pointerdown", leave, true);
  shown = {
    at,
    remove() {
      box.remove();
      removeEventListener("pointerdown", leave, true);
      shown = null;
    },
  };
  box.onclick = (e) => {
    const button = hit(e, "button");
    if (!button) return;
    closeMenu();
    items[numberOf(button)]?.action?.();
  };
}
