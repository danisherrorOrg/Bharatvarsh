// The drawing of "India in 3D" in WebGL2: the plate with the sea and the neighbours, the ground of India, the prisms of the figures, the
// ribbon of a cut. A shadow map is made once for a shape (not for a turn of the camera). Nothing here reads the page: view.js gives it the numbers.
import { PLINTH } from "./model.js";

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;
// Model km from map km, and the light. The sun is in the north-west, as on printed relief maps.
const COMMON = `
uniform mat4 uM, uSunM;
uniform vec2 uMid, uSize;          // the middle and the size of the map, map km
uniform float uStretch, uPlinth;   // model km for a metre; km
const vec3 SUN = normalize(vec3(-.62, .58, .74));
vec3 place(vec2 p, float z) { return vec3(p.x - uMid.x, uMid.y - p.y, z); }
`;
const LIGHT = `
uniform mediump sampler2DShadow uShade;
uniform float uShadeOn;
float sunlit(vec3 at, vec3 n) {
  if (uShadeOn < .5) return 1.;
  vec3 s = (uSunM * vec4(at + n * 9., 1.)).xyz * .5 + .5;
  if (any(lessThan(s, vec3(0.))) || any(greaterThan(s, vec3(1.)))) return 1.;
  float sum = 0.;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sum += texture(uShade, vec3(s.xy + vec2(i, j) * 1.3 / 2048., s.z - .0016));
  return sum / 9.;
}
vec3 lit(vec3 c, vec3 n, float sun, float hollow) {
  float d = max(dot(n, SUN), 0.) * sun, sky = .5 + .5 * n.z, fill = max(dot(n, normalize(vec3(.35, -.8, .35))), 0.);
  return c * (vec3(1.12, 1.03, .88) * d * 1.02 + vec3(.40, .47, .60) * sky * hollow * .74 + vec3(.62, .52, .44) * fill * .30);
}
vec3 done(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
`;

const GROUND_VS = `${HEAD}${COMMON}
layout(location = 0) in vec3 aP;   // map km, metres
layout(location = 1) in vec3 aS;   // slope east, slope north (m per km), hollow (m)
out vec3 vAt, vS; out vec2 vUV; out float vH;
void main() {
  vAt = place(aP.xy, uPlinth + aP.z * uStretch); vS = aS; vH = aP.z; vUV = aP.xy / uSize;
  gl_Position = uM * vec4(vAt, 1.);
}`;
const GROUND_FS = `${HEAD}${COMMON}${LIGHT}
uniform sampler2D uPaint, uRamp;
uniform float uTop, uBorders;
in vec3 vAt, vS; in vec2 vUV; in float vH;
out vec4 color;
void main() {
  vec4 p = texture(uPaint, vUV);
  float edge = clamp((p.b - .5) / max(fwidth(p.b), .02) + .5, 0., 1.);
#ifdef SHADE
  if (edge < .5) discard;
  color = vec4(1.);
#else
  if (edge < .02) discard;
  vec3 n = normalize(vec3(-vS.xy * uStretch, 1.));
  vec3 c = linear(texture(uRamp, vec2(sqrt(clamp(vH / uTop, 0., 1.)), .5)).rgb);
  float steep = length(vS.xy) / 90.;                     // bare rock on the steepest slopes, whatever the stretch
  c = mix(c, vec3(.19, .125, .09), smoothstep(.45, 1.5, steep) * .38 * (1. - smoothstep(5200., 6200., vH)));
  float hollow = 1. - clamp(vS.z * uStretch * .055, -.28, .5); // valleys lie in less of the sky, crests in more
  c = mix(c, vec3(.03, .19, .42), p.r * .92);
  c = mix(c, vec3(.10, .07, .05), p.g * uBorders);
  color = vec4(done(lit(c, n, mix(1., sunlit(vAt, n), .72), hollow)), edge);
#endif
}`;

