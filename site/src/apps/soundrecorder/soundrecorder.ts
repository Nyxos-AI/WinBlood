import "./soundrecorder.css";
import { BEAT, loudness, thump } from "../../bloom/heartbeat";
import { button, numberOf, setSymbol, titleBar } from "../../lib/controls";
import { $, hit, night, sharpen } from "../../lib/dom";
import { clamp, hundredths, minutes, two } from "../../lib/format";
import { symbol } from "../../lib/symbols";
import type { App } from "../app";

const full = (t: number) => `${two(t / 60)}:${hundredths(t)}`;
const short = (t: number) => minutes(t).padStart(5, "0");

export const soundrecorder: App = {
  html: `${titleBar("soundrecorder", "Sound Recorder")}
<div class="sr"><nav class="w"></nav><div class="rc"><canvas></canvas>
<div class="rb"><button class="ib from w" title="Microphone">${symbol("mic")}Heart of the bloom${symbol("down")}</button><button class="rd" aria-label="Start recording" title="Start recording"></button><span class="tm2"></span><span class="push">${button("prev", "Back to start", "zero")}${button("play", "Play", "go")}</span></div>
</div></div>`,

  run(window, { every }) {
    const list = $("nav", window);
    const view = $("canvas", window);
    const g = view.getContext("2d")!;
    const go = $<HTMLButtonElement>(".go", window);
    const record = $(".rd", window);
    const label = $(".tm2", window);
    const tapes = [{ name: "Heartbeat", length: 12 }];
    let index = 0;
    let t = 0;
    let mode: "" | "play" | "record" = "";
    let beat = -1;

    function set(to: typeof mode) {
      mode = to;
      beat = -1;
      const playing = mode === "play";
      const recording = mode === "record";
      setSymbol(go, playing ? "pause" : "play", playing ? "Pause" : "Play");
      go.disabled = recording;
      record.classList.toggle("on", recording);
      record.title = recording ? "Stop recording" : "Start recording";
    }
    function drawList() {
      list.innerHTML = tapes
        .map(
          ({ name, length }, i) =>
            `<button data-n="${i}" class="${i === index ? "on" : ""}">${name}<small>${short(length)}</small></button>`,
        )
        .join("");
    }

    list.onclick = (e) => {
      const tape = hit(e, "button");
      if (!tape || mode === "record") return;
      index = numberOf(tape);
      t = 0;
      set("");
      drawList();
    };
    record.onclick = () => {
      if (mode === "record") {
        tapes[index].length = Math.max(t, 0.1);
        set("");
      } else {
        const n = tapes.length;
        tapes.unshift({
          name: n > 1 ? `Recording (${n})` : "Recording",
          length: 0,
        });
        index = 0;
        set("record");
      }
      t = 0;
      drawList();
    };
    go.onclick = () => {
      if (t >= tapes[index].length) t = 0;
      set(mode === "play" ? "" : "play");
    };
    $(".zero", window).onclick = () => {
      if (mode !== "record") t = 0;
    };
    view.onpointerdown = (e) => {
      if (mode === "record") return;
      view.setPointerCapture(e.pointerId);
      view.onpointermove = (e) => {
        const box = view.getBoundingClientRect();
        t = clamp((e.clientX - box.left) / box.width) * tapes[index].length;
        beat = -1;
      };
      view.onpointermove(e);
      view.onpointerup = () => (view.onpointermove = null);
    };

    function advance(dt: number) {
      const tape = tapes[index];
      t += dt;
      const beats = Math.floor(t / BEAT);
      if (beats !== beat && mode === "play") thump();
      beat = beats;
      if (mode === "record") tape.length = t;
      else if (t >= tape.length) {
        t = tape.length;
        set("");
      }
    }

    function draw() {
      const { width, height, scale } = sharpen(view);
      if (!width) return;
      const { length } = tapes[index];
      const dim = night.matches ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.5)";
      const accent = getComputedStyle(window).getPropertyValue("--a");
      const span = mode === "record" ? Math.max(t, 8) : length;
      const at = (s: number) => (s / span) * width;
      const middle = (height + 26) / 2;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, width, height);
      g.font = '11px "Segoe UI Variable Text","Segoe UI",system-ui';
      g.fillStyle = g.strokeStyle = dim;

      const gap = span > 30 ? 10 : span > 14 ? 5 : 2;
      g.beginPath();
      for (let s = 0; s <= span; s += gap / 4) {
        const long = s % gap === 0;
        g.moveTo(at(s), 22);
        g.lineTo(at(s), long ? 12 : 17);
        if (long && s) g.fillText(short(s), at(s) + 4, 13);
      }
      g.globalAlpha = 0.6;
      g.stroke();
      g.globalAlpha = 1;

      for (let x = 1; x < width; x += 4) {
        const s = (x / width) * span;
        if (s > length) break;
        const noise = 0.03 + 0.03 * Math.abs(Math.sin(s * 91));
        const loud = loudness(s) * 0.8 + noise;
        const h = Math.max(1, (loud * (height - 40)) / 2);
        g.fillStyle = s <= t && t ? accent : dim;
        g.fillRect(x, middle - h, 2, h * 2);
      }
      g.fillStyle = accent;
      g.fillRect(Math.min(at(t), width - 2), 8, 2, height);
    }

    drawList();
    set("");
    every((_, dt) => {
      if (mode) advance(dt);
      label.textContent = `${full(t)} / ${short(tapes[index].length)}`;
      draw();
    });

    return {
      press({ key }) {
        if (key !== " ") return false;
        // Does nothing while it is disabled.
        go.click();
        return true;
      },
    };
  },
};
