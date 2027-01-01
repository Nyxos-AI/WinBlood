// One view of the bloom: how far it is open and bloody, from where it is seen,
// and everything that drips.
import { clamp } from "../lib/format";
import { ACROSS, PETALS } from "./flower";
import { BEAT } from "./heartbeat";
import { mix, step, type Vec3 } from "./math";

/** How far the flower leans towards the viewer. */
export const TILT = 0.68;
/** The most beads that slide, and the most drops in the air. */
export const RUNNERS = 9;
export const DROPS = 48;
/** The surface of the pool has one more point than this. */
export const COLUMNS = 200;

const { sin, cos, exp, abs, min, max, random, floor, round } = Math;

/** A bead on its way to the tip of a petal. */
interface Runner {
  petal: number;
  column: number;
  /** From 0, the root, to 1. */
  v: number;
  pace: number;
  radius: number;
  age: number;
}
/** What falls: a drop, or a small splash that leaves no mark. */
interface Falling {
  x: number;
  y: number;
  z: number;
  radius: number;
  speed: number;
  drift?: number;
  age: number;
  small?: boolean;
  /** Where it disappears, if not in the pool. */
  end?: number;
}

export class Scene {
  // Set by whoever shows it.
  open = 1;
  fuse = 1;
  ink = 1;
  dark = 0;
  zoom = 1;
  /** Where the pointer is, from -1 to 1. */
  px = 0;
  py = 0;
  /** Where the flower is, from -1 to 1. */
  sx = 0;
  sy = 0;
  yaw = 0;
  tilt = 0;
  /** How full the pool is, and how high it is then. */
  level = 0;
  floor = 0;

  // Worked out by `advance`.
  time = 0;
  phase = 0;
  beat = 0;
  zoomed = 1;
  turn: number[] = [];
  runners: Runner[] = [];
  /** Position, radius, length of the neck (negative: a ball) and wobble. */
  drops: number[][] = [];
  surface = new Float32Array(COLUMNS + 1);

  private speed = new Float32Array(COLUMNS + 1);
  private hanging: { petal: number; age: number; radius: number }[] = [];
  private falling: Falling[] = [];
  private shot: { y: number; speed: number; hit?: () => void } | null = null;
  private kick = 0;
  private beats = -1;
  private tips: Vec3[];

  constructor(tips: Vec3[]) {
    this.tips = tips;
  }

  reset() {
    this.runners = [];
    this.hanging = [];
    this.falling = [];
    this.shot = null;
    this.kick = 0;
    this.surface.fill(0);
    this.speed.fill(0);
  }

  /** One large drop falls into the heart; `hit` is called when it arrives. */
  inject(hit?: () => void) {
    this.shot = { y: 2.9, speed: 1.5, hit };
  }

  /** Waves in the pool at `x`, from 0 to 1. */
  stir(x: number, force: number) {
    const i = round(x * COLUMNS);
    for (let k = -3; k <= 3; k++) this.push(i + k, force * (1 - abs(k) / 4));
  }

  private push(i: number, force: number) {
    if (i >= 0 && i <= COLUMNS) this.speed[i] += force;
  }