// The cut edge of the block: layers of rock, closer together towards the top.
const EDGE_VS = `${HEAD}${COMMON}
layout(location = 0) in vec4 aP;   // map km, metres, up
layout(location = 1) in vec2 aN;
out vec3 vAt, vN; out float vTop;
void main() {
  vTop = uPlinth + aP.z * uStretch;
  vAt = place(aP.xy, aP.w * vTop); vN = vec3(aN.x, -aN.y, 0.);
  gl_Position = uM * vec4(vAt, 1.);
}`;
const EDGE_FS = `${HEAD}${COMMON}${LIGHT}
uniform vec3 uEye;
in vec3 vAt, vN; in float vTop;
out vec4 color;
void main() {
#ifdef SHADE
  color = vec4(1.);
#else
  vec3 n = normalize(vN); if (dot(n, uEye - vAt) < 0.) n = -n;
  float k = vAt.z / 7.5, line = abs(fract(k) - .5) * 2., w = fwidth(k) * 2.;
  vec3 c = mix(vec3(.30, .175, .095), vec3(.44, .29, .165), .5 + .5 * sin(floor(k) * 2.4));
  c *= 1. - .34 * smoothstep(1. - .16 - w, 1., line) * (1. - smoothstep(.5, 1.4, w));
  c = mix(c, vec3(.62, .47, .27), smoothstep(5., 0., vTop - vAt.z) * .8);
  color = vec4(done(lit(c, n, mix(1., sunlit(vAt, n), .7), .55 + .45 * smoothstep(0., 26., vAt.z))), 1.);
#endif
}`;

const PLATE_VS = `${HEAD}${COMMON}
layout(location = 0) in vec3 aP;   // model km
layout(location = 1) in vec3 aN;
out vec3 vAt, vN; out vec2 vUV;
void main() { vAt = aP; vN = aN; vUV = vec2(aP.x + uMid.x, uMid.y - aP.y) / uSize; gl_Position = uM * vec4(aP, 1.); }`;
const PLATE_FS = `${HEAD}${COMMON}${LIGHT}
uniform sampler2D uPaint, uLand;
uniform vec4 uPlate;               // west, south, east, north of the plate, model km
in vec3 vAt, vN; in vec2 vUV;
out vec4 color;
void main() {
  float rim = min(min(vAt.x - uPlate.x, uPlate.z - vAt.x), min(vAt.y - uPlate.y, uPlate.w - vAt.y));
  if (vN.z < .5) {                 // the sides: dark wood under a brass lip
    vec3 c = mix(vec3(.052, .034, .024), vec3(.50, .35, .145), smoothstep(-9., -7., vAt.z));
    color = vec4(done(lit(c, vN, 1., 1.)), 1.);
    return;
  }
  vec2 px = 1. / vec2(textureSize(uLand, 0));
  float land = texture(uLand, vUV).r, india = texture(uPaint, vUV).b;
  float isLand = smoothstep(.42, .58, land) * (1. - smoothstep(.25, .6, india));
  // The sea is one flat blue, a little lighter along the coast; the neighbours are plain, with only a soft edge at the sea.
  float shore = max(textureLod(uLand, vUV, 3.5).r, textureLod(uPaint, vUV, 6.).b);
  vec3 sea = mix(vec3(.026, .125, .235), vec3(.075, .255, .375), smoothstep(.02, .75, shore));
  float bevel = texture(uLand, vUV + vec2(1.4, 1.4) * px).r - texture(uLand, vUV - vec2(1.4, 1.4) * px).r;
  vec3 plain = vec3(.165, .165, .155) * (1. + bevel * .5);
  vec3 c = mix(sea, plain, isLand);
  float line = smoothstep(2.5, 0., abs(rim - 34.) - 1.5);
  c = mix(c, vec3(.52, .38, .17), line * .75);
  c = mix(c, vec3(.075, .05, .034), smoothstep(23., 21., rim));
  float around = textureLod(uPaint, vUV, 5.).b;  // the foot of the block stands in its own shade
  c *= 1. - .30 * around;
  color = vec4(done(lit(c, vec3(0., 0., 1.), mix(1., sunlit(vAt, vec3(0., 0., 1.)), .62), 1.)), 1.);
}`;

