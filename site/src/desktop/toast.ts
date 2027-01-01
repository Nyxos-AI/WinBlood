// One notification at a time. It can be thrown out to the right.
import "./toast.css";
import type { AppId } from "../../build/repo.ts";
import { appIcon } from "../lib/controls";
import { $, hit } from "../lib/dom";
import { clamp } from "../lib/format";
import { symbol } from "../lib/symbols";

const box = $("#toast");
let timer: ReturnType<typeof setTimeout>;

function wait() {
  clearTimeout(timer);
  timer = setTimeout(dismissToast, 8000);
}

export function dismissToast() {
  clearTimeout(timer);
  box.classList.remove("on");
}

export function toast(id: AppId | "setup", title: string, text: string) {
  box.style.cssText = "";
  box.innerHTML = `${appIcon(id)}<div><b>${title}</b><p>${text}</p></div><button aria-label="Dismiss">${symbol("x")}</button>`;
  box.classList.add("on");
  wait();
}

box.onpointerenter = () => clearTimeout(timer);
box.onpointerleave = wait;
box.onpointerdown = (e) => {
  if (hit(e, "button")) return;
  const from = e.clientX;
  let x = 0;
  let speed = 0;
  let moved = e.timeStamp;
  box.setPointerCapture(e.pointerId);
  clearTimeout(timer);
  box.style.transition = "none";
  box.onpointermove = (e) => {
    const to = e.clientX - from;
    const pace = (to - x) / Math.max(1, e.timeStamp - moved);
    speed = 0.6 * speed + 0.4 * pace;
    moved = e.timeStamp;
    x = to;
    box.style.transform = `translateX(${x > 0 ? x : x * 0.12}px)`;
    box.style.opacity = String(1 - clamp(x / 420));
  };
  box.onpointerup = box.onpointercancel = (e) => {
    box.onpointermove = null;
    const thrown = speed > 0.5 && x > 12 && e.timeStamp - moved < 80;
    const away = x > 110 || thrown;
    box.style.transition = "";
    box.style.transform = away ? "translateX(110%)" : "";
    box.style.opacity = "";
    if (away) dismissToast();
    else wait();
  };
};
