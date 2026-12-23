// Render the 4 dossier screenshots from the game's own code: the same
// shotScene poses, camera, 3D geometry builders, effects and 2D HUD the
// browser runs. The 3D scene is rasterised on CPU here (a headless
// browser with WebGL is not always available); in the browser the exact
// same frame is drawn by the WebGL renderer in game/src/scene3d.js.
// Usage: npm install @napi-rs/canvas && node tools/render-screenshots.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, unlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let canvasLib;
try { canvasLib = require('@napi-rs/canvas'); }
catch { canvasLib = require('/tmp/kart-shot/node_modules/@napi-rs/canvas'); }
const { createCanvas, GlobalFonts } = canvasLib;
for (const [file, family] of [
  ['/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf', 'Noto Sans'],
  ['/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf', 'Noto Sans'],
]) {
  try { GlobalFonts.registerFromPath(file, family); } catch { /* fallback */ }
}
globalThis.document = { createElement: () => createCanvas(1024, 1024) };

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
for (const f of ['data-tracks', 'data-racers', 'data-items', 'engine', 'modes', 'audio',
                 'render', 'render2', 'render3d', 'kart3d', 'scene3d', 'ui', 'main']) {
  require(join(root, 'game', 'src', f + '.js'));
}
const TP = globalThis.TP;
const W = 1280, H = 720, STRIDE = 13;

