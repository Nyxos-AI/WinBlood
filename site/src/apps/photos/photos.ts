import "./photos.css";
import { menu } from "../../desktop/menu";
import { setWallpaper } from "../../desktop/wallpaper";
import { edition, photos as album, removePhoto } from "../../files/album";
import {
  button,
  captionButtons,
  setSlider,
  slider,
  toggle,
} from "../../lib/controls";
import {
  $,
  $$,
  createCanvas,
  own,
  save,
  toggleFullscreen,
} from "../../lib/dom";
import { clamp } from "../../lib/format";
import { symbol } from "../../lib/symbols";
import type { App } from "../app";

const LOOKS = [
  { name: "Original", filter: "" },
  { name: "Punch", filter: "saturate(1.45) contrast(1.12)" },
  { name: "Golden", filter: "sepia(.45) saturate(1.5)" },
  { name: "Mono", filter: "grayscale(1) contrast(1.15)" },
];
const CLOSEST = 4;
const THUMB = { width: 168, height: 120 };

export const photos: App = {
  html: `<header class="tb phb"><button class="btn sm look">${symbol("pen")}<span class="w">Edit</span></button>${button("turn", "Rotate", "turn")}${button("bin", "Delete", "bin")}${button("dots", "See more", "more")}<span class="nm"></span>${captionButtons}</header>
<div class="stage"><canvas></canvas><aside hidden></aside></div>
<div class="strip"></div>
<footer class="pb">${button("img", "Filmstrip", "film on")}${button("show", "Slideshow", "show")}<span class="w size"></span>
<span class="push">${button("info", "File info", "info")}${button("fit", "Zoom to actual size", "fit w")}<button class="pct" title="Zoom"></button>${button("out", "Zoom out", "out")}${slider("zoom", "Zoom", 1)}${button("in", "Zoom in", "in")}<i class="w"></i>${button("full", "Full screen", "full w")}</span></footer>`,

  run(window, { arg, every }) {
    const stage = $(".stage", window);
    const view = $("canvas", window);
    const strip = $(".strip", window);
    const zoomBar = $<HTMLInputElement>(".zoom", window);
    const info = $("aside", window);
    let index = (arg as number | undefined) ?? 0;
    /** Null fits the photo to the window. */
    let scale: number | null = null;
    let x = 0;
    let y = 0;
    let turns = 0;
    let look = 0;
    let seen = -1;
    let size = "";
    /** When the next slide comes. */
    let next = 0;

    const photo = () => album[index];
    const sides = () => {
      const { width, height } = photo();
      return turns % 2 ? [height, width] : [width, height];
    };
    function fit() {
      const [w, h] = sides();
      return Math.min(stage.clientWidth / w, stage.clientHeight / h, 1);
    }

    function place(smooth = false) {
      const smallest = fit();
      const s = scale ?? smallest;
      const [w, h] = sides();
      const roomX = Math.max(0, (w * s - stage.clientWidth) / 2);
      const roomY = Math.max(0, (h * s - stage.clientHeight) / 2);
      x = clamp(x, -roomX, roomX);
      y = clamp(y, -roomY, roomY);
      view.style.transition = smooth
        ? "transform .18s cubic-bezier(.1,.9,.2,1)"
        : "none";
      view.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) rotate(${turns * 90}deg) scale(${s})`;
      stage.classList.toggle("pan", roomX + roomY > 0);
      $(".pct", window).textContent = `${Math.round(s * 100)}%`;
      setSlider(zoomBar, Math.log(s / smallest) / Math.log(CLOSEST / smallest));
      $(".fit", window).title =
        scale === null ? "Zoom to actual size" : "Zoom to fit";
    }
    /** Keeps the point (px, py) where it is, measured from the middle. */
    function zoom(to: number, smooth = true, px = 0, py = 0) {
      const smallest = fit();
      const old = scale ?? smallest;
      const s = clamp(to, smallest, CLOSEST);
      x = px - ((px - x) * s) / old;
      y = py - ((py - y) * s) / old;
      scale = s <= smallest * 1.001 ? null : s;
      place(smooth);
    }
    const zoomBy = (factor: number) => zoom((scale ?? fit()) * factor);
    function zoomAt(e: MouseEvent, to: number, smooth: boolean) {
      const box = stage.getBoundingClientRect();
      const px = e.clientX - box.left - box.width / 2;
      const py = e.clientY - box.top - box.height / 2;
      zoom(to, smooth, px, py);
    }

    function draw() {
      const { name, width, height, made, picture } = photo();
      view.width = width;
      view.height = height;
      view.getContext("2d")!.drawImage(picture!, 0, 0);
      view.style.filter = LOOKS[look].filter;
      $(".nm", window).textContent = name;
      $(".size", window).textContent = `JPG  |  ${width} x ${height}`;
      $$("button", strip).forEach((b, i) =>
        b.classList.toggle("on", i === index),
      );
      const date = made.toLocaleString([], {
        dateStyle: "full",
        timeStyle: "short",
      });
      info.innerHTML = `<b>Info</b><p>${name}</p><p>${date}</p><p>${width} x ${height}</p><p>Taken by your graphics card</p>`;
      place();
    }
    function go(to: number) {
      index = (to + album.length) % album.length;
      scale = null;
      turns = look = x = y = 0;
      draw();
    }
    function drawStrip() {
      const thumbs = album.map(({ name, width, height, picture }, i) => {
        const thumb = createCanvas(THUMB.width, THUMB.height);
        const s = Math.max(THUMB.width / width, THUMB.height / height);
        const w = width * s;
        const h = height * s;
        const left = (THUMB.width - w) / 2;
        const top = (THUMB.height - h) / 2;
        thumb.getContext("2d")!.drawImage(picture!, left, top, w, h);
        const button = document.createElement("button");
        button.append(thumb);
        button.title = name;
        button.onclick = () => go(i);
        return button;
      });
      strip.replaceChildren(...thumbs);
    }

    every((now) => {
      if (album.some((p) => !p.picture)) return;
      if (seen !== edition) {
        seen = edition;
        index = Math.min(index, album.length - 1);
        drawStrip();
        draw();
      }
      const current = `${stage.clientWidth}x${stage.clientHeight}`;
      if (current !== size) {
        size = current;
        place();
      }
      if (next && now > next) {
        next = now + 3;
        go(index + 1);
      }
    });

    zoomBar.oninput = () => {
      const smallest = fit();
      zoom(smallest * (CLOSEST / smallest) ** Number(zoomBar.value), false);
    };
    $(".in", window).onclick = () => zoomBy(1.25);
    $(".out", window).onclick = () => zoomBy(1 / 1.25);
    $(".fit", window).onclick = () => zoom(scale === null ? 1 : 0);
    $(".pct", window).onclick = (e) =>
      menu(own(e), [
        { text: "Fit to window", action: () => zoom(0) },
        null,
        ...[50, 100, 200, 400].map((percent) => ({
          text: `${percent}%`,
          action: () => zoom(percent / 100),
        })),
      ]);
    stage.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * 0.0015);
        zoomAt(e, (scale ?? fit()) * factor, false);
      },
      { passive: false },
    );
    stage.ondblclick = (e) =>
      zoomAt(e, scale === null ? Math.max(1, fit() * 2) : 0, true);
    stage.onpointerdown = (e) => {
      stage.setPointerCapture(e.pointerId);
      let { clientX, clientY } = e;
      stage.onpointermove = (e) => {
        x += e.clientX - clientX;
        y += e.clientY - clientY;
        ({ clientX, clientY } = e);
        place();
      };
      stage.onpointerup = stage.onpointercancel = () =>
        (stage.onpointermove = null);
    };

    $(".turn", window).onclick = () => {
      turns++;
      scale = null;
      place(true);
    };
    $(".bin", window).onclick = () => {
      if (album.length > 1) removePhoto(index);
    };
    $(".film", window).onclick = (e) => (strip.hidden = !toggle(own(e)));
    $(".info", window).onclick = (e) => (info.hidden = !toggle(own(e)));
    $(".show", window).onclick = (e) =>
      (next = toggle(own(e)) ? performance.now() / 1000 + 3 : 0);
    $(".full", window).onclick = () => toggleFullscreen(stage);
    $(".look", window).onclick = (e) =>
      menu(
        own(e),
        LOOKS.map(({ name }, i) => ({
          text: name,
          action: () => {
            look = i;
            draw();
          },
          symbol: i === look && "check",
        })),
      );
    $(".more", window).onclick = (e) => {
      const { name, look } = photo();
      const keep = () =>
        view.toBlob((blob) => save(blob!, name), "image/jpeg", 0.93);
      menu(own(e), [
        { text: "Save as", action: keep, symbol: "dl" },
        ...(look
          ? [
              {
                text: "Set as background",
                action: () => setWallpaper(look),
                symbol: "desk" as const,
              },
            ]
          : []),
      ]);
    };

    return {
      press({ key }) {
        if (key !== "ArrowLeft" && key !== "ArrowRight") return false;
        go(index + (key === "ArrowLeft" ? -1 : 1));
        return true;
      },
    };
  },
};
