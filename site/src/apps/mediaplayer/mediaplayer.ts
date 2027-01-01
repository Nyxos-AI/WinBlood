import "./mediaplayer.css";
import { BEAT, thump } from "../../bloom/heartbeat";
import { step } from "../../bloom/math";
import type { Scene } from "../../bloom/scene";
import { bloom } from "../../desktop/wallpaper";
import {
  button,
  captionButtons,
  setSlider,
  setSymbol,
  slider,
  toggle,
} from "../../lib/controls";
import { $, night, own, toggleFullscreen } from "../../lib/dom";
import { clamp, minutes } from "../../lib/format";
import type { App } from "../app";

const LENGTH = 26;
/** When the drop of blood falls, and where the other chapters begin. */
const DROP = 4.3;
const CHAPTERS = [5, 8, 18];

/** The film: how the bloom is at a moment. */
function direct(t: number) {
  const near = step(8, 13, t) * (1 - step(16, 20, t));
  return {
    open: step(0.2, 2, t),
    fuse: clamp((t - 5) / 2.2),
    ink: clamp((t - 5) / 2.6),
    zoom: 1.02 + 0.1 * step(0, 6, t) + 1.5 * near,
    sx: -0.1 * near,
    sy: 0.04 + 0.1 * near,
    yaw: t * 0.05 + near * 0.5,
    tilt: -0.22 * near,
    level: step(18, LENGTH - 0.6, t),
  };
}

export const mediaplayer: App = {
  html: `<div class="mp"><canvas></canvas>
<header class="tb"><span class="nm">Transfusion</span>${captionButtons}</header>
<div class="tr">
<div class="seek"><span></span>${slider("pos", "Seek", LENGTH)}<span>${minutes(LENGTH)}</span></div>
<div class="ctl">${button("mute", "Unmute", "vol")}<span class="w"></span>${button("mix", "Shuffle", "mix w")}${button("prev", "Previous", "prev")}${button("pause", "Pause", "big go")}${button("next", "Next", "next")}${button("loop", "Repeat", "loop w on")}<span class="w"></span>${button("full", "Full screen", "full")}</div>
</div></div>`,

  run(window, { every }) {
    const box = $(".mp", window);
    const view = $("canvas", window);
    const to = view.getContext("2d")!;
    const position = $<HTMLInputElement>(".pos", window);
    const label = $(".seek span", window);
    const go = $(".go", window);
    let scene: Scene | undefined;
    let t = 0;
    let on = true;
    let quiet = true;
    let repeat = true;
    let beat = -1;
    let dropped = false;
    /** When the controls disappear. */
    let idle = 0;

    function seek(to: number) {
      t = to;
      dropped = t > DROP;
      scene?.reset();
    }
    function play() {
      on = !on;
      if (on && t >= LENGTH) seek(0);
      setSymbol(go, on ? "pause" : "play", on ? "Pause" : "Play");
    }

    every((now, dt) => {
      if (on) t += dt;
      if (t >= LENGTH) {
        if (repeat) seek(0);
        else {
          t = LENGTH;
          play();
        }
      }
      idle ||= now + 2.5;
      box.classList.toggle("idle", on && now > idle);
      setSlider(position, t);
      label.textContent = minutes(t);

      const { clientWidth: W, clientHeight: H } = box;
      scene ??= bloom?.createScene();
      if (!bloom || !scene || !W) return;
      const scale = Math.min(devicePixelRatio || 1, 2, 1600 / W);
      const wide = Math.min(W, (H * 16) / 9);
      const w = Math.round(wide * scale);
      const h = Math.round((wide * scale * 9) / 16);
      if (view.width !== w) {
        view.width = w;
        view.height = h;
        view.style.width = `${wide}px`;
      }
      Object.assign(scene, direct(t), {
        dark: Number(night.matches),
        floor: h * 1.25,
      });
      if (on && t > DROP && !dropped) {
        dropped = true;
        scene.inject();
      }
      const beats = Math.floor(t / BEAT);
      if (on && !quiet && beats !== beat && t > 7) thump();
      beat = beats;
      scene.advance(t, on ? dt : 0, 16 / 9, h);
      bloom.draft([{ scene, to }], true);
    });

    position.oninput = () => seek(Number(position.value));
    go.onclick = view.onclick = play;
    $(".prev", window).onclick = () => seek(0);
    $(".next", window).onclick = () =>
      seek(CHAPTERS.find((start) => start > t) ?? 0);
    $(".vol", window).onclick = (e) => {
      quiet = !quiet;
      setSymbol(own(e), quiet ? "mute" : "vol", quiet ? "Unmute" : "Mute");
      if (!quiet) thump();
    };
    $(".mix", window).onclick = (e) => toggle(own(e));
    $(".loop", window).onclick = (e) => (repeat = toggle(own(e)));
    $(".full", window).onclick = () => toggleFullscreen(box);
    box.onpointermove = box.onpointerdown = () =>
      (idle = performance.now() / 1000 + 2.5);
    box.onpointerleave = () => (idle = 1);

    return {
      press({ key }) {
        if (key === " ") play();
        else if (key === "ArrowRight") seek(Math.min(LENGTH, t + 5));
        else if (key === "ArrowLeft") seek(Math.max(0, t - 5));
        else return false;
        return true;
      },
    };
  },
};
