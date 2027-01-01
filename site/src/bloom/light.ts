// Soft light that is worked out once: how much of a large lamp and of the sky
// reaches every vertex. Each direction gets a shadow map and adds its share.
import { COUNT, GOLDEN } from "./flower";
import { createFramebuffer, createTexture, type Program } from "./gl";
import { cross, unit, type Vec3 } from "./math";
import { TILT } from "./scene";

const MAP = 384;
const CLOTH = 512;
const REACH = 2.7;
/** One texel for every vertex. */
const ROOM: [number, number] = [256, Math.ceil(COUNT / 256)];
const { sin, cos, max, sqrt, abs } = Math;

/** A direction and how much it counts as lamp and as sky. */
type Sun = [direction: Vec3, lamp: number, sky: number];

/** The matrix that looks along `d`, column by column. */
function facing(d: Vec3) {
  const x = unit(cross(abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], d));
  const y = cross(d, x);
  return [0, 1, 2].flatMap((k) => [x[k], y[k], d[k]]);
}

function createSuns() {
  const suns: Sun[] = [];
  // The lamp hangs still in the room, while the flower leans forward.
  const [lx, ly, lz] = unit([-0.48, 0.8, 0.5]);
  const lamp = facing([
    lx,
    ly * cos(TILT) + lz * sin(TILT),
    -ly * sin(TILT) + lz * cos(TILT),
  ]);
  for (let i = 0; i < 18; i++) {
    const r = 0.42 * sqrt((i + 0.5) / 18);
    const x = cos(i * GOLDEN) * r;
    const y = sin(i * GOLDEN) * r;
    const d = [0, 3, 6].map((k) => lamp[k] * x + lamp[k + 1] * y + lamp[k + 2]);
    suns.push([unit(d as Vec3), 1 / 18, 0]);
  }
  const sky: [Vec3, number][] = [];
  for (let i = 0; i < 30; i++) {
    const y = 1 - (1.55 * (i + 0.5)) / 30;
    const r = sqrt(max(0, 1 - y * y));
    const d: Vec3 = [cos(i * GOLDEN) * r, y, sin(i * GOLDEN) * r];
    sky.push([d, 0.45 + 0.55 * max(y, 0)]);
  }
  const all = sky.reduce((sum, [d, weight]) => sum + weight * max(0, d[1]), 0);
  for (const [d, weight] of sky) suns.push([d, 0, weight / all]);
  return suns;
}

export function createLight(
  gl: WebGL2RenderingContext,
  programs: Record<"weave" | "depth" | "light", Program>,
  shapes: { silk: WebGLVertexArrayObject; blood: WebGLVertexArrayObject },
  indices: number,
) {
  const cloth = createTexture(
    gl,
    gl.RGBA8,
    [CLOTH, CLOTH],
    gl.LINEAR_MIPMAP_LINEAR,
    gl.REPEAT,
  );
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharp)
    gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  const map = createTexture(gl, gl.DEPTH_COMPONENT24, [MAP, MAP], gl.LINEAR);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_COMPARE_MODE,
    gl.COMPARE_REF_TO_TEXTURE,
  );
  const precise =
    gl.getExtension("EXT_color_buffer_float") ||
    gl.getExtension("EXT_color_buffer_half_float");
  const format = precise ? gl.RGBA16F : gl.RGBA8;
  const sides = [shapes.silk, shapes.blood].map((shape) => {
    const texture = createTexture(gl, format, ROOM, gl.NEAREST);
    const frame = createFramebuffer(gl, texture, gl.COLOR_ATTACHMENT0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { shape, texture, frame };
  });
  const clothFrame = createFramebuffer(gl, cloth, gl.COLOR_ATTACHMENT0);
  const mapFrame = createFramebuffer(gl, map, gl.DEPTH_ATTACHMENT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const suns = createSuns();
  const total = suns.length * 2;
  let done = -1;

  function weave() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, clothFrame);
    gl.viewport(0, 0, CLOTH, CLOTH);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    programs.weave.use();
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, cloth);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function shine(
    [direction, lamp, sky]: Sun,
    { shape, frame }: (typeof sides)[0],
  ) {
    const look = facing(direction);
    gl.bindVertexArray(shape);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mapFrame);
    gl.viewport(0, 0, MAP, MAP);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const depth = programs.depth.use();
    gl.uniformMatrix3fv(depth.sun, false, look);
    gl.uniform1f(depth.reach, REACH);
    gl.drawElements(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, ...ROOM);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindTexture(gl.TEXTURE_2D, map);
    const light = programs.light.use();
    gl.uniformMatrix3fv(light.sun, false, look);
    gl.uniform1f(light.reach, REACH);
    gl.uniform2f(light.weight, lamp, sky);
    gl.uniform2f(light.room, ...ROOM);
    gl.uniform1i(light.map, 0);
    gl.drawArrays(gl.POINTS, 0, COUNT);
  }

  return {
    /** The cloth, then the light on silk and on blood. */
    textures: [cloth, ...sides.map((side) => side.texture)],
    get done() {
      return done === total;
    },
    /** Goes on with the next few directions, by default with all of them. */
    bake(steps = total) {
      if (done === total) return;
      gl.activeTexture(gl.TEXTURE0);
      if (done < 0) {
        weave();
        done = 0;
      }
      for (const until = Math.min(total, done + steps); done < until; done++)
        shine(suns[done % suns.length], sides[Math.floor(done / suns.length)]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };
}