const PRISM_VS = `${HEAD}${COMMON}
uniform sampler2D uFig;            // a column for each district: row 0 what stands now, row 1 what it grows to; colour, height (km)
uniform float uGrow, uWalls;       // 0 … 1; 1: the walls
uniform int uHover;
uniform sampler2D uOwn;            // the first district of the same place, so that a whole state lights up
layout(location = 0) in vec3 aP;   // map km, district
layout(location = 1) in vec4 aW;   // neighbour, up, normal
out vec3 vAt, vN, vC; out vec2 vUV; out float vTop, vHot;
void main() {
  ivec2 k = ivec2(int(aP.z + .5), 0);
  vec4 f = mix(texelFetch(uFig, k, 0), texelFetch(uFig, k + ivec2(0, 1), 0), uGrow);
  vTop = uPlinth + f.a;
  float up = uWalls > .5 ? aW.y : 1.;
  vAt = place(aP.xy, up * vTop);
  vN = uWalls > .5 ? vec3(aW.z, -aW.w, 0.) : vec3(0., 0., 1.);
  vC = f.rgb; vUV = aP.xy / uSize;
  vHot = float(int(texelFetch(uOwn, k, 0).r + .5) == uHover);
  gl_Position = uM * vec4(vAt, 1.);
}`;
const PRISM_FS = `${HEAD}${COMMON}${LIGHT}
uniform sampler2D uPaint;
uniform float uWalls;
uniform vec3 uEye;
in vec3 vAt, vN, vC; in vec2 vUV; in float vTop, vHot;
out vec4 color;
void main() {
#ifdef SHADE
  color = vec4(1.);
#else
  vec3 c = linear(vC), n = normalize(vN);
  c = mix(c, c * 1.25 + vec3(.10, .085, .05), vHot);
  float sun = mix(1., sunlit(vAt, n), .78);
  if (uWalls > .5) {
    if (dot(n, uEye - vAt) < 0.) n = -n;
    float down = vTop - vAt.z;
    c = mix(c * .82, c * 1.35 + .05, smoothstep(4.5, .5, down));      // the upper edge catches the light
    color = vec4(done(lit(c, n, sun, .42 + .58 * smoothstep(0., 90., vAt.z))), 1.);
  } else {
    float line = texture(uPaint, vUV).g;
    c = mix(c, c * .30 + vHot * vec3(.5, .4, .2), line * .85);
    color = vec4(done(lit(c, n, sun, 1.05)), 1.);
  }
#endif
}`;

const RIBBON_VS = `${HEAD}${COMMON}
layout(location = 0) in vec4 aP;   // map km, metres, up
out float vUp;
void main() { vUp = aP.w; gl_Position = uM * vec4(place(aP.xy, uPlinth + aP.z * uStretch + mix(-1., 1., aP.w) * uSize.x * .0032 + 6.), 1.); }`;
const RIBBON_FS = `${HEAD}
in float vUp; out vec4 color;
void main() { color = vec4(mix(vec3(.72, .22, .10), vec3(1., .86, .45), smoothstep(.25, .5, vUp)), 1.); }`;

const BACK_VS = `${HEAD}
out vec2 vP;
void main() { vP = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(vP, .9999, 1.); }`;
const BACK_FS = `${HEAD}
in vec2 vP; out vec4 color;
void main() {
  vec3 c = mix(vec3(.040, .062, .088), vec3(.125, .185, .245), smoothstep(-1.1, 1.1, vP.y));
  c *= 1. - .38 * dot(vP * .62, vP * .62);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); // no bands in the dark
  color = vec4(c + (grain - .5) / 255., 1.);
}`;

const SHADE_PX = 2048;

