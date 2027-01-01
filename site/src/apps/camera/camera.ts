import "./camera.css";
import type { Scene } from "../../bloom/scene";
import { bloom } from "../../desktop/wallpaper";
import { open } from "../../desktop/windows";
import { addPhoto, photos } from "../../files/album";
import { button, setSymbol, titleBar, toggle } from "../../lib/controls";
import { $, createCanvas, night, own, sharpen, still } from "../../lib/dom";
import { digits, minutes, two } from "../../lib/format";
import { symbol } from "../../lib/symbols";
import type { App } from "../app";

const THUMB = 96;

export const camera: App = {
  html: `${titleBar("camera", "Camera")}
<div class="cm">
<div class="cl">${button("gear", "Settings")}${button("timer", "Photo timer", "timer")}${button("flash", "Flash", "flash on")}</div>
<div class="vf"><canvas></canvas><i class="fl"></i><b class="cd"></b></div>
<div class="cr">${button("video", "Take video", "film")}<button class="sh" aria-label="Take photo" title="Take photo">${symbol("cam")}</button>${button("scan", "Scan document")}<button class="th" aria-label="Open the last photo" title="Open the last photo"></button></div>
</div>`,

  run(window, { side, every }) {
    const view = $("canvas", window);
    const to = view.getContext("2d")!;
    const shutter = $(".sh", window);
    const timer = $(".timer", window);
    const flash = $(".flash", window);
    const mark = $(".cd", window);
    const last = $(".th", window);
    let scene: Scene | undefined;
    let t = 0;
    let film = false;
    /** When the photo is taken, and when the video began. */
    let due = 0;
    let since = 0;

    function shoot() {
      if (flash.classList.contains("on") && !still)
        $(".fl", window).animate(
          [
            { opacity: 1 },
            { opacity: 1, offset: 0.12, easing: "ease-out" },
            { opacity: 0 },
          ],
          450,
        );
      const { width, height } = view;
      const photo = createCanvas(width, height);
      photo.getContext("2d")!.drawImage(view, 0, 0);
      const now = new Date();
      const day = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
      addPhoto(`WIN_${day}_${digits(now, "_")}_Pro.jpg`, photo, now);

      const thumb = createCanvas(THUMB, THUMB);
      const left = (width - height) / 2;
      thumb
        .getContext("2d")!
        .drawImage(photo, left, 0, height, height, 0, 0, THUMB, THUMB);
      last.replaceChildren(thumb);
    }

    every((now, dt) => {
      t += dt;
      scene ??= bloom?.createScene();
      if (!bloom || !scene || !sharpen(view).width) return;
      const { width, height } = view;
      // Held by hand.
      Object.assign(scene, {
        fuse: side,
        ink: side,
        dark: Number(night.matches),
        sx: 0.03 * Math.sin(t * 0.9) + 0.012 * Math.sin(t * 2.3),
        sy: 0.02 + 0.025 * Math.sin(t * 1.3 + 1),
        zoom: Math.min(1.3, (width / height) * 1.02),
      });
      scene.advance(t, dt, width / height, height);
      bloom.draft([{ scene, to }], true);

      if (due && now >= due) {
        due = 0;
        shoot();
      }
      if (due) mark.textContent = String(Math.ceil(due - now));
      else mark.textContent = since ? minutes(now - since) : "";
    });

    shutter.onclick = () => {
      const now = performance.now() / 1000;
      if (film) since = toggle(shutter) ? now : 0;
      else if (timer.classList.contains("on")) due = now + 3;
      else shoot();
    };
    timer.onclick = flash.onclick = (e) => toggle(own(e));
    $(".film", window).onclick = (e) => {
      film = !film;
      since = 0;
      shutter.classList.remove("on");
      shutter.classList.toggle("red", film);
      shutter.innerHTML = symbol(film ? "video" : "cam");
      setSymbol(
        own(e),
        film ? "cam" : "video",
        film ? "Take photo" : "Take video",
      );
    };
    last.onclick = () => {
      if (last.firstChild) open("photos", photos.length - 1);
    };
  },
};
