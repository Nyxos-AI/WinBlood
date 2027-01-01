import "./snippingtool.css";
import { menu } from "../../desktop/menu";
import { grab } from "../../desktop/wallpaper";
import { addPhoto } from "../../files/album";
import { button, titleBar } from "../../lib/controls";
import { $, desk, own, save } from "../../lib/dom";
import { clamp, digits } from "../../lib/format";
import { symbol } from "../../lib/symbols";
import type { App } from "../app";

const DELAYS = [
  { text: "No delay", seconds: 0 },
  { text: "3 seconds", seconds: 3 },
  { text: "5 seconds", seconds: 5 },
  { text: "10 seconds", seconds: 10 },
];

export const snippingtool: App = {
  size: "snip",
  html: `${titleBar("snippingtool", "Snipping Tool")}
<div class="sn"><button class="btn p new">${symbol("plus")}New</button><span class="seg">${button("cam", "Snip", "on")}${button("video", "Record")}</span><button class="ib shape" title="Snipping mode">${symbol("max")}${symbol("down")}</button><button class="ib delay" title="Delay snip">${symbol("clock")}<span class="w">${DELAYS[0].text}</span>${symbol("down")}</button><span class="push out" hidden>${button("copy", "Copy", "copy")}${button("dl", "Save as", "save")}</span></div>
<div class="sv"><p>Press <kbd>Win</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> to start a snip.</p></div>`,

  run(window, { end }) {
    let full = false;
    let delay = DELAYS[0];
    let timer: ReturnType<typeof setTimeout>;
    let shade: HTMLElement | null = null;
    let snip: HTMLCanvasElement;
    let name: string;

    function stop() {
      clearTimeout(timer);
      shade?.remove();
      shade = null;
      desk.classList.remove("snipping");
    }

    async function take(x: number, y: number, width: number, height: number) {
      stop();
      snip = await grab({ x, y, width, height });
      const now = new Date();
      // Sweden writes dates the way file names need them.
      name = `Screenshot ${now.toLocaleDateString("sv")} ${digits(now)}.jpg`;
      addPhoto(name, snip, now);
      $(".sv", window).replaceChildren(snip);
      window.classList.add("has");
      $(".out", window).hidden = false;
    }

    function start() {
      const around = desk.getBoundingClientRect();
      desk.classList.add("snipping");
      const cover = (shade = document.createElement("div"));
      cover.className = "shade";
      cover.innerHTML = "<div hidden></div>";
      desk.append(cover);
      if (full) {
        timer = setTimeout(take, 250, 0, 0, around.width, around.height);
        return;
      }

      const box = $("div", cover);
      const at = (e: PointerEvent) => [
        clamp(e.clientX - around.left, 0, around.width),
        clamp(e.clientY - around.top, 0, around.height),
      ];
      cover.onpointerdown = (e) => {
        cover.setPointerCapture(e.pointerId);
        const [fromX, fromY] = at(e);
        let part: [number, number, number, number] = [fromX, fromY, 0, 0];
        box.hidden = false;
        cover.onpointermove = (e) => {
          const [x, y] = at(e);
          part = [
            Math.min(fromX, x),
            Math.min(fromY, y),
            Math.abs(x - fromX),
            Math.abs(y - fromY),
          ];
          const [left, top, width, height] = part;
          box.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
        };
        cover.onpointermove(e);
        cover.onpointerup = () => {
          const [, , width, height] = part;
          if (width > 8 && height > 8) take(...part);
          else stop();
        };
      };
    }

    $(".new", window).onclick = () => {
      timer = setTimeout(start, delay.seconds * 1000);
    };
    $(".shape", window).onclick = (e) =>
      menu(own(e), [
        {
          text: "Rectangle",
          action: () => (full = false),
          symbol: !full && "check",
        },
        {
          text: "Full screen",
          action: () => (full = true),
          symbol: full && "check",
        },
      ]);
    $(".delay", window).onclick = (e) =>
      menu(
        own(e),
        DELAYS.map((choice) => ({
          text: choice.text,
          action: () => {
            delay = choice;
            $(".delay span", window).textContent = choice.text;
          },
          symbol: choice === delay && "check",
        })),
      );
    $(".copy", window).onclick = () =>
      snip.toBlob((blob) =>
        navigator.clipboard
          ?.write([new ClipboardItem({ "image/png": blob! })])
          .catch(() => {}),
      );
    $(".save", window).onclick = () =>
      snip.toBlob((blob) => save(blob!, name), "image/jpeg", 0.93);

    end(stop);
    return {
      stop() {
        const snipping = shade !== null;
        if (snipping) stop();
        return snipping;
      },
    };
  },
};
