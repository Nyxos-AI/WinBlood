// The wallpaper: a drop opens into a silken blue bloom, takes in blood and starts
// to drip. Shapes and soft light are worked out once, so that a frame costs one
// draw of the petals and little else.
import { BEAD, createBeads } from "./beads";
import {
  ACROSS,
  ALONG,
  EACH,
  PETALS,
  ROW,
  normals,
  places,
  shape,
} from "./flower";
import {
  Program,
  createBuffer,
  createGrid,
  createVertexArray,
  type Attribute,
} from "./gl";
import { createLight } from "./light";
import { step, type Vec3 } from "./math";
import { COLUMNS, DROPS, Scene } from "./scene";
import * as sources from "./shaders";

const { sin, min, max, sqrt, round } = Math;

/** A scene, and the canvas it is shown in. */
interface Picture {
  scene: Scene;
  to: CanvasRenderingContext2D;
}
export type Bloom = NonNullable<Awaited<ReturnType<typeof createBloom>>>;

/** Two triangles between each vertex and its neighbours. */
function createIndices() {
  const indices: number[] = [];
  for (let i = 0; i < PETALS; i++)
    for (let j = 0; j < ALONG; j++)
      for (let c = 0; c < ACROSS; c++) {
        const o = i * EACH + j * ROW + c;
        indices.push(o, o + 1, o + ROW, o + 1, o + ROW + 1, o + ROW);
      }
  return new Uint16Array(indices);
}

function getContext(canvas: HTMLCanvasElement) {
  const options: WebGLContextAttributes = { antialias: true, alpha: false };
  const fast = canvas.getContext("webgl2", {
    ...options,
    failIfMajorPerformanceCaveat: true,
  });
  const gl = fast ?? canvas.getContext("webgl2", options);
  if (!gl) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = info
    ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    : "";
  return {
    gl,
    slow: !fast || /SwiftShader|llvmpipe|Basic Render/.test(name),
    strong: /NVIDIA|Radeon (RX|Pro)|Apple M|Arc/.test(name),
  };
}