/** canvas → the drawing, or null without WebGL2. onLost(): the browser took the context; onBack(): everything must be given again. */
export function createDrawing(canvas, { onLost, onBack } = {}) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
  if (!gl) return null;
  let made = null, given = {}, lost = false;
  const lose = (e) => { e.preventDefault(); lost = true; made = null; onLost?.(); };
  const back = () => { lost = false; const g = given; given = {}; for (const [name, args] of Object.entries(g)) api[name](...args); onBack?.(); };
  canvas.addEventListener("webglcontextlost", lose);
  canvas.addEventListener("webglcontextrestored", back);

  function program(vs, fs, define = "") {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, define ? src.replace("precision highp int;", `precision highp int;\n#define ${define}`) : src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    const u = {}, find = (name) => (name in u ? u[name] : (u[name] = gl.getUniformLocation(p, name)));
    return { p, find };
  }
  /** Compiled programs, by name; a program is made when it is first drawn with (the figures' are not needed for the land). */
  const SOURCES = { ground: [GROUND_VS, GROUND_FS], edge: [EDGE_VS, EDGE_FS], plate: [PLATE_VS, PLATE_FS], prism: [PRISM_VS, PRISM_FS], ribbon: [RIBBON_VS, RIBBON_FS], back: [BACK_VS, BACK_FS] };
  function start() {
    if (made) return made;
    const shade = gl.createTexture(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, shade);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE_PX, SHADE_PX);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0);
    gl.drawBuffers([gl.NONE]);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return (made = { programs: {}, shapes: {}, textures: { shade }, frame, shadeOk: ok, stale: true, empty: gl.createVertexArray() });
  }
  function use(name, shade) {
    const m = start(), key = shade ? `${name}/shade` : name, one = (m.programs[key] ??= program(...SOURCES[name], shade ? "SHADE" : ""));
    gl.useProgram(one.p);
    return one.find;
  }
  /** A shape from interleaved floats: sizes of its attributes, and an index or none. */
  function shape(name, data, sizes, index = null) {
    const m = start(), old = m.shapes[name];
    if (old) { gl.deleteVertexArray(old.vao); old.buffers.forEach((b) => gl.deleteBuffer(b)); }
    delete m.shapes[name];
    m.stale = true;
    if (!data?.length) return;
    const vao = gl.createVertexArray(), buffers = [gl.createBuffer()], stride = sizes.reduce((a, b) => a + b, 0);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let at = 0;
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, at * 4); at += n; });
    if (index) { buffers.push(gl.createBuffer()); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    gl.bindVertexArray(null);
    m.shapes[name] = { vao, buffers, count: index ? index.length : data.length / stride, index: !!index };
  }
  function texture(name, up, { mips = false, near = false } = {}) {
    const m = start(), t = (m.textures[name] ??= gl.createTexture());
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    up();
    const far = gl.getExtension("EXT_texture_filter_anisotropic");
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (far) gl.texParameteri(gl.TEXTURE_2D, far.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(far.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  const keep = (name, fn) => (...args) => { given[name] = args; if (!lost) fn(...args); };

  const api = {
    /** The largest side of a picture the graphics can hold. */
    get maxTexture() { return gl.getParameter(gl.MAX_TEXTURE_SIZE); },
    get lost() { return lost; },
    /** mesh of model.js groundMesh, wall of edgeWall */
    ground: keep("ground", (mesh, wall) => { shape("ground", mesh.pos, [3, 3], mesh.index); shape("edge", wall, [4, 2]); }),
    /** top and walls of model.js prisms; stateWalls: how many points of the walls stand between states */
    prisms: keep("prisms", (p) => { shape("tops", p.top, [3]); shape("walls", p.walls, [3, 4]); made.stateWalls = p.stateWalls; }),
    /** A canvas over the whole map: red: rivers, green: borders, blue: India */
    paint: keep("paint", (canvas) => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); texture("paint", () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas), { mips: true }); start().stale = true; }),
    land: keep("land", (cells, cols, rows) => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); texture("land", () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, cells), { mips: true }); }),
    ramp: keep("ramp", (rgba) => { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); texture("ramp", () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, rgba.length / 4, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba)); }),
    /** figs: Float32Array of 2 rows of [r, g, b, km] by district; own: Float32Array, the place each district is part of */
    figures: keep("figures", (figs, own) => {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      texture("fig", () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, own.length, 2, 0, gl.RGBA, gl.FLOAT, figs), { near: true });
      texture("own", () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, own.length, 1, 0, gl.RED, gl.FLOAT, own), { near: true });
      start().stale = true;
    }),
    /** The plate: a flat block under the map. box: west, south, east, north, model km; depth: km */
    plate: keep("plate", ([w, s, e, n], depth) => {
      const v = [], quad = (a, b, c, d, m) => { for (const p of [a, b, c, c, b, d]) v.push(...p, ...m); };
      quad([w, s, 0], [e, s, 0], [w, n, 0], [e, n, 0], [0, 0, 1]);
      quad([w, s, -depth], [e, s, -depth], [w, s, 0], [e, s, 0], [0, -1, 0]);
      quad([e, n, -depth], [w, n, -depth], [e, n, 0], [w, n, 0], [0, 1, 0]);
      quad([w, n, -depth], [w, s, -depth], [w, n, 0], [w, s, 0], [-1, 0, 0]);
      quad([e, s, -depth], [e, n, -depth], [e, s, 0], [e, n, 0], [1, 0, 0]);
      shape("plate", new Float32Array(v), [3, 3]);
      made.box = [w, s, e, n];
    }),
    /** The line of a cut: [{x, y, h}], or null */
    ribbon: keep("ribbon", (line) => {
      const v = [];
      line?.forEach((p, i) => { const q = line[i + 1]; if (q && p.h != null && q.h != null) for (const [a, up] of [[p, 0], [q, 0], [p, 1], [p, 1], [q, 0], [q, 1]]) v.push(a.x, a.y, a.h, up); });
      shape("ribbon", new Float32Array(v), [4]);
    }),
    /** The shapes stand otherwise than before (another stretch, a prism growing): the shadows are made again. */
    moved() { if (made) made.stale = true; },
    /** o: {view (model.js view()), figures (bool), stretch (km per metre), mid, size, top (m, the end of the colours), grow, hover, level, borders} */
    draw(o) {
      if (lost || gl.isContextLost()) return;
      const m = start(), sun = sunView(o), W = canvas.width, H = canvas.height;
      const set = (f, M) => {
        gl.uniformMatrix4fv(f("uM"), false, M);
        gl.uniformMatrix4fv(f("uSunM"), false, sun);
        gl.uniform2fv(f("uMid"), o.mid);
        gl.uniform2fv(f("uSize"), o.size);
        gl.uniform1f(f("uStretch"), o.stretch);
        gl.uniform1f(f("uPlinth"), PLINTH);
        gl.uniform3fv(f("uEye"), o.view.eye);
        gl.uniform1f(f("uShadeOn"), m.shadeOk ? 1 : 0);
      };
      const bind = (f, list) => list.forEach(([uniform, name], i) => { if (!m.textures[name]) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, m.textures[name]); gl.uniform1i(f(uniform), i); });
      const run = (name, n = null) => { const s = m.shapes[name]; if (!s) return; gl.bindVertexArray(s.vao); s.index ? gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_INT, 0) : gl.drawArrays(gl.TRIANGLES, 0, n ?? s.count); };
      const solids = (M, shade) => {
        const more = shade ? [] : [["uShade", "shade"]];
        if (o.figures) {
          const f = use("prism", shade);
          set(f, M);
          bind(f, [["uFig", "fig"], ["uOwn", "own"], ["uPaint", "paint"], ...more]);
          gl.uniform1f(f("uGrow"), o.grow);
          gl.uniform1i(f("uHover"), o.hover);
          gl.uniform1f(f("uWalls"), 0);
          run("tops");
          gl.uniform1f(f("uWalls"), 1);
          run("walls", o.level === "states" ? m.stateWalls : null);
          return;
        }
        let f = use("ground", shade);
        set(f, M);
        bind(f, [["uPaint", "paint"], ["uRamp", "ramp"], ...more]);
        gl.uniform1f(f("uTop"), o.top);
        gl.uniform1f(f("uBorders"), o.borders);
        if (!shade) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        run("ground");
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        f = use("edge", shade);
        set(f, M);
        bind(f, more);
        run("edge");
      };
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      if (m.stale && m.shadeOk) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, m.frame);
        gl.viewport(0, 0, SHADE_PX, SHADE_PX);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        solids(sun, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        m.stale = false;
      }
      gl.viewport(0, 0, W, H);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      use("back");
      gl.bindVertexArray(m.empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      const f = use("plate");
      set(f, o.view.m);
      bind(f, [["uPaint", "paint"], ["uLand", "land"], ["uShade", "shade"]]);
      gl.uniform4fv(f("uPlate"), m.box);
      run("plate");
      solids(o.view.m, false);
      if (!o.figures && m.shapes.ribbon) { set(use("ribbon"), o.view.m); run("ribbon"); }
      gl.bindVertexArray(null);
    },
    /** What a program said when it failed to build, for the console. */
    errors() { return Object.entries(made?.programs || {}).map(([n, { p }]) => (gl.getProgramParameter(p, gl.LINK_STATUS) ? null : `${n}: ${gl.getProgramInfoLog(p)} ${gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join(" ")}`)).filter(Boolean); },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", back);
      given = {};
      made = null;
      gl.getExtension("WEBGL_lose_context")?.loseContext(); // frees the memory now, not when the page gets to it
    },
  };
  return api;
}

/** The sun's own picture of the whole model, from straight along its rays (COMMON's SUN). */
function sunView() {
  const l = Math.hypot(0.62, 0.58, 0.74), s = [-0.62 / l, 0.58 / l, 0.74 / l], rl = Math.hypot(s[1], s[0]), r = [-s[1] / rl, s[0] / rl, 0];
  const u = [s[1] * r[2] - s[2] * r[1], s[2] * r[0] - s[0] * r[2], s[0] * r[1] - s[1] * r[0]], R = 2150, D = 2900;
  // The rows of the matrix: right, up, and away from the sun.
  return new Float32Array([r[0] / R, u[0] / R, -s[0] / D, 0, r[1] / R, u[1] / R, -s[1] / D, 0, r[2] / R, u[2] / R, -s[2] / D, 0, 0, 0, 0, 1]);
}
