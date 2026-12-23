// Turbo Picnic Grand Prix — true-3D WebGL renderer (hand-written, no
// library, no network requests: the whole game stays offline static
// files). The pure race engine still simulates in its 2D plane with real
// elevation; this renderer lifts that world into 3D: modelled karts with
// seated drivers, a ribbon circuit with kerbs, guardrails, grandstand,
// gantry, corner-name signs, trees, mountains and weather, plus the
// drift-charge nitro flames, item effects and particles of a modern
// kart racer. Menus and HUD stay on the 2D overlay canvas above it.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};

  // ---------- small math / colour helpers ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function angleLerp(a, b, t) {
    var d = (b - a) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  var colorCache = {};
  function hexRGB(hex) {
    if (colorCache[hex]) return colorCache[hex];
    var n = parseInt(hex.slice(1), 16);
    var c = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    colorCache[hex] = c;
    return c;
  }
  // colour spec: '#rrggbb' | [r,g,b] | [r,g,b,a]; shade multiplies rgb
  function colArr(c, shade, alpha) {
    var rgb = typeof c === 'string' ? hexRGB(c) : c;
    var s = shade == null ? 1 : shade;
    return [rgb[0] * s, rgb[1] * s, rgb[2] * s,
            alpha != null ? alpha : (rgb.length > 3 ? rgb[3] : 1)];
  }
  function mixHex(a, b, t) {
    var A = hexRGB(a), B = hexRGB(b);
    return [lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)];
  }

  // ---------- geometry builder ----------
  // Vertex layout (13 floats): pos3 normal3 colour4 uv2 pattern1.
  // Pattern ids drive the fragment shader: 0 matte, 1 asphalt speckle,
  // 2 mown grass, 3 checker, 4 glossy clearcoat, 5 emissive, 6 gingham,
  // 7 water sparkle, 8 brushed metal, 9 sky (unlit, no fog).
  var STRIDE = 13;
  function Builder(capVerts) {
    this.a = new Float32Array((capVerts || 65536) * STRIDE);
    this.n = 0;
    this.stack = [{ o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }];
  }
  Builder.prototype.reset = function () {
    this.n = 0;
    this.stack.length = 1;
    this.stack[0] = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  };
  Builder.prototype.top = function () { return this.stack[this.stack.length - 1]; };
  Builder.prototype.push = function () {
    var t = this.top();
    this.stack.push({ o: t.o.slice(), x: t.x.slice(), y: t.y.slice(), z: t.z.slice() });
  };
  Builder.prototype.pop = function () { this.stack.pop(); };
  Builder.prototype.setBasis = function (o, x, y, z) {
    var t = this.top();
    t.o = o.slice(); t.x = x.slice(); t.y = y.slice(); t.z = z.slice();
  };
  Builder.prototype.translate = function (x, y, z) {
    var t = this.top();
    t.o = [t.o[0] + t.x[0] * x + t.y[0] * y + t.z[0] * z,
           t.o[1] + t.x[1] * x + t.y[1] * y + t.z[1] * z,
           t.o[2] + t.x[2] * x + t.y[2] * y + t.z[2] * z];
  };
  function rotBasis(t, axis, a) {
    var c = Math.cos(a), s = Math.sin(a), u, v;
    if (axis === 0) { u = t.y; v = t.z; }
    else if (axis === 1) { u = t.z; v = t.x; }
    else { u = t.x; v = t.y; }
    var u2 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
    var v2 = [v[0] * c - u[0] * s, v[1] * c - u[1] * s, v[2] * c - u[2] * s];
    if (axis === 0) { t.y = u2; t.z = v2; }
    else if (axis === 1) { t.z = u2; t.x = v2; }
    else { t.x = u2; t.y = v2; }
  }
  Builder.prototype.rotateX = function (a) { rotBasis(this.top(), 0, a); };
  Builder.prototype.rotateY = function (a) { rotBasis(this.top(), 1, a); };
  Builder.prototype.rotateZ = function (a) { rotBasis(this.top(), 2, a); };
  Builder.prototype.scale = function (sx, sy, sz) {
    var t = this.top();
    t.x = [t.x[0] * sx, t.x[1] * sx, t.x[2] * sx];
    t.y = [t.y[0] * sy, t.y[1] * sy, t.y[2] * sy];
    t.z = [t.z[0] * sz, t.z[1] * sz, t.z[2] * sz];
  };
  Builder.prototype.vert = function (x, y, z, nx, ny, nz, col, u, v, pat) {
    if ((this.n + 1) * STRIDE > this.a.length) {
      var bigger = new Float32Array(this.a.length * 2);
      bigger.set(this.a);
      this.a = bigger;
    }
    var t = this.top(), a = this.a, i = this.n * STRIDE;
    a[i]     = t.o[0] + t.x[0] * x + t.y[0] * y + t.z[0] * z;
    a[i + 1] = t.o[1] + t.x[1] * x + t.y[1] * y + t.z[1] * z;
    a[i + 2] = t.o[2] + t.x[2] * x + t.y[2] * y + t.z[2] * z;
    var wx = t.x[0] * nx + t.y[0] * ny + t.z[0] * nz;
    var wy = t.x[1] * nx + t.y[1] * ny + t.z[1] * nz;
    var wz = t.x[2] * nx + t.y[2] * ny + t.z[2] * nz;
    var il = 1 / (Math.hypot(wx, wy, wz) || 1);
    a[i + 3] = wx * il; a[i + 4] = wy * il; a[i + 5] = wz * il;
    a[i + 6] = col[0]; a[i + 7] = col[1]; a[i + 8] = col[2]; a[i + 9] = col[3];
    a[i + 10] = u; a[i + 11] = v; a[i + 12] = pat || 0;
    this.n++;
  };
  function faceNormal(a, b, c) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    var vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var il = 1 / (Math.hypot(nx, ny, nz) || 1);
    return [nx * il, ny * il, nz * il];
  }
  Builder.prototype.tri = function (a, b, c, col, pat) {
    var n = faceNormal(a, b, c);
    this.vert(a[0], a[1], a[2], n[0], n[1], n[2], col, -1, -1, pat);
    this.vert(b[0], b[1], b[2], n[0], n[1], n[2], col, -1, -1, pat);
    this.vert(c[0], c[1], c[2], n[0], n[1], n[2], col, -1, -1, pat);
  };
  Builder.prototype.quad = function (a, b, c, d, col, pat) {
    this.tri(a, b, c, col, pat);
    this.tri(a, c, d, col, pat);
  };
  // textured quad; uvRect = [u0, v0, u1, v1] (v0 bottom). Corner order
  // a=bottom-left b=bottom-right c=top-right d=top-left as seen by viewer.
  Builder.prototype.quadUV = function (a, b, c, d, uvRect, col, pat) {
    var n = faceNormal(a, b, c);
    var cc = col || [1, 1, 1, 1];
    this.vert(a[0], a[1], a[2], n[0], n[1], n[2], cc, uvRect[0], uvRect[1], pat);
    this.vert(b[0], b[1], b[2], n[0], n[1], n[2], cc, uvRect[2], uvRect[1], pat);
    this.vert(c[0], c[1], c[2], n[0], n[1], n[2], cc, uvRect[2], uvRect[3], pat);
    this.vert(a[0], a[1], a[2], n[0], n[1], n[2], cc, uvRect[0], uvRect[1], pat);
    this.vert(c[0], c[1], c[2], n[0], n[1], n[2], cc, uvRect[2], uvRect[3], pat);
    this.vert(d[0], d[1], d[2], n[0], n[1], n[2], cc, uvRect[0], uvRect[3], pat);
  };
  // axis-aligned box centred at origin in local space
  Builder.prototype.box = function (sx, sy, sz, col, pat) {
    var x = sx / 2, y = sy / 2, z = sz / 2;
    this.quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], col, pat);          // +z
    this.quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], col, pat);      // -z
    this.quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], col, pat);          // +x
    this.quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], col, pat);      // -x
    this.quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], col, pat);          // +y
    this.quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], col, pat);      // -y
  };
  // box with a different colour on top (body panels, seats)
  Builder.prototype.boxTop = function (sx, sy, sz, colSide, colTop, pat) {
    var x = sx / 2, y = sy / 2, z = sz / 2;
    this.quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], colSide, pat);
    this.quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], colSide, pat);
    this.quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], colSide, pat);
    this.quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], colSide, pat);
    this.quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], colTop, pat);
    this.quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], colSide, pat);
  };
  // cylinder along local Y, centred; seg around, optional caps
  Builder.prototype.cyl = function (rTop, rBot, h, seg, col, pat, caps, colAlt) {
    var yT = h / 2, yB = -h / 2;
    for (var i = 0; i < seg; i++) {
      var a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      var cc = (colAlt && i % 2 === 1) ? colAlt : col;
      var n0 = [c0, (rBot - rTop) / h, s0], n1 = [c1, (rBot - rTop) / h, s1];
      this.vert(c0 * rBot, yB, s0 * rBot, n0[0], n0[1], n0[2], cc, -1, -1, pat);
      this.vert(c1 * rBot, yB, s1 * rBot, n1[0], n1[1], n1[2], cc, -1, -1, pat);
      this.vert(c1 * rTop, yT, s1 * rTop, n1[0], n1[1], n1[2], cc, -1, -1, pat);
      this.vert(c0 * rBot, yB, s0 * rBot, n0[0], n0[1], n0[2], cc, -1, -1, pat);
      this.vert(c1 * rTop, yT, s1 * rTop, n1[0], n1[1], n1[2], cc, -1, -1, pat);
      this.vert(c0 * rTop, yT, s0 * rTop, n0[0], n0[1], n0[2], cc, -1, -1, pat);
      if (caps) {
        if (rTop > 0.01) this.tri([0, yT, 0], [c0 * rTop, yT, s0 * rTop], [c1 * rTop, yT, s1 * rTop], cc, pat);
        if (rBot > 0.01) this.tri([0, yB, 0], [c1 * rBot, yB, s1 * rBot], [c0 * rBot, yB, s0 * rBot], cc, pat);
      }
    }
  };
  // sphere (optionally a partial shell for visors / domes)
  Builder.prototype.sphere = function (r, seg, rings, col, pat, phi0, phi1, theta0, theta1) {
    phi0 = phi0 == null ? 0 : phi0; phi1 = phi1 == null ? Math.PI : phi1;
    theta0 = theta0 == null ? 0 : theta0; theta1 = theta1 == null ? Math.PI * 2 : theta1;
    for (var j = 0; j < rings; j++) {
      var p0 = phi0 + (phi1 - phi0) * (j / rings);
      var p1 = phi0 + (phi1 - phi0) * ((j + 1) / rings);
      for (var i = 0; i < seg; i++) {
        var t0 = theta0 + (theta1 - theta0) * (i / seg);
        var t1 = theta0 + (theta1 - theta0) * ((i + 1) / seg);
        var pts = [[p0, t0], [p0, t1], [p1, t1], [p1, t0]].map(function (pt) {
          var sp = Math.sin(pt[0]);
          return [r * sp * Math.cos(pt[1]), r * Math.cos(pt[0]), r * sp * Math.sin(pt[1])];
        });
        var idx = [0, 1, 2, 0, 2, 3];
        for (var k = 0; k < 6; k++) {
          var p = pts[idx[k]];
          this.vert(p[0], p[1], p[2], p[0] / r, p[1] / r, p[2] / r, col, -1, -1, pat);
        }
      }
    }
  };
  // torus around local Y axis (ring in XZ plane)
  Builder.prototype.torus = function (R, r, seg, tubeSeg, col, pat) {
    for (var i = 0; i < seg; i++) {
      var a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      for (var j = 0; j < tubeSeg; j++) {
        var b0 = (j / tubeSeg) * Math.PI * 2, b1 = ((j + 1) / tubeSeg) * Math.PI * 2;
        var corners = [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(function (ab) {
          var cx = Math.cos(ab[0]) * R, cz = Math.sin(ab[0]) * R;
          var nx = Math.cos(ab[0]) * Math.cos(ab[1]);
          var ny = Math.sin(ab[1]);
          var nz = Math.sin(ab[0]) * Math.cos(ab[1]);
          return { p: [cx + nx * r, ny * r, cz + nz * r], n: [nx, ny, nz] };
        });
        var idx = [0, 1, 2, 0, 2, 3];
        for (var k = 0; k < 6; k++) {
          var c = corners[idx[k]];
          this.vert(c.p[0], c.p[1], c.p[2], c.n[0], c.n[1], c.n[2], col, -1, -1, pat);
        }
      }
    }
  };
  // wedge: box whose top-front edge drops (kart nose, ramps, roofs).
  // Local +x is the low front, -x the high back.
  Builder.prototype.wedge = function (sx, sy, sz, drop, col, pat) {
    var x = sx / 2, y = sy / 2, z = sz / 2, yf = y - drop;
    this.quad([-x, -y, z], [x, -y, z], [x, yf, z], [-x, y, z], col, pat);
    this.quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, yf, -z], col, pat);
    this.quad([x, -y, z], [x, -y, -z], [x, yf, -z], [x, yf, z], col, pat);
    this.quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], col, pat);
    this.quad([-x, y, z], [x, yf, z], [x, yf, -z], [-x, y, -z], col, pat);
    this.quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], col, pat);
  };
  // flat disc in XZ plane facing up (blob shadows, puddles, podium)
  Builder.prototype.disc = function (r, seg, col, pat) {
    for (var i = 0; i < seg; i++) {
      var a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.vert(0, 0, 0, 0, 1, 0, col, -1, -1, pat);
      this.vert(Math.cos(a1) * r, 0, Math.sin(a1) * r, 0, 1, 0, col, -1, -1, pat);
      this.vert(Math.cos(a0) * r, 0, Math.sin(a0) * r, 0, 1, 0, col, -1, -1, pat);
    }
  };
  // tapered limb / strut between two local points
  Builder.prototype.limb = function (a, b, r0, r1, col, pat) {
    var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    var len = Math.hypot(d[0], d[1], d[2]) || 1;
    var y = [d[0] / len, d[1] / len, d[2] / len];
    var ref = Math.abs(y[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    var x = [ref[1] * y[2] - ref[2] * y[1], ref[2] * y[0] - ref[0] * y[2], ref[0] * y[1] - ref[1] * y[0]];
    var xl = Math.hypot(x[0], x[1], x[2]) || 1;
    x = [x[0] / xl, x[1] / xl, x[2] / xl];
    var z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    this.push();
    var t = this.top();
    var mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    var o = [t.o[0] + t.x[0] * mid[0] + t.y[0] * mid[1] + t.z[0] * mid[2],
             t.o[1] + t.x[1] * mid[0] + t.y[1] * mid[1] + t.z[1] * mid[2],
             t.o[2] + t.x[2] * mid[0] + t.y[2] * mid[1] + t.z[2] * mid[2]];
    function mapVec(v) {
      return [t.x[0] * v[0] + t.y[0] * v[1] + t.z[0] * v[2],
              t.x[1] * v[0] + t.y[1] * v[1] + t.z[1] * v[2],
              t.x[2] * v[0] + t.y[2] * v[1] + t.z[2] * v[2]];
    }
    this.setBasis(o, mapVec(x), mapVec(y), mapVec(z));
    this.cyl(r1, r0, len, 8, col, pat, true);
    this.pop();
  };

  // Copy pre-built local geometry into this builder under a world basis
  // (origin + basis vectors). This is how kart bodies, wheels and clouds
  // are drawn each frame without rebuilding their primitives.
  Builder.prototype.copyFrom = function (src, count, origin, bx, by, bz) {
    if ((this.n + count) * STRIDE > this.a.length) {
      var bigger = new Float32Array(Math.max(this.a.length * 2, (this.n + count) * STRIDE));
      bigger.set(this.a);
      this.a = bigger;
    }
    var a = this.a, o = this.n * STRIDE;
    for (var i = 0; i < count; i++) {
      var si = i * STRIDE, di = o + i * STRIDE;
      var x = src[si], y = src[si + 1], z = src[si + 2];
      a[di]     = origin[0] + bx[0] * x + by[0] * y + bz[0] * z;
      a[di + 1] = origin[1] + bx[1] * x + by[1] * y + bz[1] * z;
      a[di + 2] = origin[2] + bx[2] * x + by[2] * y + bz[2] * z;
      var nx = src[si + 3], ny = src[si + 4], nz = src[si + 5];
      var wx = bx[0] * nx + by[0] * ny + bz[0] * nz;
      var wy = bx[1] * nx + by[1] * ny + bz[1] * nz;
      var wz = bx[2] * nx + by[2] * ny + bz[2] * nz;
      var il = 1 / (Math.hypot(wx, wy, wz) || 1);
      a[di + 3] = wx * il; a[di + 4] = wy * il; a[di + 5] = wz * il;
      a[di + 6] = src[si + 6]; a[di + 7] = src[si + 7];
      a[di + 8] = src[si + 8]; a[di + 9] = src[si + 9];
      a[di + 10] = src[si + 10]; a[di + 11] = src[si + 11]; a[di + 12] = src[si + 12];
    }
    this.n += count;
  };

  // ---------- texture atlas (signs, banner, item boxes, plates) ----------
  function makeAtlas(track) {
    if (typeof document === 'undefined') return null;
    var S = 1024;
    var cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    var c = cv.getContext('2d');
    function region(x, y, w, h) {
      return [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S];
    }
    var regions = {};
    // item box face: red gingham gift cube with a big ?
    (function () {
      var x = 0, y = 0, w = 256, h = 256;
      c.fillStyle = '#e33f4e'; c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,255,255,0.35)';
      for (var i = 0; i < 4; i++) { c.fillRect(x + i * 64, y, 32, h); c.fillRect(x, y + i * 64, w, 32); }
      c.fillStyle = '#fff7e0'; c.fillRect(x + 108, y, 40, h); c.fillRect(x, y + 108, w, 40);
      c.strokeStyle = '#8f1d2c'; c.lineWidth = 10; c.strokeRect(x + 5, y + 5, w - 10, h - 10);
      c.fillStyle = '#c9184a';
      c.font = '900 150px "Noto Sans", system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('?', x + w / 2, y + h / 2 + 8);
      regions.itemBox = region(x, y, w, h);
    })();
    // start gantry banner with the circuit name
    (function () {
      var x = 0, y = 256, w = 1024, h = 128;
      c.fillStyle = '#26242c'; c.fillRect(x, y, w, h);
      c.fillStyle = '#e33f4e'; c.fillRect(x, y, w, 16); c.fillRect(x, y + h - 16, w, 16);
      c.fillStyle = '#ffffff';
      for (var i = 0; i < 32; i++) if (i % 2 === 0) {
        c.fillRect(x + i * 32, y, 32, 16); c.fillRect(x + i * 32, y + h - 16, 32, 16);
      }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffd60a';
      c.font = '900 54px "Noto Sans", system-ui, sans-serif';
      c.fillText('TURBO PICNIC GRAND PRIX', x + w / 2, y + 42);
      c.fillStyle = '#ffffff';
      c.font = '800 40px "Noto Sans", system-ui, sans-serif';
      c.fillText(track.name.toUpperCase(), x + w / 2, y + 92);
      regions.banner = region(x, y, w, h);
    })();
    // 8 corner-name signs
    regions.corners = track.corners.map(function (name, i) {
      var x = (i % 2) * 512, y = 384 + Math.floor(i / 2) * 64, w = 512, h = 64;
      c.fillStyle = '#1d3a24'; c.fillRect(x, y, w, h);
      c.strokeStyle = '#ffd60a'; c.lineWidth = 5; c.strokeRect(x + 4, y + 4, w - 8, h - 8);
      c.fillStyle = '#ffffff';
      c.font = '800 34px "Noto Sans", system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(name, x + w / 2, y + h / 2 + 2);
      return region(x, y, w, h);
    });
    // billboards with picnic slogans
    var slogans = [
      ['EAT IT OR HAUL IT', '#c9184a', '#fff3b0'],
      ['DRIFT = NITRO', '#023e8a', '#caf0f8'],
      ['MIND THE BASKET', '#2d6a4f', '#d8f3dc'],
      ['192 NAMED CORNERS', '#7b2cbf', '#f3e8ff'],
      ['RACE YOUR GHOST', '#0e7490', '#cffafe'],
    ];
    regions.boards = slogans.map(function (s, i) {
      var x = (i % 2) * 512, y = 640 + Math.floor(i / 2) * 128, w = 512, h = 128;
      c.fillStyle = s[1]; c.fillRect(x, y, w, h);
      c.strokeStyle = '#ffffff'; c.lineWidth = 8; c.strokeRect(x + 8, y + 8, w - 16, h - 16);
      c.fillStyle = s[2];
      c.font = '900 52px "Noto Sans", system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(s[0], x + w / 2, y + h / 2 + 2);
      return region(x, y, w, h);
    });
    // number plates 1..16
    regions.plates = [];
    for (var n = 1; n <= 16; n++) {
      var px = 256 + ((n - 1) % 8) * 96, py = 0 + Math.floor((n - 1) / 8) * 96;
      c.fillStyle = '#ffffff'; c.fillRect(px, py, 96, 96);
      c.strokeStyle = '#26242c'; c.lineWidth = 7; c.strokeRect(px + 4, py + 4, 88, 88);
      c.fillStyle = '#26242c';
      c.font = '900 56px "Noto Sans", system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(n), px + 48, py + 52);
      regions.plates.push(region(px, py, 96, 96));
    }
    return { canvas: cv, regions: regions };
  }

  TP._gl3 = { Builder: Builder, colArr: colArr, hexRGB: hexRGB, mixHex: mixHex,
              clamp: clamp, lerp: lerp, angleLerp: angleLerp, makeAtlas: makeAtlas,
              STRIDE: STRIDE };
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