  advance(t: number, dt: number, aspect: number, height: number) {
    const opened = step(0, 1, this.open);
    const wet = step(0.72, 1, this.fuse);
    const beat = t / BEAT;
    this.kick *= exp(-dt * 4.5);
    this.time = t;
    this.phase = beat % 1;
    this.beat = wet;
    this.zoomed =
      this.zoom *
      (1 + (1 - opened) * 0.12) *
      (1 + this.kick * sin(t * 17) * 0.03);

    const yaw =
      this.yaw + 0.26 * sin(t * 0.13) + (1 - opened) * -1.6 + this.px * 0.14;
    const tilt = 0.1 + opened * (TILT - 0.1) + this.tilt + this.py * 0.08;
    const cy = cos(yaw);
    const sy = sin(yaw);
    const cp = cos(tilt);
    const sp = sin(tilt);
    this.turn = [cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy];
    const turn = ([x, y, z]: Vec3): Vec3 => {
      const Z = -sy * x + cy * z;
      return [cy * x + sy * z, cp * y - sp * Z, sp * y + cp * Z];
    };
    // Petals sway together with the air around them, as the shader has it too.
    const tip = (petal: number) => {
      const [x, y, z] = this.tips[petal];
      return turn([x, y + sin(t * 0.8 + x * 1.7 + z * 1.3) * 0.02, z]);
    };
    const screen = ([x, y, z]: Vec3) => {
      const scale = (this.zoomed * 2.4) / (5.6 - z);
      return [
        ((x * scale) / aspect + this.sx + 1) / 2,
        ((y * scale + this.sy + 1) / 2) * height,
      ];
    };

    this.drops = [];
    const put = (...drop: number[]) => {
      if (this.drops.length < DROPS) this.drops.push(drop);
    };

    if (wet > 0.9 && floor(beat) !== this.beats) {
      this.beats = floor(beat);
      for (let n = 0; n < 2 && this.runners.length < RUNNERS; n++) {
        const petal = floor(PETALS * (0.4 + 0.6 * random()));
        const busy = [...this.runners, ...this.hanging];
        if (busy.some((q) => q.petal === petal) || tip(petal)[2] < -1.1)
          continue;
        this.runners.push({
          petal,
          column: round(ACROSS * (0.5 + (random() - 0.5) * 0.16)),
          v: 0.42 + 0.2 * random(),
          pace: 0,
          radius: 0.03 + 0.022 * random(),
          age: 0,
        });
      }
    }

    // A bead creeps, sticks and slides, until it hangs from the tip.
    this.runners = this.runners.filter((q) => {
      q.age += dt;
      const free = sin(q.age * 2.3 + q.petal) > -0.2;
      const pace = free ? 0.09 + 0.26 * q.v * q.v : 0.012;
      q.pace = mix(q.pace, pace, 1 - exp(-dt * 3));
      q.v += q.pace * dt;
      if (wet < 0.5) return false;
      if (q.v < 0.985) return true;
      const { petal, radius } = q;
      this.hanging.push({ petal, age: 0, radius: radius * 1.35 });
      return false;
    });

    this.hanging = this.hanging.filter((q) => {
      q.age += dt;
      if (wet < 0.5) return false;
      const [x, y, z] = tip(q.petal);
      const fill = step(0, 1.9, q.age);
      const pull = clamp((q.age - 1.9) / 0.55);
      const radius = q.radius * mix(0.5, 1, fill);
      const neck = 0.1 + 0.22 * fill + pull * pull * 2.1;
      if (pull < 1) {
        put(x, y + radius * 0.12, z, radius, neck, 0);
        return true;
      }
      const end = y - radius * (neck + 1);
      this.falling.push(
        { x, y: end, z, radius: radius * 0.97, speed: 0.9, age: 0 },
        {
          x,
          y: end + radius * 1.7,
          z,
          radius: radius * 0.22,
          speed: 0.75,
          age: 0,
          small: true,
        },
      );
      return false;
    });

    const pool = (x: number) =>
      this.level * this.floor + this.surface[round(clamp(x) * COLUMNS)];
    const landed: Falling[] = [];
    this.falling = this.falling.filter((q) => {
      q.age += dt;
      q.speed += 6.4 * dt;
      q.y -= q.speed * dt;
      q.x += (q.drift ?? 0) * dt;
      const [x, y] = screen([q.x, q.y, q.z]);
      if (q.speed > 0 && y < (q.end ?? pool(x))) {
        if (!q.small && this.level >= 0.05) landed.push(q);
        return false;
      }
      const wobble = 0.22 * cos(q.age * 26) * exp(-q.age * 4.5);
      put(q.x, q.y, q.z, q.radius, -1, wobble + min(0.1, q.speed * 0.018));
      return y > -60;
    });
    for (const q of landed)
      this.splash(q, screen([q.x, q.y, q.z])[0] * COLUMNS);

    if (this.shot) {
      const { shot } = this;
      shot.speed += 9 * dt;
      shot.y -= shot.speed * dt;
      const [x, y, z] = turn([0, 0, 0]);
      const wobble = 0.05 * sin(shot.y * 7) + 0.05;
      put(x, y + shot.y + 0.3, z + 0.35, 0.15, -1, wobble);
      if (shot.y < 0.1) {
        this.kick = 1;
        const end = screen([0, y - 0.1, z])[1];
        for (let j = 0; j < 9; j++)
          this.falling.push({
            x,
            y: y + 0.4,
            z: z + 0.45,
            radius: 0.012 + 0.026 * random(),
            speed: -1.6 - random() * 1.3,
            drift: (random() - 0.5) * 1.9,
            age: 0,
            small: true,
            end,
          });
        this.shot = null;
        shot.hit?.();
      }
    }

    if (this.level > 0) this.ripple();
  }

  private splash(q: Falling, at: number) {
    for (let j = floor(at) - 5; j <= at + 6; j++)
      this.push(j, -4.6 * (q.radius / 0.05) * exp(-(((j - at) / 1.7) ** 2)));
    for (let j = 0; j < 7; j++)
      this.falling.push({
        x: q.x + (random() - 0.5) * 0.04,
        y: q.y + 0.05,
        z: q.z,
        radius: q.radius * (0.1 + 0.22 * random() ** 2),
        speed: -0.9 - random() * 1.5,
        drift: (random() - 0.5) * 1.5,
        age: 0,
        small: true,
      });
  }

  private ripple() {
    const { surface: H, speed: V } = this;
    for (let n = 0; n < 3; n++) {
      for (let i = 0; i <= COLUMNS; i++) {
        const sides = H[max(0, i - 1)] + H[min(COLUMNS, i + 1)];
        V[i] = (V[i] + (sides - 2 * H[i]) * 0.2 - H[i] * 0.004) * 0.984;
      }
      for (let i = 0; i <= COLUMNS; i++) H[i] += V[i] * 0.5;
    }
  }
}
