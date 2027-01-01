export type Vec3 = [number, number, number];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** GLSL's smoothstep. */
export const step = (a: number, b: number, x: number) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
export const unit = (v: Vec3) => {
  const length = Math.hypot(...v);
  return v.map((x) => x / length) as Vec3;
};
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
