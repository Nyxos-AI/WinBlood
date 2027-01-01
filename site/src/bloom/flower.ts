// The shape of the bloom. Its petals lie on shells that enclose one another and
// never touch. Each petal keeps to its own few shells, so no petal can pass
// through another, whatever its outline or its curl.
import { mix, step } from "./math";

export const PETALS = 42;
export const ACROSS = 24;
export const ALONG = 36;
export const ROW = ACROSS + 1;
export const EACH = ROW * (ALONG + 1);
export const COUNT = PETALS * EACH;
export const GOLDEN = 2.39996;

const { sin, cos, exp, abs, min, max, sqrt, PI, floor } = Math;
const KNOTS = 48;
const FAR = 1.12;
const GAP = 1 / (PETALS + 1);

// Rows lie closer together towards the tip, where the outline turns.
const along = (t: number) => 1 - (1 - t) ** 2;
export const row = (v: number) => ALONG * (1 - (1 - v) ** 0.5);
const across = (column: number) => sin(((column / ACROSS) * 2 - 1) * (PI / 2));
/** From 0, the innermost petal, to 1. */
export const ring = (petal: number) => petal / (PETALS - 1);
/** What tells the petals apart, from 0 to 1. */
export const seed = (petal: number) => ((petal * 11) % PETALS) / PETALS;

/**
 * The cut through one shell, from the base to beyond the lip: distance from the
 * axis, height and the way to the next knot.
 */
function shell(at: number, bloody: boolean) {
  const r = max(at, 0) ** 0.92;
  const length = bloody ? mix(0.92, 2.2, r ** 0.85) : mix(0.96, 2.02, r);
  const start = mix(0.2, 1, r ** 1.1);
  const bend = bloody ? mix(-0.4, 0.8, r) : mix(-0.44, 0.3, r);
  const lip = bloody ? mix(0.22, 0.62, r) : mix(0.44, 1.62, r);
  const lean = (v: number) =>
    start + bend * v + lip * step(0.5, 1.08, v) * (0.5 + 0.5 * v);
  const l = (length * FAR) / KNOTS;
  const cut = new Float32Array((KNOTS + 1) * 4);
  let x = 0.045 + 0.12 * r;
  let y = -0.3 - 0.42 * r;
  for (let n = 0; n <= KNOTS; n++) {
    if (n) {
      const a = lean(((n - 0.5) / KNOTS) * FAR);
      x += sin(a) * l;
      y += cos(a) * l;
    }
    const a = lean((n / KNOTS) * FAR);
    cut.set([x, y, sin(a) * l, cos(a) * l], n * 4);
  }
  return cut;
}

/** The innermost one is the receptacle that all others grow from. */
function receptacle(out: Float32Array) {
  for (let j = 0; j <= ALONG; j++)
    for (let c = 0; c <= ACROSS; c++) {
      const a = PI * (1 - j / ALONG);
      const b = (-2 * PI * c) / ACROSS;
      const point = [
        0.3 * sin(a) * cos(b),
        -0.56 + 0.36 * cos(a),
        0.3 * sin(a) * sin(b),
      ];
      out.set(point, (j * ROW + c) * 3);
    }
}

