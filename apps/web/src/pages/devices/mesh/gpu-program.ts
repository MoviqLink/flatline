import { vertex, fragment } from "./mesh-shaders.js";
import { meshStyles, type MeshGeometry } from "./mesh-geometry.js";

export interface MeshColors {
  readonly reporting: string;
  readonly quiet: string;
  readonly unknown: string;
  readonly edge: string;
  readonly selected: string;
}

type RGB = [number, number, number];
const uniformColors = ["reporting", "quiet", "unknown", "edge", "highlight"] as const;

function rgb(value: string): RGB {
  const shortened = /^#([\da-f])([\da-f])([\da-f])$/i.exec(value);
  const full = shortened
    ? shortened.slice(1).map((part) => part + part)
    : value.match(/[\da-f]{2}/gi);
  if ((shortened || /^#[\da-f]{6}$/i.test(value)) && full?.length === 3)
    return [
      parseInt(full[0]!, 16) / 255,
      parseInt(full[1]!, 16) / 255,
      parseInt(full[2]!, 16) / 255,
    ];
  const channels = /^rgba?\(\s*(\d+(?:\.\d+)?)[, ]+([\d.]+)[, ]+([\d.]+)/i.exec(value);
  return channels
    ? [Number(channels[1]) / 255, Number(channels[2]) / 255, Number(channels[3]) / 255]
    : [0.6, 0.75, 0.8];
}

export function meshPalette(colors: MeshColors) {
  return [colors.reporting, colors.quiet, colors.unknown, colors.edge, colors.selected].map(rgb);
}

function shader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const result = gl.createShader(type);
  if (!result) throw new Error("WebGL could not allocate a mesh shader.");
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (gl.getShaderParameter(result, gl.COMPILE_STATUS)) return result;
  const message = gl.getShaderInfoLog(result);
  gl.deleteShader(result);
  throw new Error(`Mesh shader compilation failed: ${message ?? "unknown error"}`);
}

function linkedProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error("WebGL could not allocate the mesh program.");
  const stages = [shader(gl, gl.VERTEX_SHADER, vertex), shader(gl, gl.FRAGMENT_SHADER, fragment)];
  for (const stage of stages) gl.attachShader(program, stage);
  gl.linkProgram(program);
  for (const stage of stages) gl.deleteShader(stage);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  const message = gl.getProgramInfoLog(program);
  gl.deleteProgram(program);
  throw new Error(`WebGL could not link the mesh program: ${message ?? "unknown error"}`);
}

function drawBuffer(gl: WebGL2RenderingContext) {
  const vao = gl.createVertexArray();
  const positions = gl.createBuffer();
  const styles = gl.createBuffer();
  if (!vao || !positions || !styles) throw new Error("WebGL could not allocate the mesh buffers.");
  gl.bindVertexArray(vao);
  for (const [location, buffer, size] of [
    [0, positions, 3],
    [1, styles, 1],
  ] as const) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);
  let count = 0;
  return {
    positions(data: Float32Array) {
      gl.bindBuffer(gl.ARRAY_BUFFER, positions);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      count = data.length / 3;
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    styles(data: Float32Array) {
      gl.bindBuffer(gl.ARRAY_BUFFER, styles);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    draw(mode: number) {
      gl.bindVertexArray(vao);
      gl.drawArrays(mode, 0, count);
    },
    remove() {
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(positions);
      gl.deleteBuffer(styles);
    },
  };
}

export function createGpu(gl: WebGL2RenderingContext) {
  const program = linkedProgram(gl);
  const lights = drawBuffer(gl);
  const arcs = drawBuffer(gl);
  const projection = gl.getUniformLocation(program, "projection");
  const pixels = gl.getUniformLocation(program, "pixels");
  const selected = gl.getUniformLocation(program, "selected");
  const pass = gl.getUniformLocation(program, "renderPass");
  const palette = uniformColors.map((name) => gl.getUniformLocation(program, name));
  return {
    geometry(mesh: MeshGeometry) {
      lights.positions(mesh.vertices);
      arcs.positions(mesh.arcs);
    },
    styles({ nodeStyles, edgeStyles }: ReturnType<typeof meshStyles>) {
      lights.styles(nodeStyles);
      arcs.styles(edgeStyles);
    },
    draw(matrix: Float32Array, pixelRatio: number, active: number, colors: readonly RGB[]) {
      gl.useProgram(program);
      gl.uniformMatrix4fv(projection, false, matrix);
      gl.uniform1f(pixels, pixelRatio);
      gl.uniform1i(selected, active);
      palette.forEach((location, i) => gl.uniform3fv(location, colors[i]!));
      gl.depthMask(false);
      gl.uniform1i(pass, 0);
      arcs.draw(gl.LINES);
      for (const stage of [1, 2, 3]) {
        gl.uniform1i(pass, stage);
        lights.draw(gl.POINTS);
      }
      gl.bindVertexArray(null);
      gl.depthMask(true);
    },
    remove() {
      lights.remove();
      arcs.remove();
      gl.deleteProgram(program);
    },
  };
}