export async function createBloom(canvas: HTMLCanvasElement) {
  const context = getContext(canvas);
  if (!context) return null;
  const { gl, slow, strong } = context;
  const pause = () => new Promise<void>((done) => setTimeout(done));

  // The graphics driver compiles while the processor shapes the petals.
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const programs = Object.fromEntries(
    Object.entries(sources).map(([name, source]) => [
      name,
      new Program(gl, source),
    ]),
  ) as Record<keyof typeof sources, Program>;
  const compiled = () =>
    !parallel ||
    Object.values(programs).every(({ handle }) =>
      gl.getProgramParameter(handle, parallel.COMPLETION_STATUS_KHR),
    );

  await pause();
  const silk = await shape(false, pause);
  const blood = await shape(true, pause);
  const silkNormals = normals(silk);
  await pause();
  const bloodNormals = normals(blood);
  await pause();

  const indices = createIndices();
  const elements = createBuffer(gl, indices, gl.ELEMENT_ARRAY_BUFFER);
  const vectors = (slot: number, buffer: WebGLBuffer): Attribute => ({
    slot,
    buffer,
    size: 3,
  });
  const pack = (n: Float32Array) =>
    createBuffer(
      gl,
      Int8Array.from(n, (x) => x * 127),
    );
  const buffers = {
    silk: createBuffer(gl, silk),
    blood: createBuffer(gl, blood),
    silkNormals: pack(silkNormals),
    bloodNormals: pack(bloodNormals),
  };
  const { about, angle } = places();
  const flower = createVertexArray(
    gl,
    [
      vectors(0, buffers.silk),
      vectors(1, buffers.blood),
      { ...vectors(2, buffers.silkNormals), type: gl.BYTE },
      { ...vectors(3, buffers.bloodNormals), type: gl.BYTE },
      {
        slot: 4,
        buffer: createBuffer(gl, about),
        size: 4,
        type: gl.UNSIGNED_SHORT,
      },
      { slot: 5, buffer: createBuffer(gl, angle), size: 1 },
    ],
    elements,
  );
  const side = (points: WebGLBuffer, normal: WebGLBuffer) =>
    createVertexArray(
      gl,
      [vectors(0, points), { ...vectors(1, normal), type: gl.BYTE }],
      elements,
    );
  const light = createLight(
    gl,
    programs,
    {
      silk: side(buffers.silk, buffers.silkNormals),
      blood: side(buffers.blood, buffers.bloodNormals),
    },
    indices.length,
  );

  // Instances: beads on the petals and drops in the air.
  const dynamic = (data: BufferSource) =>
    createBuffer(gl, data, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
  const instances = (buffer: WebGLBuffer, stride: number, sizes: number[]) => {
    let offset = 0;
    return sizes.map((size, i): Attribute => {
      const at = offset * 4;
      offset += size;
      return {
        slot: i + 1,
        buffer,
        size,
        instanced: true,
        stride: stride * 4,
        offset: at,
      };
    });
  };
  const beads = createBeads({ silk, blood, silkNormals, bloodNormals });
  const beadBuffer = dynamic(beads.data);
  const dome = createGrid(gl, 12, 7);
  const beadShape = createVertexArray(
    gl,
    [
      { slot: 0, buffer: dome.points, size: 2 },
      ...instances(beadBuffer, BEAD, [3, 3, 3, 3, 4, 2]),
    ],
    dome.indices,
  );
  const dropData = new Float32Array(DROPS * 6);
  const dropBuffer = dynamic(dropData);
  const ball = createGrid(gl, 22, 26);
  const dropShape = createVertexArray(
    gl,
    [
      { slot: 0, buffer: ball.points, size: 2 },
      ...instances(dropBuffer, 6, [4, 2]),
    ],
    ball.indices,
  );
  const poolData = new Float32Array((COLUMNS + 1) * 6);
  const poolBuffer = dynamic(poolData);
  const poolShape = createVertexArray(gl, [vectors(0, poolBuffer)]);

  function update(
    buffer: WebGLBuffer,
    data: Float32Array,
    from = 0,
    n?: number,
  ) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, from * 4, data, from, n);
  }

  function upload(scene: Scene, scale: number) {
    scene.runners.forEach((q, n) => {
      const size = q.radius * step(0, 0.5, q.age);
      const stretch = min(1.6, q.pace * 5);
      beads.place(beads.resting + n, q.petal, q.column, q.v, size, stretch);
    });
    if (scene.runners.length)
      update(
        beadBuffer,
        beads.data,
        beads.resting * BEAD,
        scene.runners.length * BEAD,
      );
    if (scene.drops.length) {
      dropData.set(scene.drops.flat());
      update(dropBuffer, dropData, 0, scene.drops.length * 6);
    }
    if (scene.level > 0.001) {
      const { time, level, floor, surface } = scene;
      surface.forEach((height, i) => {
        const swell =
          sin(i * 0.08 + time * 1.1) * 1.1 + sin(i * 0.19 - time * 1.5) * 0.6;
        const x = (i / COLUMNS) * 2 - 1;
        const y = (level * floor + height + swell) * scale;
        poolData.set([x, y, 1, x, y, 0], i * 6);
      });
      update(poolBuffer, poolData);
    }
  }

  /** Draws a scene into a part of the canvas. `scale`: pixels per CSS pixel. */
  function paint(s: Scene, w: number, h: number, scale: number) {
    upload(s, scale);
    const prepare = (program: Program) => {
      const u = program.use();
      const set = (name: string, value: number) => gl.uniform1f(u[name], value);
      set("open", s.open);
      set("fuse", s.fuse);
      set("ink", s.ink);
      set("dark", s.dark);
      set("time", s.time);
      set("phase", s.phase);
      set("beat", s.beat);
      set("zoom", s.zoomed);
      set("aspect", w / h);
      set("scale", scale);
      gl.uniform2f(u.shift, s.sx, s.sy);
      gl.uniform2f(u.size, w, h);
      gl.uniformMatrix3fv(u.turn, false, s.turn);
      gl.uniform1i(u.detail, 0);
      gl.uniform1i(u.silkLight, 1);
      gl.uniform1i(u.bloodLight, 2);
      return u;
    };
    const blend = () => {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };

    gl.viewport(0, 0, w, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, w, h);
    light.textures.forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    prepare(programs.petal);
    gl.bindVertexArray(flower);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);

    if (s.open > 0.9) {
      const u = prepare(programs.bead);
      const draw = () =>
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          dome.count,
          gl.UNSIGNED_SHORT,
          0,
          beads.resting + s.runners.length,
        );
      gl.bindVertexArray(beadShape);
      gl.uniform1i(u.shade, 1);
      blend();
      gl.depthMask(false);
      draw();
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.uniform1i(u.shade, 0);
      draw();
    }

    if (s.drops.length) {
      prepare(programs.drop);
      gl.bindVertexArray(dropShape);
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        ball.count,
        gl.UNSIGNED_SHORT,
        0,
        s.drops.length,
      );
    }

    // The wall fills what is left, and the pool lies in front of everything.
    gl.bindVertexArray(null);
    gl.depthRange(1, 1);
    prepare(programs.wall);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthRange(0, 1);
    if (s.level > 0.001) {
      gl.disable(gl.DEPTH_TEST);
      blend();
      prepare(programs.pool);
      gl.bindVertexArray(poolShape);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (COLUMNS + 1) * 2);
      gl.bindVertexArray(null);
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  const tips = Array.from({ length: PETALS }, (_, i) => {
    const o = (i * EACH + ALONG * ROW) * 3;
    return [...blood.subarray(o, o + 3)] as Vec3;
  });
  const createScene = () => new Scene(tips);
  const main = createScene();
  /** When a slow machine shows the next picture of a scene. */
  const next = new WeakMap<Scene, number>();
  let stale = false;

  return {
    main,
    createScene,
    /** No graphics hardware, so that only still pictures make sense. */
    slow,
    strong,
    /** Something other than the finished desktop is in the canvas. */
    get stale() {
      return stale;
    },

    /** Draws the desktop. False as long as the graphics driver is at work. */
    draw(t: number, dt: number, limit: number) {
      const { clientWidth: W, clientHeight: H } = canvas;
      const scale = min(
        max(devicePixelRatio || 1, 1.5),
        2,
        sqrt(limit / (W * H || 1)),
      );
      const w = round(W * scale);
      const h = round(H * scale);
      if (!compiled() || !w || !h) return false;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      light.bake(8);
      main.advance(t, dt, w / h, H);
      paint(main, w, h, scale);
      stale = !light.done;
      return true;
    },

    /**
     * Draws other pictures of the bloom into the canvas first and copies each
     * to where it belongs.
     */
    draft(pictures: Picture[], moving = false) {
      const now = performance.now();
      const [{ scene }] = pictures;
      if (!compiled() || (moving && slow && now < (next.get(scene) ?? 0)))
        return;
      next.set(scene, now + 1500);
      light.bake();
      stale = true;
      for (const { scene, to } of pictures) {
        const { width, height } = to.canvas;
        const k = min(1, canvas.width / width, canvas.height / height);
        const w = round(width * k);
        const h = round(height * k);
        paint(scene, w, h, k);
        const top = canvas.height - h;
        to.drawImage(canvas, 0, top, w, h, 0, 0, width, height);
      }
    },
  };
}