function petal(i: number, bloody: boolean, out: Float32Array) {
  const r = ring(i);
  const at = (i + 1) * GAP;
  const k = i * 1.7;
  const turn = i * GOLDEN + 0.06 * sin(k * 2.3);
  const long = 1 + 0.065 * sin(k * 3);
  // Petals that share a direction are one, two or three shells apart, depending
  // on how wide they are.
  const wide =
    (bloody ? mix(1.62, 0.52, r ** 0.5) : mix(1.95, 0.66, r ** 0.62)) *
    (1 + 0.03 * sin(k * 5));
  const room = GAP * (wide > 1.12 ? 0.8 : wide > 0.68 ? 1.75 : 2.7);
  const wave = (bloody ? 0.012 : 0.02) * r ** 0.7;
  const low = at - wave * 1.6;
  const high = at + room + wave * 1.6;
  const cuts = [low, (low + high) / 2, high].map((x) => shell(x, bloody));
  for (let j = 0; j <= ALONG; j++) {
    const t = along(j / ALONG);
    const outline = bloody
      ? mix(0.5, 1, step(-0.05, 0.42, t)) * (1 - t ** 2.6) ** 0.8
      : mix(0.42, 1, step(-0.05, 0.6, t)) * (1 - t ** 5) ** (1 / 2.3);
    const tip = step(0.7, 1, t);
    const top = step(0.72, 1, t) ** 2;
    for (let c = 0; c <= ACROSS; c++) {
      const u = across(c);
      const side = abs(u);
      const notch =
        bloody || !tip
          ? 1
          : 1 - 0.05 * exp(-(((u * outline) / 0.16) ** 2)) * tip;
      const v = t * long * notch;
      const turned =
        turn +
        u * wide * outline +
        (bloody ? 0.34 : 0.2) * v * mix(1.6, 0.5, r);
      const curl =
        room *
        (bloody
          ? 0.95 * (1 - side * sqrt(side)) * step(0.1, 0.5, v) * (1 - 0.5 * tip)
          : 0.96 * max(side * side * side, top) * step(0.12, 0.5, v));
      const ruffle =
        wave *
        step(0.25, 0.9, v) *
        (sin(turned * 7 + v * 9 + at * 20) +
          0.55 * sin(turned * 15 - v * 13 + at * 20));

      // Between the three cuts, and between the knots of each.
      const q = (at + curl + ruffle - low) / (high - low);
      const weights = [(2 * q - 1) * (q - 1), 4 * q * (1 - q), q * (2 * q - 1)];
      const f = (v / FAR) * KNOTS;
      const n = min(KNOTS - 1, floor(f));
      const o = n * 4;
      const g = f - n;
      const a = g * g * (3 - 2 * g);
      const b = g * (g - 1) * (g - 1);
      const d = g * g * (g - 1);
      let x = 0;
      let y = 0;
      cuts.forEach((p, s) => {
        x +=
          weights[s] * (mix(p[o], p[o + 4], a) + b * p[o + 2] + d * p[o + 6]);
        y +=
          weights[s] *
          (mix(p[o + 1], p[o + 5], a) + b * p[o + 3] + d * p[o + 7]);
      });

      // Shears bend the whole flower out of its symmetry and keep everything apart.
      let X = cos(turned) * x;
      let Z = sin(turned) * x;
      y += 0.05 * sin(2.3 * X + 1.1 * Z + 1) + 0.03 * sin(4.1 * Z - 2.2 * X);
      X += 0.045 * sin(2.6 * Z + 1.9 * y);
      Z += 0.045 * sin(2.4 * X - 2.1 * y + 2);
      const vertex = (j * ROW + c) * 3;
      out[vertex] = X;
      out[vertex + 1] = y;
      out[vertex + 2] = Z;
    }
  }
}

/**
 * All vertices, as silk or as blood. The work is handed out in bites, so that a
 * slow processor still has time for the rest of the page.
 */
export async function shape(bloody: boolean, pause: () => Promise<void>) {
  const points = new Float32Array(COUNT * 3);
  for (let i = 0; i < PETALS; i++) {
    const out = points.subarray(i * EACH * 3, (i + 1) * EACH * 3);
    if (i) petal(i, bloody, out);
    else receptacle(out);
    if (i % 7 === 6) await pause();
  }
  return points;
}

export function normals(p: Float32Array) {
  const out = new Float32Array(COUNT * 3);
  for (let i = 0; i < PETALS; i++)
    for (let j = 0; j <= ALONG; j++)
      for (let c = 0; c <= ACROSS; c++) {
        const vertex = (row: number, column: number) =>
          (i * EACH + row * ROW + column) * 3;
        const h = min(j, ALONG - 1);
        const w = vertex(h, max(c - 1, 0));
        const e = vertex(h, min(c + 1, ACROSS));
        const s = vertex(max(h - 1, 0), c);
        const t = vertex(h + 1, c);
        const ax = p[e] - p[w];
        const ay = p[e + 1] - p[w + 1];
        const az = p[e + 2] - p[w + 2];
        const bx = p[t] - p[s];
        const by = p[t + 1] - p[s + 1];
        const bz = p[t + 2] - p[s + 2];
        const x = ay * bz - az * by;
        const y = az * bx - ax * bz;
        const z = ax * by - ay * bx;
        const l = 1 / (sqrt(x * x + y * y + z * z) || 1);
        const q = vertex(j, c);
        out[q] = x * l;
        out[q + 1] = y * l;
        out[q + 2] = z * l;
      }
  return out;
}

/** Where every vertex is on its petal (u, v, ring, seed), and the angle of the petal. */
export function places() {
  const about = new Uint16Array(PETALS * EACH * 4);
  const angle = new Float32Array(PETALS * EACH);
  for (let i = 0; i < PETALS; i++)
    for (let n = 0; n < EACH; n++) {
      const u = across(n % ROW) * 0.5 + 0.5;
      const v = along(floor(n / ROW) / ALONG);
      const place = [u, v, ring(i), seed(i)];
      about.set(
        place.map((x) => x * 65535),
        (i * EACH + n) * 4,
      );
      angle[i * EACH + n] = i * GOLDEN;
    }
  return { about, angle };
}