function lookAt(eye, center) {
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  const zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx;
  const xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return { x: [xx, xy, xz], y: [yx, yy, yz], z: [zx, zy, zz], eye };
}
function hexRGB(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function shadeVertex(a, i, pal, camPos, sunDir) {
  let r = a[i + 6], g = a[i + 7], b = a[i + 8];
  const pat = a[i + 12];
  const wx = a[i], wy = a[i + 1], wz = a[i + 2];
  if (pat > 0.5 && pat < 1.5) {
    const m = 0.86 + hash2(Math.floor(wx * 1.9), Math.floor(wz * 1.9)) * 0.30;
    r *= m; g *= m; b *= m;
  } else if (pat > 1.5 && pat < 2.5) {
    const stripe = Math.abs(Math.floor((wx + wz) / 95)) % 2;
    const m = (stripe ? 1.06 : 0.93) * (0.94 + hash2(Math.floor(wx * 0.55), Math.floor(wz * 0.55)) * 0.12);
    r *= m; g *= m; b *= m;
  } else if (pat > 5.5 && pat < 6.5) {
    const gx = Math.abs(Math.floor(wx / 7)) % 2, gz = Math.abs(Math.floor(wz / 7)) % 2;
    const t = (gx + gz) * 0.22;
    r += (1 - r) * t; g += (1 - g) * t; b += (1 - b) * t;
  }
  let col;
  if (pat > 8.5) col = [r, g, b];
  else if (pat > 4.5 && pat < 5.5) col = [r * 1.25, g * 1.25, b * 1.25];
  else {
    let nx = a[i + 3], ny = a[i + 4], nz = a[i + 5];
    let vx = camPos[0] - wx, vy = camPos[1] - wy, vz = camPos[2] - wz;
    const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
    if (nx * vx + ny * vy + nz * vz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const diff = Math.max(nx * sunDir[0] + ny * sunDir[1] + nz * sunDir[2], 0);
    const hemi = 0.5 + 0.5 * ny;
    const amb = pal.amb * (0.75 + 0.45 * hemi);
    col = [r * (amb + pal.sunCol[0] * diff * 0.88),
           g * (amb + pal.sunCol[1] * diff * 0.88),
           b * (amb + pal.sunCol[2] * diff * 0.88)];
    const specAmt = (pat > 3.5 && pat < 4.5) ? 0.60 : (pat > 7.5 && pat < 8.5) ? 0.38 : 0.06;
    let hx = sunDir[0] + vx, hy = sunDir[1] + vy, hz = sunDir[2] + vz;
    const hl = Math.hypot(hx, hy, hz) || 1;
    const spec = Math.pow(Math.max((nx * hx + ny * hy + nz * hz) / hl, 0), 44) * specAmt;
    col[0] += pal.sunCol[0] * spec; col[1] += pal.sunCol[1] * spec; col[2] += pal.sunCol[2] * spec;
  }
  if (pat < 8.5) {
    const dist = Math.hypot(camPos[0] - wx, camPos[1] - wy, camPos[2] - wz);
    let f = (dist - pal.fogNear) / (pal.fogFar - pal.fogNear);
    f = Math.min(1, Math.max(0, f)); f = f * f * (3 - 2 * f);
    const fog = hexRGB(pal.fog);
    col = [col[0] + (fog[0] - col[0]) * f, col[1] + (fog[1] - col[1]) * f, col[2] + (fog[2] - col[2]) * f];
  }
  return col;
}

function rasterize(frame, app) {
  const { race, cam, scene } = frame;
  const pal = scene.data.palette;
  const sd = pal.sun, sl = Math.hypot(sd[0], sd[1], sd[2]);
  const sunDir = [sd[0] / sl, sd[1] / sl, sd[2] / sl];
  const img = new Uint8ClampedArray(W * H * 4);
  const depth = new Float32Array(W * H).fill(Infinity);
  const top = hexRGB(pal.skyTop), hor = hexRGB(pal.skyHor);
  const trackSky = hexRGB(race.track.sky);
  const horM = hor.map((v, i) => v + (trackSky[i] - v) * 0.35);
  for (let y = 0; y < H; y++) {
    const t = Math.pow(Math.max(0, 1 - y / (H * 0.72)), 1.5);
    const r = (horM[0] + (top[0] - horM[0]) * t) * 255;
    const g = (horM[1] + (top[1] - horM[1]) * t) * 255;
    const b = (horM[2] + (top[2] - horM[2]) * t) * 255;
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      img[o] = r; img[o + 1] = g; img[o + 2] = b; img[o + 3] = 255;
    }
  }
  const view = lookAt(cam.pos, cam.look);
  const f = 1 / Math.tan(cam.fov * Math.PI / 360);
  const aspect = W / H;
  {
    const p = [cam.pos[0] + sunDir[0] * 3000, cam.pos[1] + sunDir[1] * 3000, cam.pos[2] + sunDir[2] * 3000];
    const d = [p[0] - view.eye[0], p[1] - view.eye[1], p[2] - view.eye[2]];
    const vx = d[0] * view.x[0] + d[1] * view.x[1] + d[2] * view.x[2];
    const vy = d[0] * view.y[0] + d[1] * view.y[1] + d[2] * view.y[2];
    const vz = d[0] * view.z[0] + d[1] * view.z[1] + d[2] * view.z[2];
    if (vz < 0) {
      const sx = (vx / -vz * f / aspect * 0.5 + 0.5) * W;
      const sy = (0.5 - vy / -vz * f * 0.5) * H;
      const rad = race.weather === 'dusk' ? 150 : 110;
      for (let y = Math.max(0, Math.floor(sy - rad)); y < Math.min(H, sy + rad); y++) {
        for (let x = Math.max(0, Math.floor(sx - rad)); x < Math.min(W, sx + rad); x++) {
          const dd = Math.hypot(x - sx, y - sy) / rad;
          if (dd >= 1) continue;
          const glow = Math.pow(1 - dd, 2.2) * 0.85;
          const o = (y * W + x) * 4;
          img[o] = Math.min(255, img[o] + 255 * glow);
          img[o + 1] = Math.min(255, img[o + 1] + (race.weather === 'dusk' ? 150 : 240) * glow);
          img[o + 2] = Math.min(255, img[o + 2] + (race.weather === 'dusk' ? 70 : 200) * glow);
        }
      }
    }
  }
  let texData = null, texW = 0, texH = 0;
  if (scene.data.atlas) {
    const ac = scene.data.atlas.canvas;
    texW = ac.width; texH = ac.height;
    texData = ac.getContext('2d').getImageData(0, 0, texW, texH).data;
  }
  function sampleTex(u, v) {
    const x = Math.min(texW - 1, Math.max(0, Math.floor(u * texW)));
    const y = Math.min(texH - 1, Math.max(0, Math.floor((1 - v) * texH)));
    const o = (y * texW + x) * 4;
    return [texData[o] / 255, texData[o + 1] / 255, texData[o + 2] / 255];
  }
  function drawBuilder(builder, mode) {
    const a = builder.a, n = builder.n;
    for (let t = 0; t + 2 < n; t += 3) {
      let poly = [];
      for (let k = 0; k < 3; k++) {
        const i = (t + k) * STRIDE;
        const d = [a[i] - view.eye[0], a[i + 1] - view.eye[1], a[i + 2] - view.eye[2]];
        const col = shadeVertex(a, i, pal, cam.pos, sunDir);
        poly.push({
          x: d[0] * view.x[0] + d[1] * view.x[1] + d[2] * view.x[2],
          y: d[0] * view.y[0] + d[1] * view.y[1] + d[2] * view.y[2],
          z: d[0] * view.z[0] + d[1] * view.z[1] + d[2] * view.z[2],
          r: col[0], g: col[1], b: col[2], alpha: a[i + 9],
          u: a[i + 10], v: a[i + 11], pat: a[i + 12],
        });
      }
      const clipped = [];
      for (let k = 0; k < poly.length; k++) {
        const cur = poly[k], nxt = poly[(k + 1) % poly.length];
        const curIn = cur.z <= -2, nxtIn = nxt.z <= -2;
        if (curIn) clipped.push(cur);
        if (curIn !== nxtIn) {
          const s = (-2 - cur.z) / (nxt.z - cur.z);
          const mix = (key) => cur[key] + (nxt[key] - cur[key]) * s;
          clipped.push({ x: mix('x'), y: mix('y'), z: -2, r: mix('r'), g: mix('g'),
                         b: mix('b'), alpha: mix('alpha'), u: mix('u'), v: mix('v'), pat: cur.pat });
        }
      }
      for (let k = 1; k + 1 < clipped.length; k++) {
        rasterTri(clipped[0], clipped[k], clipped[k + 1], mode);
      }
    }
  }
  function rasterTri(p0, p1, p2, mode) {
    const pts = [p0, p1, p2].map((p) => {
      const invW = 1 / -p.z;
      return {
        sx: (p.x * invW * f / aspect * 0.5 + 0.5) * W,
        sy: (0.5 - p.y * invW * f * 0.5) * H,
        invW, r: p.r * invW, g: p.g * invW, b: p.b * invW, alpha: p.alpha * invW,
        u: p.u * invW, v: p.v * invW, hasTex: p.u >= 0 && p.pat < 9.5, pat: p.pat,
      };
    });
    const minX = Math.max(0, Math.floor(Math.min(pts[0].sx, pts[1].sx, pts[2].sx)));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(pts[0].sx, pts[1].sx, pts[2].sx)));
    const minY = Math.max(0, Math.floor(Math.min(pts[0].sy, pts[1].sy, pts[2].sy)));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(pts[0].sy, pts[1].sy, pts[2].sy)));
    if (minX > maxX || minY > maxY) return;
    const [A, B, C] = pts;
    const area = (B.sx - A.sx) * (C.sy - A.sy) - (B.sy - A.sy) * (C.sx - A.sx);
    if (Math.abs(area) < 1e-9) return;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((B.sx - px) * (C.sy - py) - (B.sy - py) * (C.sx - px)) / area;
        const w1 = ((C.sx - px) * (A.sy - py) - (C.sy - py) * (A.sx - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        const invW = w0 * A.invW + w1 * B.invW + w2 * C.invW;
        const dep = 1 / invW;
        const idx = y * W + x;
        if (dep >= depth[idx]) continue;
        let r = (w0 * A.r + w1 * B.r + w2 * C.r) / invW;
        let g = (w0 * A.g + w1 * B.g + w2 * C.g) / invW;
        let b = (w0 * A.b + w1 * B.b + w2 * C.b) / invW;
        let alpha = (w0 * A.alpha + w1 * B.alpha + w2 * C.alpha) / invW;
        if (A.pat > 9.5) {
          const pu = (w0 * A.u + w1 * B.u + w2 * C.u) / invW;
          const pv = (w0 * A.v + w1 * B.v + w2 * C.v) / invW;
          const dd = Math.hypot(pu - 0.5, pv - 0.5) * 2;
          if (dd >= 1) continue;
          const t = Math.min(1, Math.max(0, (1 - dd) / 0.88));
          alpha *= t * t * (3 - 2 * t);
        }
        if (A.hasTex && texData) {
          const u = (w0 * A.u + w1 * B.u + w2 * C.u) / invW;
          const v = (w0 * A.v + w1 * B.v + w2 * C.v) / invW;
          const tc = sampleTex(u, v);
          r *= tc[0]; g *= tc[1]; b *= tc[2];
        }
        const o = idx * 4;
        if (mode === 'opaque') {
          depth[idx] = dep;
          img[o] = r * 255; img[o + 1] = g * 255; img[o + 2] = b * 255; img[o + 3] = 255;
        } else if (mode === 'alpha') {
          const al = Math.min(1, Math.max(0, alpha));
          img[o] = r * 255 * al + img[o] * (1 - al);
          img[o + 1] = g * 255 * al + img[o + 1] * (1 - al);
          img[o + 2] = b * 255 * al + img[o + 2] * (1 - al);
        } else {
          img[o] = Math.min(255, img[o] + r * 255 * alpha);
          img[o + 1] = Math.min(255, img[o + 1] + g * 255 * alpha);
          img[o + 2] = Math.min(255, img[o + 2] + b * 255 * alpha);
        }
      }
    }
  }
  drawBuilder(scene.data.builder, 'opaque');
  drawBuilder(frame.dynO, 'opaque');
  drawBuilder(frame.dynT, 'alpha');
  drawBuilder(frame.dynA, 'additive');
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(W, H);
  imageData.data.set(img);
  ctx.putImageData(imageData, 0, 0);
  TP.render(ctx, W, H, app);
  return canvas;
}

const shots = [
  ['title', '01-title.jpg', 36],
  ['grid', '02-grid.jpg', 24],
  ['race', '03-racing.jpg', 50],
  ['garage', '04-garage-championship.jpg', 40],
];
mkdirSync(join(root, 'screenshots'), { recursive: true });
const stale = join(root, 'screenshots', '02-track-select.jpg');
if (existsSync(stale)) unlinkSync(stale);
for (const [scene, name, warmFrames] of shots) {
  TP._resetRender3D();
  const app = TP.shotScene(scene);
  let frame = null;
  for (let i = 0; i < warmFrames; i++) frame = TP._prepareFrame3D(app, 1 / 60);
  const canvas = rasterize(frame, app);
  let quality = 88, buf = canvas.toBuffer('image/jpeg', quality);
  while (buf.length > 250 * 1024 && quality > 40) {
    quality -= 8;
    buf = canvas.toBuffer('image/jpeg', quality);
  }
  writeFileSync(join(root, 'screenshots', name), buf);
  console.log(name, buf.length, 'bytes', 'scene verts', frame.scene.data.vertexCount,
              'dynamic verts', frame.dynO.n + frame.dynT.n + frame.dynA.n);
}
