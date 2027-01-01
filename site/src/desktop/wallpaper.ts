// The wallpaper: a blue drop opens, takes in blood and turns red.
import "./wallpaper.css";
import { createBloom, type Bloom } from "../bloom/bloom";
import { develop } from "../files/album";
import { $, createCanvas, desk, night, still } from "../lib/dom";
import { startFrames } from "./frames";
import { close, opened } from "./windows";

/** How bloody the flower is, how far the blood has spread, and the pool. */
export interface Look {
  fuse: number;
  ink: number;
  level: number;
}
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Null without WebGL, and until the first bloom is ready. */
export let bloom: Bloom | null = null;

const wall = $<HTMLCanvasElement>("#wall");
const BLUE: Look = { fuse: 0, ink: 0, level: 0 };
const RED: Look = { fuse: 1, ink: 1, level: 1 };
/** What is eased into, at `pace`. */
const goal = { open: 0, ...BLUE };
let pace = 1;
let shown = false;
let painted = "";
/** The most pixels that are drawn. */
let limit = 2.3e6;
const pointer = { x: 0, y: 0 };

let timers: ReturnType<typeof setTimeout>[] = [];
const later = (seconds: number, action: () => void) =>
  timers.push(setTimeout(action, seconds * 1000));
function stopTimers() {
  timers.forEach(clearTimeout);
  timers = [];
}
const setRed = (on: boolean) => desk.classList.toggle("red", on);

export function setWallpaper(look: Look) {
  stopTimers();
  Object.assign(goal, look);
  setRed(look.fuse > 0.7);
}
export const nextWallpaper = () => setWallpaper(goal.fuse ? BLUE : RED);

export function intro() {
  stopTimers();
  desk.classList.remove("wave");
  if (!bloom || still || bloom.slow) {
    Object.assign(goal, { open: 1, ...RED });
    if (bloom) Object.assign(bloom.main, goal);
    setRed(true);
    return;
  }
  const { main } = bloom;
  main.reset();
  setRed(false);
  if (!shown) return;
  wall.classList.add("on");
  // Whatever is open closes into the drop again, before it all begins anew.
  const again = main.open > 0.05;
  const rest = again ? 0.75 : 0.1;
  pace = again ? 3 : 1;
  Object.assign(goal, { open: 0, ...BLUE });
  later(rest, () => {
    pace = 1;
    goal.open = 1;
  });
  later(rest + 1.55, () =>
    main.inject(() => {
      goal.fuse = goal.ink = 1;
      later(0.3, () => setRed(true));
      later(1, () => (goal.level = 1));
      later(1.9, () => desk.classList.add("wave"));
    }),
  );
}

/** Beside the headline, below it on a phone, or behind open windows. */
function frameBloom(w: number, h: number, fuse: number) {
  const aspect = w / h;
  if (w <= 620)
    return { zoom: 0.6 * Math.min(1.3, aspect / 0.46), sx: 0.06, sy: -0.36 };
  if (opened)
    return { zoom: 1.75 * Math.max(1, aspect / 1.7), sx: 0, sy: -0.62 };
  return {
    zoom: Math.min(1.16, 0.655 * aspect) * (1 - 0.09 * fuse),
    sx: 0.525,
    sy: 0.13 + 0.03 * fuse,
  };
}

const walk = (v: number, to: number, by: number) =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by);
const ease = (v: number, to: number, by: number) =>
  Math.abs(to - v) < 1e-4 ? to : v + (to - v) * (1 - Math.exp(-by));

function draw(bloom: Bloom, t: number, dt: number) {
  const { main, slow } = bloom;
  const calm = still || slow;
  const { clientWidth: w, clientHeight: h } = desk;
  const { zoom, sx, sy } = frameBloom(w, h, main.fuse);
  // Calm pictures and the first one are there at once.
  const by = calm ? Infinity : dt;
  const settle = shown ? by : Infinity;
  main.open = walk(main.open, goal.open, (by / 1.6) * pace);
  main.fuse = walk(main.fuse, goal.fuse, (by / 1.9) * pace);
  main.ink = walk(main.ink, goal.ink, (by / 2.1) * pace);
  main.level = ease(main.level, goal.level, by * 2 * pace);
  main.px = ease(main.px, calm ? 0 : pointer.x, by * 3);
  main.py = ease(main.py, calm ? 0 : pointer.y, by * 3);
  main.dark = ease(main.dark, Number(night.matches), settle * 6);
  main.zoom = ease(main.zoom, zoom, settle * 4);
  main.sx = ease(main.sx, sx, settle * 4);
  main.sy = ease(main.sy, sy, settle * 4);
  main.floor = 61;

  const { open, fuse, level, dark } = main;
  const picture = [open, fuse, level, dark, zoom, w, h].join();
  if (calm && picture === painted && !bloom.stale) return;
  if (!bloom.draw(calm ? 2 : t, calm ? 0 : dt, limit)) return;
  // A still picture waits for its light.
  if (calm && bloom.stale) return;
  painted = picture;
  if (shown) return;
  shown = true;
  if (calm) wall.classList.add("on");
  else intro();
}

const grabs: [Rect, (picture: HTMLCanvasElement) => void][] = [];
/** A picture of a part of the desktop. */
export const grab = (part: Rect) =>
  new Promise<HTMLCanvasElement>((done) => grabs.push([part, done]));

function deliver(bloom: Bloom, t: number) {
  bloom.draw(t, 0, limit);
  const scale = wall.width / wall.clientWidth;
  for (const [{ x, y, width, height }, done] of grabs.splice(0)) {
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    const picture = createCanvas(w, h);
    const to = picture.getContext("2d")!;
    const part = [x, y, width, height].map((v) => v * scale);
    to.drawImage(wall, part[0], part[1], part[2], part[3], 0, 0, w, h);
    done(picture);
  }
}

async function mount() {
  bloom = await createBloom(wall);
  if (bloom?.strong) limit = 4.6e6;
  if (bloom?.slow) limit = 5e5;
  shown = false;
  painted = "";
  if (bloom) Object.assign(bloom.main, goal);
  intro();
}

export async function startWallpaper() {
  desk.addEventListener("pointermove", (e) => {
    const box = desk.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const from = pointer.x;
    pointer.x = x * 2 - 1;
    pointer.y = ((e.clientY - box.top) / box.height) * 2 - 1;
    if (bloom && bloom.main.level > 0.5 && e.clientY > box.bottom - 90)
      bloom.main.stir(x, Math.min(3, Math.abs(pointer.x - from) * 60));
  });
  wall.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    close();
    bloom = null;
  });
  wall.addEventListener("webglcontextrestored", mount);

  await mount();
  startFrames(
    (t, dt) => {
      if (!bloom) return false;
      if (opened === "photos" && shown) develop(bloom);
      draw(bloom, t, dt);
      if (grabs.length) deliver(bloom, t);
      return shown;
    },
    () => {
      // Resolution gives way first, then translucency.
      if (limit > 9e5) limit *= 0.7;
      else desk.classList.add("lean");
    },
  );
}
