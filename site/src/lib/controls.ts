// Parts that windows are made of.
import "./controls.css";
import type { AppId } from "../../build/repo.ts";
import { symbol, type SymbolName } from "./symbols";

const icons = import.meta.glob<string>("../../../apps/*/icon.svg", {
  eager: true,
  import: "default",
});
export const appIcon = (id: AppId | "setup") =>
  `<img src="${icons[`../../../apps/${id}/icon.svg`]}" alt="">`;

/** A button with a symbol, a tip and classes to find it by. */
export const button = (
  name: SymbolName,
  tip: string,
  classes = "",
  more = "",
) =>
  `<button class="ib ${classes}" aria-label="${tip}" title="${tip}">${symbol(name)}${more}</button>`;

export const captionButtons = `<span class="wc"><button data-min aria-label="Minimize">${symbol("min")}</button><button data-max aria-label="Maximize">${symbol("max")}</button><button data-x aria-label="Close">${symbol("close")}</button></span>`;

export const titleBar = (id: AppId, name: string) =>
  `<header class="tb">${appIcon(id)}<span class="nm">${name}</span>${captionButtons}</header>`;

export const tabBar = (picture: string) =>
  `<header class="tb tabs"><div class="tab">${picture}<span class="nm"></span>${symbol("x")}</div>${symbol("plus")}${captionButtons}</header>`;

export const slider = (name: string, label: string, max: number) =>
  `<input class="range ${name}" type="range" aria-label="${label}" min="0" max="${max}" step="any" value="0">`;

export function setSlider(slider: HTMLInputElement, value: number) {
  slider.value = String(value);
  slider.style.setProperty("--v", String(value / Number(slider.max)));
}

export function setSymbol(button: HTMLElement, name: SymbolName, tip: string) {
  if (button.dataset.symbol === name) return;
  button.dataset.symbol = name;
  button.innerHTML = symbol(name);
  button.title = tip;
  button.setAttribute("aria-label", tip);
}

/** Turns a button on or off, and says which. */
export const toggle = (button: HTMLElement) => button.classList.toggle("on");

/** The number in the `data-n` of a button or row. */
export const numberOf = (element: HTMLElement) => Number(element.dataset.n);
