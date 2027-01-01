import "./taskmgr.css";
import type { AppId } from "../../../build/repo.ts";
import { restartTaskbar } from "../../desktop/taskbar";
import { appIcon, button, captionButtons } from "../../lib/controls";
import { $, $$, hit, night, sharpen, still } from "../../lib/dom";
import { symbol } from "../../lib/symbols";
import { appIds, repo } from "../../repo";
import type { App, Side } from "../app";

/** How many MiB fill the picture, and how many make a row fully red. */
const FULL = 400;
const HOT = { memory: 75, cpu: 12 };
/** Points on the surface of the liquid. */
const POINTS = 70;
const COLORS = [
  ["#8fdcff", "#1287e0", "#06386f"],
  ["#ff7d78", "#d8083a", "#5c0420"],
];

/** Whatever was measured is running, the largest first. */
const processes = (side: Side) =>
  appIds
    .flatMap((id) => {
      const { name, memory } = repo.apps[id];
      if (!memory || id === "taskmgr") return [];
      return { id, name, memory: memory[side], order: memory[0], cpu: 0 };
    })
    .sort((a, b) => b.order - a.order);

/** Memory in use, as a liquid. */
function createLiquid(canvas: HTMLCanvasElement, colors: string[]) {
  const g = canvas.getContext("2d")!;
  const surface = new Float32Array(POINTS);
  const speed = new Float32Array(POINTS);
  let level = 0;
  let last: number | null = null;

  canvas.onpointermove = (e) => {
    const box = canvas.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * (POINTS - 1);
    const force = Math.min(9, Math.abs(e.clientX - (last ?? e.clientX))) * 0.2;
    for (let j = -2; j <= 2; j++) {
      const i = Math.round(at) + j;
      if (i >= 0 && i < POINTS) speed[i] += force;
    }
    last = e.clientX;
  };

  function move(goal: number, now: number, dt: number) {
    const old = level;
    level += (goal - level) * (1 - Math.exp(-dt * 5));
    if (still || Math.abs(goal - level) < 0.05) level = goal;
    for (let i = 0; i < POINTS; i++)
      speed[i] += (level - old) * 0.1 * Math.sin(i * 0.28 + now * 4);
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < POINTS; i++) {
        const y = surface[i];
        const left = surface[Math.max(0, i - 1)];
        const right = surface[Math.min(POINTS - 1, i + 1)];
        speed[i] += (left + right - 2 * y) * 0.2 - y * 0.008;
        speed[i] *= 0.985;
      }
      for (let i = 0; i < POINTS; i++) surface[i] += speed[i] * 0.5;
    }
  }

  function drawGrid(w: number, h: number) {
    g.strokeStyle = night.matches ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.07)";
    g.beginPath();
    for (let i = 1; i < 10; i++) {
      const x = Math.round((w * i) / 10) + 0.5;
      const y = Math.round((h * i) / 10) + 0.5;
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.moveTo(x, 0);
      g.lineTo(x, h);
    }
    g.stroke();
  }

  function drawWave(
    [w, h]: [number, number],
    now: number,
    [lift, alpha, phase]: number[],
  ) {
    const top = h - (level / FULL) * h;
    const color = g.createLinearGradient(0, top - 6, 0, h);
    [0, 0.1, 1].forEach((stop, i) => color.addColorStop(stop, colors[i]));
    g.fillStyle = color;
    g.globalAlpha = alpha;
    g.beginPath();
    g.moveTo(0, h);
    surface.forEach((y, i) => {
      const swell = Math.sin(i * 0.12 + now * 1.2 + phase) * 1.8;
      g.lineTo((i / (POINTS - 1)) * w, top - lift - y + swell);
    });
    g.lineTo(w, h);
    g.fill();
    g.globalAlpha = 1;
  }

  /** Goes towards `goal` and returns what it has reached. */
  return (goal: number, now: number, dt: number) => {
    const { width, height, scale } = sharpen(canvas);
    if (!width) return level;
    move(goal, now, dt);
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, width, height);
    drawGrid(width, height);
    drawWave([width, height], now, [6, 0.35, 2]);
    drawWave([width, height], now, [0, 0.94, 0]);
    return level;
  };
}

export const taskmgr: App = {
  html: `<header class="tb tall">${appIcon("taskmgr")}<span class="nm w">Task Manager</span><label class="box">${symbol("find")}<input placeholder="Type a name to search" aria-label="Search processes"></label>${captionButtons}</header>
<div class="ck"><nav class="rail">${button("view", "Processes")}${button("perf", "Performance", "on")}${button("gear", "Settings", "push")}</nav>
<div class="pages tmp">
<section hidden><header><h3>Processes</h3><button class="ib kill" disabled>${symbol("end")}End task</button></header><div class="procs"></div></section>
<section class="perf"><header><h3>Memory</h3></header><canvas></canvas><footer><p>In use<b></b></p><p>Running apps<b></b></p></footer></section>
</div></div>`,

  run(window, { side, every }) {
    const tabs = $$(".rail button", window).slice(0, 2);
    const pages = $$("section", window);
    const table = $(".procs", window);
    const kill = $<HTMLButtonElement>(".kill", window);
    const filter = $("input", window);
    const [used, count] = $$(".perf footer b", window);
    const pour = createLiquid($("canvas", window), COLORS[side]);
    let running = processes(side);
    let picked: AppId | undefined;
    let next = 0;

    function turnTo(page: number) {
      tabs.forEach((tab, i) => tab.classList.toggle("on", i === page));
      pages.forEach((section, i) => (section.hidden = i !== page));
    }
    tabs.forEach((tab, i) => (tab.onclick = () => turnTo(i)));
    filter.oninput = () => {
      turnTo(0);
      draw();
    };

    function draw() {
      const query = filter.value.toLowerCase();
      const cell = (value: number, most: number, unit: string) =>
        `<span style="--h:${Math.round((value / most) * 100)}%">${value.toFixed(1)}${unit}</span>`;
      table.innerHTML =
        '<div class="hd"><span>Name</span><span>CPU</span><span>Memory</span></div>' +
        running
          .filter(({ name }) => name.toLowerCase().includes(query))
          .map(
            ({ id, name, cpu, memory }) =>
              `<div data-id="${id}" class="${id === picked ? "on" : ""}"><span>${appIcon(id)}${name}</span>${cell(cpu, HOT.cpu, "%")}${cell(memory, HOT.memory, " MiB")}</div>`,
          )
          .join("");
      kill.disabled = !running.some(({ id }) => id === picked);
    }
    table.onclick = (e) => {
      picked = hit(e, "[data-id]")?.dataset.id as AppId | undefined;
      draw();
    };
    kill.onclick = () => {
      running = running.filter(({ id }) => id !== picked);
      if (picked === "explorer" && side === 0) restartTaskbar();
      picked = undefined;
      draw();
    };
    draw();

    every((now, dt) => {
      if (now > next) {
        next = now + 1;
        for (const process of running)
          process.cpu = Math.random() < 0.3 ? Math.random() * 1.6 : 0;
        if (!pages[0].hidden) draw();
      }
      const goal = running.reduce((sum, { memory }) => sum + memory, 0);
      used.textContent = `${pour(goal, now, dt).toFixed(1)} MiB`;
      count.textContent = String(running.length);
    });
  },
};
