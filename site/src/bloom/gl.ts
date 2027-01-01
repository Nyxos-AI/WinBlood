// The few things WebGL is asked for, in short.
import type { Source } from "./shaders";

type Uniforms = Record<string, WebGLUniformLocation>;
/** Slot, buffer, numbers per vertex; the rest is for packed and instanced data. */
export interface Attribute {
  slot: number;
  buffer: WebGLBuffer;
  size: number;
  type?: number;
  /** One value for every instance instead of every vertex. */
  instanced?: boolean;
  stride?: number;
  offset?: number;
}

export class Program {
  readonly handle: WebGLProgram;
  private gl: WebGL2RenderingContext;
  private shaders: WebGLShader[];
  private uniforms: Uniforms | null = null;

  /** Only starts the work: compiling takes a while, and the page can go on. */
  constructor(gl: WebGL2RenderingContext, [vertex, fragment]: Source) {
    this.gl = gl;
    this.handle = gl.createProgram();
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.handle, shader);
      return shader;
    };
    this.shaders = [
      compile(gl.VERTEX_SHADER, vertex),
      compile(gl.FRAGMENT_SHADER, fragment),
    ];
    gl.linkProgram(this.handle);
  }

  use() {
    const { gl, handle } = this;
    gl.useProgram(handle);
    if (this.uniforms) return this.uniforms;
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS))
      throw new Error(
        [
          ...this.shaders.map((s) => gl.getShaderInfoLog(s)),
          gl.getProgramInfoLog(handle),
        ].join("\n"),
      );
    this.uniforms = {};
    for (let i = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); i--;) {
      const { name } = gl.getActiveUniform(handle, i)!;
      this.uniforms[name] = gl.getUniformLocation(handle, name)!;
    }
    return this.uniforms;
  }
}

export function createBuffer(
  gl: WebGL2RenderingContext,
  data: BufferSource,
  target: number = gl.ARRAY_BUFFER,
  usage: number = gl.STATIC_DRAW,
) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, usage);
  return buffer;
}

export function createVertexArray(
  gl: WebGL2RenderingContext,
  attributes: Attribute[],
  elements?: WebGLBuffer,
) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  for (const a of attributes) {
    const { slot, type = gl.FLOAT, stride = 0, offset = 0 } = a;
    gl.bindBuffer(gl.ARRAY_BUFFER, a.buffer);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(
      slot,
      a.size,
      type,
      type !== gl.FLOAT,
      stride,
      offset,
    );
    gl.vertexAttribDivisor(slot, a.instanced ? 1 : 0);
  }
  if (elements) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
  gl.bindVertexArray(null);
  return array;
}

/** A flat sheet from 0 to 1 in both directions, for a shader to bend. */
export function createGrid(gl: WebGL2RenderingContext, w: number, h: number) {
  const points: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) points.push(i / w, j / h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = j * (w + 1) + i;
      indices.push(k, k + 1, k + w + 1, k + 1, k + w + 2, k + w + 1);
    }
  return {
    points: createBuffer(gl, new Float32Array(points)),
    indices: createBuffer(
      gl,
      new Uint16Array(indices),
      gl.ELEMENT_ARRAY_BUFFER,
    ),
    count: indices.length,
  };
}

export function createTexture(
  gl: WebGL2RenderingContext,
  format: number,
  [w, h]: [number, number],
  filter: number,
  wrap: number = gl.CLAMP_TO_EDGE,
) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const levels = filter === gl.LINEAR_MIPMAP_LINEAR ? Math.log2(w) + 1 : 1;
  gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
  const set = (name: number, value: number) =>
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  set(gl.TEXTURE_MIN_FILTER, filter);
  set(gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
  set(gl.TEXTURE_WRAP_S, wrap);
  set(gl.TEXTURE_WRAP_T, wrap);
  return texture;
}

export function createFramebuffer(
  gl: WebGL2RenderingContext,
  texture: WebGLTexture,
  attachment: number,
) {
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    attachment,
    gl.TEXTURE_2D,
    texture,
    0,
  );
  return frame;
}
