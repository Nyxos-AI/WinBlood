import beadFrag from "./shaders/bead.frag?raw";
import beadVert from "./shaders/bead.vert?raw";
import common from "./shaders/common.glsl?raw";
import depthFrag from "./shaders/depth.frag?raw";
import depthVert from "./shaders/depth.vert?raw";
import dropFrag from "./shaders/drop.frag?raw";
import dropVert from "./shaders/drop.vert?raw";
import lightFrag from "./shaders/light.frag?raw";
import lightVert from "./shaders/light.vert?raw";
import petalFrag from "./shaders/petal.frag?raw";
import petalVert from "./shaders/petal.vert?raw";
import petals from "./shaders/petals.glsl?raw";
import poolFrag from "./shaders/pool.frag?raw";
import poolVert from "./shaders/pool.vert?raw";
import screenVert from "./shaders/screen.vert?raw";
import studio from "./shaders/studio.glsl?raw";
import sun from "./shaders/sun.glsl?raw";
import wallFrag from "./shaders/wall.frag?raw";
import weaveFrag from "./shaders/weave.frag?raw";

/** A vertex and a fragment shader. */
export type Source = [vertex: string, fragment: string];

const glsl = (...parts: string[]) =>
  ["#version 300 es", "precision highp float;", ...parts].join("\n");

// Every frame.
export const petal: Source = [
  glsl(common, petals, petalVert),
  glsl(common, studio, petalFrag),
];
export const bead: Source = [
  glsl(common, petals, beadVert),
  glsl(common, studio, beadFrag),
];
export const drop: Source = [
  glsl(common, petals, dropVert),
  glsl(common, studio, dropFrag),
];
export const wall: Source = [glsl(screenVert), glsl(common, wallFrag)];
export const pool: Source = [glsl(common, poolVert), glsl(common, poolFrag)];

// Once, before the first bloom: the cloth, and the light on every vertex.
export const weave: Source = [glsl(screenVert), glsl(weaveFrag)];
export const depth: Source = [glsl(sun, depthVert), glsl(sun, depthFrag)];
export const light: Source = [glsl(sun, lightVert), glsl(sun, lightFrag)];
