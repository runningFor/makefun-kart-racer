// Turbo Picnic Grand Prix — 3D scene construction and WebGL rendering.
// Builds the circuit as real geometry from the engine's centreline
// (road ribbon with elevation, kerbs, guardrails, start gantry with
// banner and lights, grandstand with crowd, corner-name signs,
// billboards, trees and themed props, mountains, clouds), then renders
// it with a chase camera, weather fog and lighting, and the particle
// effects wired to race events. Hand-written WebGL1, no dependencies.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};
  var G = TP._gl3;
  var Builder = G.Builder, colArr = G.colArr, clamp = G.clamp, lerp = G.lerp;

  var PALETTES = {
    sunny: { skyTop: '#2f7fd0', skyHor: '#cdeffb', fog: '#b9dff0', fogNear: 900, fogFar: 3400,
             sun: [0.45, 0.85, 0.35], sunCol: [1.05, 0.98, 0.88], amb: 0.52 },
    rain:  { skyTop: '#4d5f73', skyHor: '#a9bcc9', fog: '#93a9b8', fogNear: 550, fogFar: 2300,
             sun: [0.3, 0.8, 0.2], sunCol: [0.72, 0.78, 0.85], amb: 0.58 },
    snow:  { skyTop: '#7fb2dc', skyHor: '#eef6ff', fog: '#d9eaf6', fogNear: 700, fogFar: 2800,
             sun: [0.5, 0.75, 0.3], sunCol: [0.95, 0.97, 1.0], amb: 0.62 },
    dusk:  { skyTop: '#2b2a5e', skyHor: '#ff9a5c', fog: '#8a6284', fogNear: 600, fogFar: 2600,
             sun: [-0.75, 0.28, 0.35], sunCol: [1.1, 0.62, 0.38], amb: 0.40 },
  };

  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  var BASE_ELEV = 22; // road ribbon sits this far above the ground plane
  function elevAt(geom, index) {
    var pts = geom.points, n = pts.length;
    var i = ((Math.floor(index) % n) + n) % n;
    var f = index - Math.floor(index);
    return BASE_ELEV + lerp(pts[i].elev, pts[(i + 1) % n].elev, f);
  }
  function elevAtXY(geom, x, y) {
    var pts = geom.points, best = 0, bestD = Infinity;
    for (var i = 0; i < pts.length; i += 6) {
      var dx = pts[i].x - x, dy = pts[i].y - y, d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return BASE_ELEV + pts[best].elev;
  }

  // ---------- static track scene ----------
  function buildTrackScene(race) {
    var geom = race.geom, track = race.track, pts = geom.points, N = pts.length;
    var weather = race.weather;
    var pal = PALETTES[weather] || PALETTES.sunny;
    var atlas = G.makeAtlas(track);
    var B = new Builder(262144);
    var hw = geom.halfWidth;
    var rng = TP.makeRng(hashSeed(track.id + weather));

    function P(p, lateral, yOff) {
      return [p.x + p.nx * lateral, BASE_ELEV + p.elev + (yOff || 0), p.y + p.ny * lateral];
    }
    // ribbon strip between two lateral offsets, stepping along the spline
    function ribbon(latA, latB, yA, yB, colorFn, pat, step) {
      step = step || 2;
      for (var i = 0; i < N; i += step) {
        var p0 = pts[i], p1 = pts[(i + step) % N];
        var col = colorFn(i);
        B.quad(P(p0, latA, yA), P(p1, latA, yA), P(p1, latB, yB), P(p0, latB, yB), col, pat);
      }
    }
    var fixed = function (c) { return function () { return c; }; };

    // ground disc with mown stripes (pattern 2 in the shader)
    B.push(); B.translate(0, -2.5, 0);
    B.disc(3200, 56, colArr(track.ground), 2);
    B.pop();
    // shoulders sloping from kerb down to the grass
    [1, -1].forEach(function (side) {
      for (var i = 0; i < N; i += 2) {
        var p0 = pts[i], p1 = pts[(i + 2) % N];
        var inner0 = P(p0, side * (hw + 7), 0.1), inner1 = P(p1, side * (hw + 7), 0.1);
        var outer0 = [p0.x + p0.nx * side * (hw + 38), -2.4, p0.y + p0.ny * side * (hw + 38)];
        var outer1 = [p1.x + p1.nx * side * (hw + 38), -2.4, p1.y + p1.ny * side * (hw + 38)];
        if (side > 0) B.quad(inner0, inner1, outer1, outer0, colArr(track.groundAlt), 2);
        else B.quad(outer0, outer1, inner1, inner0, colArr(track.groundAlt), 2);
      }
    });
    // kerbs: alternating edge colour / white blocks
    var kerbA = colArr(track.edge), kerbB = colArr('#f4f6f8');
    var kerbFn = function (i) { return Math.floor(i / 6) % 2 === 0 ? kerbA : kerbB; };
    ribbon(hw, hw + 7, 0.22, 0.22, kerbFn, 0);
    ribbon(-hw - 7, -hw, 0.22, 0.22, kerbFn, 0);
    // road surface (asphalt speckle / glossy when wet or icy)
    var roadPat = track.surface === 'ice' ? 4 : (weather === 'rain' ? 4 : 1);
    ribbon(-hw, hw, 0, 0, fixed(colArr(track.road)), roadPat);
    // white edge lines + centre dashes
    ribbon(hw - 2.4, hw - 0.8, 0.14, 0.14, fixed(colArr('#f8fafc')), 0);
    ribbon(-hw + 0.8, -hw + 2.4, 0.14, 0.14, fixed(colArr('#f8fafc')), 0);
    for (var di = 0; di < N; di += 12) {
      var dp0 = pts[di], dp1 = pts[(di + 5) % N];
      B.quad(P(dp0, -1.1, 0.16), P(dp1, -1.1, 0.16), P(dp1, 1.1, 0.16), P(dp0, 1.1, 0.16),
             colArr('#ffffff', 0.92), 0);
    }
    // start/finish checker band + painted grid slots
    (function () {
      var sp = pts[0];
      for (var r = 0; r < 2; r++) for (var ci = 0; ci < 10; ci++) {
        var lat0 = -hw + ci * (hw * 2 / 10), lat1 = -hw + (ci + 1) * (hw * 2 / 10);
        var a = P(sp, lat0, 0.18), b = P(sp, lat1, 0.18);
        var t = [sp.tx * 7, 0, sp.ty * 7];
        var col = (r + ci) % 2 ? colArr('#26242c') : colArr('#ffffff');
        B.quad([a[0] + t[0] * (r - 1), a[1], a[2] + t[2] * (r - 1)],
               [b[0] + t[0] * (r - 1), b[1], b[2] + t[2] * (r - 1)],
               [b[0] + t[0] * r, b[1], b[2] + t[2] * r],
               [a[0] + t[0] * r, a[1], a[2] + t[2] * r], col, 0);
      }
      for (var slot = 0; slot < 8; slot++) {
        var row = Math.floor(slot / 2), colI = slot % 2 === 0 ? -0.45 : 0.45;
        var idx = ((N - 14 - row * 9) % N + N) % N;
        var gp = pts[idx], cx = gp.x + gp.nx * colI * hw, cy = gp.y + gp.ny * colI * hw;
        B.push();
        B.setBasis([cx, BASE_ELEV + gp.elev + 0.2, cy], [gp.tx, 0, gp.ty], [0, 1, 0], [gp.nx, 0, gp.ny]);
        var line = colArr('#ffffff', 0.9);
        [[-17, 0, 1.4, 15], [17, 0, 1.4, 15], [0, -7.5, 35, 1.4], [0, 7.5, 35, 1.4]].forEach(function (s) {
          B.push(); B.translate(s[0], 0, s[1]); B.box(s[2], 0.25, s[3], line, 0); B.pop();
        });
        B.pop();
      }
    })();
    // guardrails: metal ribbon + red top stripe + posts, both sides
    [1, -1].forEach(function (side) {
      var lat = side * (hw + 20); // matches engine WALL_OFFSET + kart radius
      for (var i = 0; i < N; i += 3) {
        var p0 = pts[i], p1 = pts[(i + 3) % N];
        B.quad(P(p0, lat, 2.2), P(p1, lat, 2.2), P(p1, lat, 8.6), P(p0, lat, 8.6),
               colArr('#aeb9c6'), 8);
        B.quad(P(p0, lat, 8.6), P(p1, lat, 8.6), P(p1, lat, 10.4), P(p0, lat, 10.4),
               colArr(track.edge), 4);
      }
      for (var j = 0; j < N; j += 12) {
        var pp = pts[j], base = P(pp, lat, 0);
        B.push();
        B.setBasis(base, [pp.tx, 0, pp.ty], [0, 1, 0], [pp.nx, 0, pp.ny]);
        B.translate(0, 4.4, 0); B.box(1.6, 9.5, 1.6, colArr('#6b7482'), 8);
        B.pop();
      }
    });

    // start gantry: truss towers, banner, (dynamic) start lights
    var gantry = (function () {
      var sp = pts[0];
      var towerLat = hw + 20;
      [-1, 1].forEach(function (side) {
        var base = P(sp, side * towerLat, -1);
        B.push();
        B.setBasis(base, [sp.tx, 0, sp.ty], [0, 1, 0], [sp.nx, 0, sp.ny]);
        var steel = colArr('#3c4350');
        [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(function (o) {
          B.push(); B.translate(o[0], 27, o[1]); B.box(1.8, 56, 1.8, steel, 8); B.pop();
        });
        for (var lvl = 0; lvl < 5; lvl++) {
          B.push(); B.translate(0, 6 + lvl * 11, 0); B.box(9.5, 1.4, 9.5, steel, 8); B.pop();
          B.limb([-4, 2 + lvl * 11, -4.6], [4, 13 + lvl * 11, -4.6], 0.55, 0.55, steel, 8);
          B.limb([4, 2 + lvl * 11, 4.6], [-4, 13 + lvl * 11, 4.6], 0.55, 0.55, steel, 8);
        }
        B.push(); B.translate(0, 57, 0); B.box(11, 3, 11, colArr(track.edge), 4); B.pop();
        B.pop();
      });
      var topY = BASE_ELEV + sp.elev + 52;
      var left = P(sp, -towerLat, 0), right = P(sp, towerLat, 0);
      B.push();
      B.setBasis([sp.x, topY, sp.y], [sp.tx, 0, sp.ty], [0, 1, 0], [sp.nx, 0, sp.ny]);
      B.box(3.2, 4, towerLat * 2 + 8, colArr('#3c4350'), 8);
      B.pop();
      if (atlas) {
        var hgt = 21, y0 = topY - hgt - 1;
        var a = [left[0], y0, left[2]], b = [right[0], y0, right[2]];
        var cTop = [right[0], y0 + hgt, right[2]], dTop = [left[0], y0 + hgt, left[2]];
        B.quadUV(a, b, cTop, dTop, atlas.regions.banner);
        var back = [sp.tx * 1.2, 0, sp.ty * 1.2];
        B.quadUV([b[0] + back[0], b[1], b[2] + back[2]], [a[0] + back[0], a[1], a[2] + back[2]],
                 [dTop[0] + back[0], dTop[1], dTop[2] + back[2]],
                 [cTop[0] + back[0], cTop[1], cTop[2] + back[2]], atlas.regions.banner);
      }
      return { x: sp.x, y: sp.y, elev: sp.elev, tx: sp.tx, ty: sp.ty, nx: sp.nx, ny: sp.ny, topY: topY };
    })();

    // grandstand outside the start straight: steps, crowd, roof, flags
    (function () {
      var sp = pts[6];
      var side = 1;
      var base = P(sp, side * (hw + 105), 0);
      B.push();
      B.setBasis([base[0], -2, base[2]], [sp.tx, 0, sp.ty], [0, 1, 0],
                 [sp.nx * side, 0, sp.ny * side]);
      var concrete = colArr('#cfd6de'), concreteD = colArr('#a9b3bf');
      for (var row = 0; row < 7; row++) {
        B.push(); B.translate(0, 3 + row * 4.4, row * 7.5);
        B.box(210, 5.5, 9, row % 2 ? concrete : concreteD, 0); B.pop();
      }
      var crowdCols = ['#e33f4e', '#f6c453', '#4361ee', '#2d6a4f', '#ff8fa3', '#ffffff', '#7b2cbf', '#48cae4'];
      for (var ci = 0; ci < 260; ci++) {
        var row2 = Math.floor(rng() * 7);
        var cx = -100 + rng() * 200;
        B.push(); B.translate(cx, 8.6 + row2 * 4.4, row2 * 7.5 + (rng() - 0.5) * 4);
        B.box(2.5, 3.6, 2.2, colArr(crowdCols[Math.floor(rng() * crowdCols.length)]), 0);
        B.pop();
        B.push(); B.translate(cx, 11.4 + row2 * 4.4, row2 * 7.5 + (rng() - 0.5) * 4);
        B.sphere(1.25, 7, 5, colArr('#f2c79b'), 0);
        B.pop();
      }
      [-95, -32, 32, 95].forEach(function (px) {
        B.push(); B.translate(px, 26, 52); B.box(2.2, 54, 2.2, colArr('#3c4350'), 8); B.pop();
      });
      B.push(); B.translate(0, 55, 26); B.rotateX(0.30);
      B.box(224, 2.2, 74, colArr(track.edge), 4); B.pop();
      B.push(); B.translate(0, 53.4, 26); B.rotateX(0.30);
      B.box(224, 1.0, 74, colArr('#8a93a3'), 8); B.pop();
      for (var fi = 0; fi < 7; fi++) {
        var fx = -96 + fi * 32;
        B.push(); B.translate(fx, 66, 44); B.box(0.7, 22, 0.7, colArr('#e8edf2'), 8); B.pop();
        var flagCol = colArr(crowdCols[fi % crowdCols.length]);
        B.tri([fx, 76.5, 44], [fx + 11, 74.2, 44], [fx, 71.8, 44], flagCol, 0);
      }
      B.pop();
    })();

    // corner-name signs + tyre stacks on the outside of each bend
    geom.corners.forEach(function (corner, ci) {
      var p = pts[corner.index];
      var ahead = pts[(corner.index + 20) % N];
      var turn = Math.atan2(ahead.y - p.y, ahead.x - p.x) - p.heading;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      var outside = turn > 0 ? -1 : 1;
      var signBase = P(p, outside * (hw + 30), 0);
      B.push();
      // right-handed basis (z = road normal): scaling z by `outside`
      // would flip the determinant and mirror the sign text on one side
      B.setBasis([signBase[0], BASE_ELEV + p.elev - 1, signBase[2]], [p.tx, 0, p.ty], [0, 1, 0],
                 [p.nx, 0, p.ny]);
      [-17, 17].forEach(function (px) {
        B.push(); B.translate(px, 6, 0); B.box(1.5, 13, 1.5, colArr('#5a4632'), 0); B.pop();
      });
      B.push(); B.translate(0, 15.5, -0.6 * outside); B.box(46, 12, 1.1, colArr('#1d3a24'), 0); B.pop();
      if (atlas) {
        // quad on the road-facing side, u0 at the driver's left:
        // outside=+1 road is -z (left = +x), outside=-1 road is +z
        var fz = -1.25 * outside, lx = 22.5 * outside;
        B.quadUV([lx, 9.8, fz], [-lx, 9.8, fz], [-lx, 21.2, fz], [lx, 21.2, fz],
                 atlas.regions.corners[ci]);
      }
      B.pop();
      // tyre stacks guarding the outside of the bend
      [-26, 0, 26].forEach(function (along, si) {
        var tp = pts[((corner.index + along) % N + N) % N];
        var tb = P(tp, outside * (hw + 27), 0);
        var cols = ['#e33f4e', '#f4f6f8', '#4361ee'];
        for (var lvl = 0; lvl < 3; lvl++) {
          B.push(); B.translate(tb[0], BASE_ELEV + tp.elev + 2.4 + lvl * 4.6, tb[2]);
          B.cyl(6.2, 6.2, 4.4, 12, colArr(cols[(lvl + si) % 3]), 0, true, colArr('#26242c'));
          B.pop();
        }
      });
    });

    // billboards around the circuit
    if (atlas) {
      [0.14, 0.30, 0.46, 0.62, 0.78, 0.92].forEach(function (frac, bi) {
        var p = pts[Math.floor(frac * N) % N];
        var side = bi % 2 === 0 ? 1 : -1;
        var base = P(p, side * (hw + 52), 0);
        B.push();
        // right-handed basis, same mirror fix as the corner signs
        B.setBasis([base[0], BASE_ELEV + p.elev - 1, base[2]], [p.tx, 0, p.ty], [0, 1, 0],
                   [p.nx, 0, p.ny]);
        [-24, 24].forEach(function (px) {
          B.push(); B.translate(px, 10, 2 * side); B.box(2, 22, 2, colArr('#3c4350'), 8); B.pop();
        });
        B.push(); B.translate(0, 27, 0.8 * side); B.box(68, 19, 1.4, colArr('#26242c'), 0); B.pop();
        var bz = -0.1 * side, blx = 33 * side;
        B.quadUV([blx, 18, bz], [-blx, 18, bz], [-blx, 36, bz], [blx, 36, bz],
                 atlas.regions.boards[bi % atlas.regions.boards.length]);
        B.pop();
      });
    }

    // ---------- scenery: themed props, trees, mountains ----------
    function farFromRoad(x, y, margin) {
      for (var i = 0; i < N; i += 10) {
        var dx = pts[i].x - x, dy = pts[i].y - y;
        if (dx * dx + dy * dy < margin * margin) return false;
      }
      return true;
    }
    var snowy = weather === 'snow' || track.surface === 'ice';
    function pine(x, y, baseY, s) {
      B.push(); B.translate(x, baseY, y); B.scale(s, s, s);
      B.push(); B.translate(0, 7, 0); B.cyl(1.6, 2.4, 14, 7, colArr('#6b4a2f'), 0, true); B.pop();
      var greens = snowy ? ['#2e5d4f', '#38705e', '#eaf6ff'] : ['#1f5c3a', '#2d7a4a', '#3c9959'];
      [[15, 26, 15], [11.5, 38, 13], [7.5, 49, 11]].forEach(function (cone, i) {
        B.push(); B.translate(0, cone[1], 0);
        B.cyl(0.4, cone[0], cone[2] * 1.7, 9, colArr(greens[i]), 0, false);
        B.pop();
      });
      B.pop();
    }
    function roundTree(x, y, baseY, s) {
      B.push(); B.translate(x, baseY, y); B.scale(s, s, s);
      B.push(); B.translate(0, 9, 0); B.cyl(1.8, 2.8, 18, 7, colArr('#7a5230'), 0, true); B.pop();
      var leaf = ['#3f9142', '#55ab4e', '#6fbf5a', '#2d7a4a'][Math.floor(rng() * 4)];
      if (track.id === 'cherry-orchard') leaf = '#ffb3c6';
      if (track.id === 'sunflower-speedway') leaf = '#80b918';
      [[0, 27, 0, 13], [-8, 21, 3, 9], [8, 22, -3, 9.5], [0, 34, 0, 9]].forEach(function (sph) {
        B.push(); B.translate(sph[0], sph[1], sph[2]); B.scale(1, 0.86, 1);
        B.sphere(sph[3], 10, 7, colArr(leaf, 0.92 + rng() * 0.16), 0);
        B.pop();
      });
      B.pop();
    }
    function palm(x, y, baseY, s) {
      B.push(); B.translate(x, baseY, y); B.scale(s, s, s); B.rotateZ(0.16);
      B.limb([0, 0, 0], [3, 16, 0], 1.9, 1.4, colArr('#9a7b4f'), 0);
      B.limb([3, 16, 0], [7, 30, 0], 1.4, 1.0, colArr('#9a7b4f'), 0);
      for (var f = 0; f < 7; f++) {
        var a = (f / 7) * Math.PI * 2;
        B.push(); B.translate(7, 31, 0); B.rotateY(a); B.rotateZ(-0.85);
        B.push(); B.translate(9, 0, 0); B.scale(1, 0.16, 0.42);
        B.cyl(0.3, 3.2, 19, 6, colArr('#2e9e5b'), 0, false);
        B.pop(); B.pop();
      }
      B.pop();
    }
    function prop(x, y, baseY) {
      var r = rng();
      var surf = track.surface;
      if (surf === 'ice' && r < 0.30) {
        for (var ci = 0; ci < 3; ci++) {
          B.push(); B.translate(x + (rng() - 0.5) * 14, baseY + 7, y + (rng() - 0.5) * 14);
          B.rotateZ((rng() - 0.5) * 0.5);
          B.cyl(0.3, 3.6, 15 + rng() * 12, 6, colArr('#bfe9ff'), 4, false);
          B.pop();
        }
      } else if (surf === 'sand' && r < 0.34) {
        palm(x, y, baseY, 0.9 + rng() * 0.7);
      } else if (surf === 'sand' && r < 0.48) {
        // beach umbrella + gingham blanket
        B.push(); B.translate(x, baseY, y);
        B.push(); B.translate(0, 9, 0); B.cyl(0.5, 0.5, 18, 6, colArr('#e8edf2'), 8, true); B.pop();
        B.push(); B.translate(0, 19, 0); B.cyl(0.4, 15, 6, 10, colArr('#e33f4e'), 6, false); B.pop();
        B.push(); B.translate(8, 0.4, 6); B.box(17, 0.5, 13, colArr('#ffffff'), 6); B.pop();
        B.pop();
      } else if ((surf === 'mud' || surf === 'grass') && r < 0.26) {
        B.push(); B.translate(x, baseY + 5, y); B.rotateY(rng() * 3); B.rotateX(Math.PI / 2);
        B.cyl(5.4, 5.4, 9, 12, colArr('#e3c878'), 0, true, colArr('#cda856'));
        B.pop();
      } else if (r < 0.58) {
        pine(x, y, baseY, 0.8 + rng() * 0.9);
      } else if (r < 0.88) {
        roundTree(x, y, baseY, 0.8 + rng() * 0.8);
      } else {
        B.push(); B.translate(x, baseY + 3, y); B.scale(1.3, 0.7, 1);
        B.sphere(6 + rng() * 6, 9, 6, colArr('#8d97a5', 0.9 + rng() * 0.2), 0);
        B.pop();
      }
    }
    var placed = 0;
    for (var attempt = 0; attempt < 520 && placed < 190; attempt++) {
      var idx = Math.floor(rng() * N);
      var p = pts[idx];
      var side = rng() < 0.5 ? -1 : 1;
      var dist = hw + 42 + rng() * 300;
      var x = p.x + p.nx * side * dist, y = p.y + p.ny * side * dist;
      if (!farFromRoad(x, y, hw + 34)) continue;
      prop(x, y, Math.min(p.elev, 6) - 2);
      placed++;
    }
    // flower / sparkle dots near the kerbs
    var flowerCols = ['#ff5d73', '#ffd60a', '#ffffff', '#ff8fab', '#b8c0ff'];
    for (var fi2 = 0; fi2 < 150; fi2++) {
      var fp = pts[Math.floor(rng() * N)];
      var fside = rng() < 0.5 ? -1 : 1;
      var fdist = hw + 26 + rng() * 26;
      var fx2 = fp.x + fp.nx * fside * fdist, fy2 = fp.y + fp.ny * fside * fdist;
      if (!farFromRoad(fx2, fy2, hw + 13)) continue;
      B.push(); B.translate(fx2, BASE_ELEV + fp.elev + 0.9, fy2);
      B.sphere(0.85, 6, 5, colArr(flowerCols[Math.floor(rng() * flowerCols.length)]), 0);
      B.pop();
    }
    // lamp posts (always built; they glow at dusk and in rain)
    var lampGlow = weather === 'dusk' || weather === 'rain';
    for (var li = 0; li < N; li += 40) {
      var lp = pts[li], lside = (li / 40) % 2 === 0 ? 1 : -1;
      var lb = P(lp, lside * (hw + 27), 0);
      B.push();
      B.setBasis([lb[0], BASE_ELEV + lp.elev - 1, lb[2]], [lp.tx, 0, lp.ty], [0, 1, 0],
                 [lp.nx * lside, 0, lp.ny * lside]);
      B.push(); B.translate(0, 15, 0); B.box(1.3, 31, 1.3, colArr('#3c4350'), 8); B.pop();
      B.limb([0, 30, 0], [0, 32.5, -7], 0.6, 0.6, colArr('#3c4350'), 8);
      B.push(); B.translate(0, 32, -8);
      B.sphere(2.1, 10, 7, lampGlow ? colArr('#ffe9a8') : colArr('#dfe8f2'), lampGlow ? 5 : 4);
      B.pop();
      B.pop();
    }
    // distant hills + mountain ring with snow caps
    for (var mi = 0; mi < 30; mi++) {
      var ma = (mi / 30) * Math.PI * 2 + rng() * 0.12;
      var mr = 1750 + rng() * 750;
      var mx = Math.cos(ma) * mr, mz = Math.sin(ma) * mr;
      var mh = 240 + rng() * 340, mw = 420 + rng() * 380;
      var mcol = G.mixHex(track.ground, '#6b7c8c', 0.55 + rng() * 0.3);
      B.push(); B.translate(mx, -6, mz);
      B.cyl(mw * 0.10, mw, mh, 8, [mcol[0], mcol[1], mcol[2], 1], 0, false);
      B.push(); B.translate(0, mh * 0.36, 0);
      B.cyl(mw * 0.045, mw * 0.30, mh * 0.30, 8, colArr('#f4f9ff'), 0, false);
      B.pop(); B.pop();
    }
    for (var hi = 0; hi < 18; hi++) {
      var ha = (hi / 18) * Math.PI * 2 + 0.2 + rng() * 0.15;
      var hr = 1450 + rng() * 300;
      B.push(); B.translate(Math.cos(ha) * hr, -30, Math.sin(ha) * hr); B.scale(1, 0.42, 1);
      var hillCol = G.mixHex(track.groundAlt, '#9fc6d8', 0.38);
      B.sphere(260 + rng() * 200, 10, 6, [hillCol[0], hillCol[1], hillCol[2], 1], 2);
      B.pop();
    }

    // sky dome with vertical gradient + sun disc (unlit, unfogged)
    var sky = new Builder(8192);
    (function () {
      var seg = 28, rings = 10, R = 3800;
      var top = G.hexRGB(pal.skyTop), hor = G.hexRGB(pal.skyHor);
      var trackSky = G.hexRGB(track.sky);
      hor = [lerp(hor[0], trackSky[0], 0.35), lerp(hor[1], trackSky[1], 0.35), lerp(hor[2], trackSky[2], 0.35)];
      for (var j = 0; j < rings; j++) {
        var phi0 = (j / rings) * Math.PI * 0.55;
        var phi1 = ((j + 1) / rings) * Math.PI * 0.55;
        for (var i = 0; i < seg; i++) {
          var t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
          var corners = [[phi0, t0], [phi0, t1], [phi1, t1], [phi1, t0]].map(function (pt) {
            var sp2 = Math.sin(pt[0]);
            var mixT = clamp(1 - pt[0] / (Math.PI * 0.5), 0, 1);
            mixT = Math.pow(mixT, 1.6);
            return {
              p: [R * sp2 * Math.cos(pt[1]), R * Math.cos(pt[0]) - 120, R * sp2 * Math.sin(pt[1])],
              c: [lerp(hor[0], top[0], mixT), lerp(hor[1], top[1], mixT), lerp(hor[2], top[2], mixT), 1],
            };
          });
          [0, 1, 2, 0, 2, 3].forEach(function (k) {
            var cn = corners[k];
            sky.vert(cn.p[0], cn.p[1], cn.p[2], 0, 1, 0, cn.c, -1, -1, 9);
          });
        }
      }
      // sun: bright disc + halo, low and orange at dusk
      var sd = pal.sun, sl = Math.hypot(sd[0], sd[1], sd[2]);
      var sunPos = [sd[0] / sl * 3400, sd[1] / sl * 3400, sd[2] / sl * 3400];
      var right = [ -sd[2] / sl, 0, sd[0] / sl ];
      var upv = [right[1] * sd[2] / sl - right[2] * sd[1] / sl,
                 right[2] * sd[0] / sl - right[0] * sd[2] / sl,
                 right[0] * sd[1] / sl - right[1] * sd[0] / sl];
      [[420, weather === 'dusk' ? [1, 0.55, 0.25, 0.35] : [1, 0.95, 0.75, 0.30]],
       [190, weather === 'dusk' ? [1, 0.62, 0.30, 1] : [1, 0.98, 0.88, 1]]].forEach(function (disc) {
        var s = disc[0];
        sky.quad(
          [sunPos[0] - right[0] * s - upv[0] * s, sunPos[1] - right[1] * s - upv[1] * s, sunPos[2] - right[2] * s - upv[2] * s],
          [sunPos[0] + right[0] * s - upv[0] * s, sunPos[1] + right[1] * s - upv[1] * s, sunPos[2] + right[2] * s - upv[2] * s],
          [sunPos[0] + right[0] * s + upv[0] * s, sunPos[1] + right[1] * s + upv[1] * s, sunPos[2] + right[2] * s + upv[2] * s],
          [sunPos[0] - right[0] * s + upv[0] * s, sunPos[1] - right[1] * s + upv[1] * s, sunPos[2] - right[2] * s + upv[2] * s],
          disc[1], 9);
      });
    })();

    return { builder: B, sky: sky, atlas: atlas, gantry: gantry, palette: pal,
             vertexCount: B.n, skyCount: sky.n };
  }


  // ---------- WebGL plumbing ----------
  var VERT = [
    'attribute vec3 aPos; attribute vec3 aNorm; attribute vec4 aCol;',
    'attribute vec2 aUv; attribute float aPat;',
    'uniform mat4 uMVP;',
    'varying vec3 vNorm; varying vec4 vCol; varying vec2 vUv;',
    'varying float vPat; varying vec3 vWorld;',
    'void main() {',
    '  vNorm = aNorm; vCol = aCol; vUv = aUv; vPat = aPat; vWorld = aPos;',
    '  gl_Position = uMVP * vec4(aPos, 1.0);',
    '}',
  ].join('\n');
  var FRAG = [
    'precision mediump float;',
    'varying vec3 vNorm; varying vec4 vCol; varying vec2 vUv;',
    'varying float vPat; varying vec3 vWorld;',
    'uniform sampler2D uTex; uniform vec3 uSunDir; uniform vec3 uSunCol;',
    'uniform float uAmb; uniform vec3 uFogCol; uniform float uFogNear;',
    'uniform float uFogFar; uniform vec3 uCamPos; uniform float uTime;',
    'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
    'void main() {',
    '  vec3 base = vCol.rgb;',
    '  if (vUv.x >= 0.0 && vPat < 9.5) base *= texture2D(uTex, vUv).rgb;',
    '  float pat = vPat;',
    '  if (pat > 0.5 && pat < 1.5) {',                       // asphalt speckle
    '    float n = hash(floor(vWorld.xz * 1.9));',
    '    base *= 0.86 + n * 0.30;',
    '  } else if (pat > 1.5 && pat < 2.5) {',                // mown grass stripes
    '    float stripe = mod(floor((vWorld.x + vWorld.z) / 95.0), 2.0);',
    '    float n = hash(floor(vWorld.xz * 0.55));',
    '    base *= (stripe < 1.0 ? 0.93 : 1.06) * (0.94 + n * 0.12);',
    '  } else if (pat > 5.5 && pat < 6.5) {',                // gingham cloth
    '    vec2 g = mod(floor(vWorld.xz / 7.0), 2.0);',
    '    base = mix(base, vec3(1.0), (g.x + g.y) * 0.22);',
    '  }',
    '  vec3 nrm = normalize(vNorm);',
    '  vec3 viewDir = normalize(uCamPos - vWorld);',
    '  if (dot(nrm, viewDir) < 0.0) nrm = -nrm;',
    '  vec3 col;',
    '  if (pat > 8.5) { col = base; }',                      // sky / sun
    '  else if (pat > 4.5 && pat < 5.5) { col = base * 1.25; }',  // emissive
    '  else {',
    '    float diff = max(dot(nrm, uSunDir), 0.0);',
    '    float hemi = 0.5 + 0.5 * nrm.y;',
    '    vec3 light = vec3(uAmb * (0.75 + 0.45 * hemi)) + uSunCol * diff * 0.88;',
    '    col = base * light;',
    '    float specAmt = (pat > 3.5 && pat < 4.5) ? 0.60 : (pat > 7.5 && pat < 8.5) ? 0.38 : 0.06;',
    '    vec3 hv = normalize(uSunDir + viewDir);',
    '    col += uSunCol * pow(max(dot(nrm, hv), 0.0), 44.0) * specAmt;',
    '    if (pat > 6.5 && pat < 7.5) {',                     // water sparkle
    '      float sp = hash(floor(vWorld.xz * 0.8) + floor(uTime * 2.0));',
    '      col += vec3(0.5, 0.65, 0.75) * step(0.93, sp) * 0.7;',
    '    }',
    '  }',
    '  float alpha = vCol.a;',
    '  if (pat > 9.5) {',
    '    float d = length(vUv - vec2(0.5)) * 2.0;',
    '    alpha *= 1.0 - smoothstep(0.12, 1.0, d);',
    '    col = base * 1.25;',
    '  } else if (pat < 8.5) {',
    '    float dist = length(uCamPos - vWorld);',
    '    float f = smoothstep(uFogNear, uFogFar, dist);',
    '    col = mix(col, uFogCol, f);',
    '  }',
    '  gl_FragColor = vec4(col, alpha);',
    '}',
  ].join('\n');

  function matPerspective(fovDeg, aspect, near, far) {
    var f = 1 / Math.tan(fovDeg * Math.PI / 360);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0,
            0, 0, (far + near) / (near - far), -1,
            0, 0, 2 * far * near / (near - far), 0];
  }
  function matLookAt(eye, center, up) {
    var zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
    var zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
    var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    var xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
    var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
            -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
            -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
            -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1];
  }
  function matMul(a, b) {
    var out = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      var s = 0;
      for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = s;
    }
    return out;
  }

  var R = null;
  function ensureState() {
    if (!R) {
      R = { gl: null, prog: null, loc: null, sceneCache: {}, demo: null,
            particles: new TP.Particles(), time: 0, lastNow: 0,
            dynO: new Builder(131072), dynT: new Builder(32768), dynA: new Builder(32768),
            bufO: null, bufT: null, bufA: null,
            camHeading: null, camPos: null, fov: 63, shake: 0,
            elevSmooth: {}, prevSpeed: {}, spawnAcc: 0, drops: null, clouds: null };
    }
    return R;
  }
  function initGL(canvas) {
    ensureState();
    if (R.gl) return R;
    var gl = canvas.getContext('webgl', { antialias: true, alpha: false }) ||
             canvas.getContext('experimental-webgl');
    if (!gl) return null;
    function shader(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        if (typeof console !== 'undefined') console.warn('shader:', gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    }
    var vs = shader(gl.VERTEX_SHADER, VERT), fs = shader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    var loc = {};
    ['aPos', 'aNorm', 'aCol', 'aUv', 'aPat'].forEach(function (n) { loc[n] = gl.getAttribLocation(prog, n); });
    ['uMVP', 'uTex', 'uSunDir', 'uSunCol', 'uAmb', 'uFogCol', 'uFogNear', 'uFogFar', 'uCamPos', 'uTime']
      .forEach(function (n) { loc[n] = gl.getUniformLocation(prog, n); });
    R.gl = gl; R.prog = prog; R.loc = loc;
    R.bufO = gl.createBuffer(); R.bufT = gl.createBuffer(); R.bufA = gl.createBuffer();
    return R;
  }
  function uploadStatic(builder) {
    var gl = R.gl, buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, builder.a.subarray(0, builder.n * G.STRIDE), gl.STATIC_DRAW);
    return { buf: buf, count: builder.n };
  }
  function getSceneData(race) {
    var key = race.track.id + '|' + (race.reversed ? 'r' : 'f') + '|' + race.weather;
    if (!R.sceneCache[key]) {
      R.sceneCache[key] = { data: buildTrackScene(race), tex: null, sky: null, main: null };
      var keys = Object.keys(R.sceneCache);
      if (keys.length > 3) {
        var old = R.sceneCache[keys[0]];
        if (R.gl && old.sky) {
          R.gl.deleteBuffer(old.sky.buf); R.gl.deleteBuffer(old.main.buf);
          if (old.tex) R.gl.deleteTexture(old.tex);
        }
        delete R.sceneCache[keys[0]];
      }
    }
    return R.sceneCache[key];
  }
  function getScene(race) {
    var scene = getSceneData(race);
    if (scene.main) return scene;
    var data = scene.data;
    var gl = R.gl;
    var tex = null;
    if (data.atlas) {
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data.atlas.canvas);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    scene.tex = tex;
    scene.sky = uploadStatic(data.sky);
    scene.main = uploadStatic(data.builder);
    return scene;
  }
  function drawBuffer(buf, count, dynamicBuilder) {
    var gl = R.gl, loc = R.loc;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    if (dynamicBuilder) {
      gl.bufferData(gl.ARRAY_BUFFER,
                    dynamicBuilder.a.subarray(0, dynamicBuilder.n * G.STRIDE), gl.DYNAMIC_DRAW);
      count = dynamicBuilder.n;
    }
    if (!count) return;
    var stride = G.STRIDE * 4;
    gl.enableVertexAttribArray(loc.aPos);
    gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc.aNorm);
    gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc.aCol);
    gl.vertexAttribPointer(loc.aCol, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(loc.aUv);
    gl.vertexAttribPointer(loc.aUv, 2, gl.FLOAT, false, stride, 40);
    gl.enableVertexAttribArray(loc.aPat);
    gl.vertexAttribPointer(loc.aPat, 1, gl.FLOAT, false, stride, 48);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }

  // ---------- demo races behind menus ----------
  function getDemo(key, trackId, weather, reversed, racerIdxs, playerBuild) {
    if (R.demo && R.demo.key === key) return R.demo.race;
    var field = racerIdxs.map(function (ri, i) {
      var isPlayer = i === racerIdxs.length - 1;
      return { racerId: TP.RACERS[ri].id, isPlayer: isPlayer,
               modelId: isPlayer && playerBuild ? playerBuild.modelId : TP.MODELS[ri].id,
               diy: isPlayer && playerBuild ? playerBuild.diy
                    : Object.assign({}, TP.DEFAULT_DIY, { number: ri + 1 }),
               parts: isPlayer && playerBuild && playerBuild.parts ? playerBuild.parts
                    : { engine: 'eng-espresso', tyres: 'tyr-pretzel', basket: 'bsk-cooler', spoiler: 'spl-kite' } };
    });
    var race = TP.createRace({ trackId: trackId, weather: weather, reversed: reversed,
                               seed: 4242, field: field, countdown: 0 });
    race.state = 'racing';
    race.karts.forEach(function (k, i) { k.basket = i % 3 === 0 ? ['cake', 'chili'] : i % 3 === 1 ? ['star'] : []; });
    R.demo = { key: key, race: race };
    return race;
  }
  function stepDemo(race, dt) {
    var steps = Math.min(4, Math.max(1, Math.round(dt * 60)));
    for (var i = 0; i < steps; i++) {
      var events = TP.stepRace(race, null, 1 / 60);
      processEvents(events, race, false);
    }
    if (race.state === 'finished') { R.demo = null; }
  }

  // ---------- effects from race events ----------
  function kartElev(race, kart) {
    var base = elevAt(race.geom, kart.index);
    var p = race.geom.points[kart.index];
    var lateral = Math.abs((kart.x - p.x) * p.nx + (kart.y - p.y) * p.ny);
    if (lateral > race.geom.halfWidth) {
      base -= Math.min(base + 2, (lateral - race.geom.halfWidth) * 0.10);
    }
    var key = race.seed + ':' + kart.slot;
    var prev = R.elevSmooth[key];
    var smoothed = prev == null ? base : lerp(prev, base, 0.35);
    R.elevSmooth[key] = smoothed;
    return smoothed;
  }
  function processEvents(events, race, isReal) {
    if (!events || !events.length) return;
    events.forEach(function (e) {
      var kart = race.karts[e.kart];
      if (!kart) return;
      var x = kart.x, z = kart.y, y = elevAt(race.geom, kart.index) + 10;
      var P = R.particles;
      if (e.type === 'pickup') {
        P.burst(x, y, z, [1, 0.85, 0.25], 22, 42, 0.7, 2.2, { grav: -10 });
      } else if (e.type === 'use' || e.type === 'eat') {
        var item = TP.itemById(e.item);
        var c = G.hexRGB(item.color);
        P.burst(x, y + 4, z, c, 18, 38, 0.6, 2.4, { grav: -14 });
      } else if (e.type === 'hit') {
        P.burst(x, y + 2, z, [1, 0.45, 0.15], 30, 65, 0.8, 2.8, { grav: -40 });
        P.burst(x, y + 2, z, [1, 0.85, 0.3], 18, 48, 0.6, 2.2, { grav: -30 });
        if (isReal && kart.isPlayer) R.shake = Math.max(R.shake, 2.6);
      } else if (e.type === 'blocked') {
        P.burst(x, y + 4, z, [0.5, 0.9, 1], 26, 55, 0.7, 2.4, { grav: -8 });
      } else if (e.type === 'bump' || e.type === 'wall') {
        // sparks at the actual contact point, scaled by impact strength
        var cx = e.x != null ? e.x : x, cz = e.y != null ? e.y : z;
        var power = clamp((e.strength || 60) / 160, 0.25, 1.6);
        P.burst(cx, y - 3, cz, [1, 0.82, 0.35], Math.round(16 * power + 6),
                42 + 38 * power, 0.5, 2.0, { grav: -70 });
        P.burst(cx, y - 2, cz, [0.92, 0.93, 0.96], Math.round(8 * power + 3),
                26 + 20 * power, 0.65, 2.6, { grav: 8 });
        var other = e.other != null ? race.karts[e.other] : null;
        if (isReal && (kart.isPlayer || (other && other.isPlayer))) {
          R.shake = Math.max(R.shake, 0.8 + 1.9 * power);
        }
      } else if (e.type === 'driftBoost') {
        var col = e.charge > 1.4 ? [1, 0.84, 0.1] : [0.3, 0.75, 1];
        P.burst(x, y - 4, z, col, 26, 52, 0.7, 2.6,
                { vx: -Math.cos(kart.heading) * 60, vz: -Math.sin(kart.heading) * 60, grav: -6 });
        if (isReal && kart.isPlayer) R.shake = Math.max(R.shake, 0.7);
      } else if (e.type === 'slipstream') {
        P.burst(x, y, z, [0.85, 0.95, 1], 24, 30, 0.8, 2.0,
                { vx: Math.cos(kart.heading) * 90, vz: Math.sin(kart.heading) * 90, grav: 0 });
      } else if (e.type === 'finish') {
        var cols = [[1, 0.3, 0.4], [1, 0.85, 0.2], [0.3, 0.8, 0.5], [0.35, 0.6, 1], [0.8, 0.45, 1]];
        cols.forEach(function (c) {
          P.burst(x, y + 16, z, c, 26, 78, 1.6, 2.6, { grav: -55, up: 1.6 });
        });
      }
    });
  }
  function continuousFx(race, dt) {
    R.spawnAcc += dt;
    var P = R.particles;
    while (R.spawnAcc > 1 / 70) {
      R.spawnAcc -= 1 / 70;
      race.karts.forEach(function (kart) {
        var elev = elevAt(race.geom, kart.index);
        var fx = Math.cos(kart.heading), fz = Math.sin(kart.heading);
        var lx = -fz, lz = fx;
        if (kart.drifting && Math.abs(kart.speed) > 120) {
          [-1, 1].forEach(function (side) {
            var wx = kart.x - fx * 13 + lx * side * 11.5;
            var wz = kart.y - fz * 13 + lz * side * 11.5;
            P.spawn({ x: wx, y: elev + 2.5, z: wz,
                      vx: -fx * 26 + (Math.random() - 0.5) * 22, vy: 13 + Math.random() * 12,
                      vz: -fz * 26 + (Math.random() - 0.5) * 22,
                      life: 0.85, maxLife: 0.85, size: 2.6, grow: 6,
                      color: [0.82, 0.84, 0.88], alpha: 0.17, grav: 6, drag: 1.6, additive: false });
            var tier = kart.driftCharge > 1.4 ? [1, 0.84, 0.1]
                     : kart.driftCharge > 0.45 ? [0.3, 0.75, 1] : [0.9, 0.95, 1];
            P.spawn({ x: wx, y: elev + 2, z: wz,
                      vx: -fx * 70 + (Math.random() - 0.5) * 55, vy: 22 + Math.random() * 30,
                      vz: -fz * 70 + (Math.random() - 0.5) * 55,
                      life: 0.42, maxLife: 0.42, size: 1.7, grow: -1.5,
                      color: tier, alpha: 0.95, grav: -85, drag: 0.4, additive: true });
          });
        }
        if (kart.boostTimer > 0) {
          [-1, 1].forEach(function (side) {
            P.spawn({ x: kart.x - fx * 24 + lx * side * 4.25, y: elev + 8.7,
                      z: kart.y - fz * 24 + lz * side * 4.25,
                      vx: -fx * 150 + (Math.random() - 0.5) * 26, vy: (Math.random() - 0.5) * 16,
                      vz: -fz * 150 + (Math.random() - 0.5) * 26,
                      life: 0.38, maxLife: 0.38, size: 2.3, grow: -3.6,
                      color: Math.random() < 0.6 ? [0.3, 0.65, 1] : [1, 0.55, 0.15],
                      alpha: 0.55, grav: 0, drag: 1.2, additive: true });
          });
        }
        if ((kart.offAmount || 0) > 0.25 && Math.abs(kart.speed) > 110) {
          var dustCol = race.track.surface === 'ice' ? [0.92, 0.96, 1]
                      : race.track.surface === 'sand' ? [0.92, 0.80, 0.55] : [0.62, 0.55, 0.42];
          P.spawn({ x: kart.x - fx * 12, y: elev + 2, z: kart.y - fz * 12,
                    vx: -fx * 34 + (Math.random() - 0.5) * 30, vy: 16 + Math.random() * 18,
                    vz: -fz * 34 + (Math.random() - 0.5) * 30,
                    life: 0.8, maxLife: 0.8, size: 3.6, grow: 8,
                    color: dustCol, alpha: 0.36, grav: -12, drag: 1.4, additive: false });
        }
        if (kart.stormTimer > 0) {
          P.spawn({ x: kart.x + (Math.random() - 0.5) * 26, y: elev + 30,
                    z: kart.y + (Math.random() - 0.5) * 26,
                    vx: 0, vy: -150, vz: 0, life: 0.22, maxLife: 0.22, size: 1.1, grow: 0,
                    color: [0.6, 0.8, 1], alpha: 0.75, grav: 0, drag: 0, additive: false });
        }
        if (kart.slipActive) {
          P.spawn({ x: kart.x + fx * 22 + lx * (Math.random() - 0.5) * 20, y: elev + 9,
                    z: kart.y + fz * 22 + lz * (Math.random() - 0.5) * 20,
                    vx: -fx * 190, vy: 0, vz: -fz * 190,
                    life: 0.30, maxLife: 0.30, size: 1.5, grow: 0,
                    color: [0.9, 0.97, 1], alpha: 0.8, grav: 0, drag: 0, additive: true });
        }
      });
      race.projectiles.forEach(function (pr) {
        var item = TP.itemById(pr.kind);
        P.spawn({ x: pr.x, y: elevAtXY(race.geom, pr.x, pr.y) + 9, z: pr.y,
                  vx: (Math.random() - 0.5) * 14, vy: 8, vz: (Math.random() - 0.5) * 14,
                  life: 0.4, maxLife: 0.4, size: 2.2, grow: -2.4,
                  color: G.hexRGB(item.color), alpha: 0.8, grav: -6, drag: 0.8, additive: true });
      });
    }
  }

  // ---------- dynamic scene ----------
  function buildDynamic(race, scene, app, cam, dt, mode) {
    var B = R.dynO, T = R.dynT, A = R.dynA;
    B.reset(); T.reset(); A.reset();
    var geom = race.geom, time = R.time;
    var atlas = scene.data.atlas;

    // drifting clouds
    if (!R.clouds) {
      R.clouds = [];
      var crng = TP.makeRng(98765);
      for (var ci = 0; ci < 16; ci++) {
        R.clouds.push({ a: crng() * Math.PI * 2, r: 850 + crng() * 1100,
                        y: 300 + crng() * 190, s: 60 + crng() * 95, v: 0.004 + crng() * 0.006 });
      }
    }
    var cloudTop = race.weather === 'rain' ? [0.62, 0.67, 0.75, 0.94]
                 : race.weather === 'dusk' ? [1.0, 0.74, 0.68, 0.92] : [1, 1, 1, 0.94];
    var cloudBase = race.weather === 'rain' ? [0.47, 0.52, 0.61, 0.94]
                  : race.weather === 'dusk' ? [0.90, 0.58, 0.60, 0.92] : [0.86, 0.91, 0.97, 0.94];
    R.clouds.forEach(function (cloud) {
      cloud.a += cloud.v * dt;
      var cx = Math.cos(cloud.a) * cloud.r, cz = Math.sin(cloud.a) * cloud.r;
      // layered puffs: shaded base row, bright domes on top — real
      // volume with lit (pattern 0) shading, not flat emissive discs
      [[-0.85, -0.16, 0.15, 0.62, 0], [-0.30, -0.20, -0.25, 0.72, 0],
       [0.35, -0.18, 0.20, 0.70, 0], [0.90, -0.14, -0.10, 0.58, 0],
       [-0.55, 0.16, 0, 0.66, 1], [0.05, 0.34, -0.08, 0.78, 1],
       [0.62, 0.14, 0.08, 0.60, 1], [0.02, 0.62, 0, 0.48, 1]]
        .forEach(function (s) {
          T.push(); T.translate(cx + s[0] * cloud.s, cloud.y + s[1] * cloud.s, cz + s[2] * cloud.s);
          T.scale(1.18, 0.72, 1);
          // pattern 9 = unlit: volume comes from the layered puffs
          // and the two tones, lit shading turned them into grey rocks
          T.sphere(cloud.s * s[3], 10, 7, s[4] ? cloudTop : cloudBase, 9);
          T.pop();
        });
    });

    // start lights under the gantry beam
    var gantry = scene.data.gantry;
    var lightState = race.state === 'countdown' ? Math.ceil(race.countdown - 0.2)
                   : (race.time < 1.1 ? 0 : -1);
    for (var li2 = 0; li2 < 5; li2++) {
      var lat = -17 + li2 * 8.5;
      var lx = gantry.x - gantry.tx * 5 + gantry.nx * lat;
      var lz = gantry.y - gantry.ty * 5 + gantry.ny * lat;
      var on = lightState > 0 ? li2 < 6 - lightState * 2 : lightState === 0;
      var col = lightState === 0 ? colArr('#2ee66b') : on ? colArr('#ff2e3e') : colArr('#3a3f4a');
      B.push(); B.translate(lx, gantry.topY - 26, lz);
      B.sphere(2.7, 12, 9, col, on || lightState === 0 ? 5 : 4);
      B.pop();
      if (on || lightState === 0) {
        A.push(); A.translate(lx, gantry.topY - 26, lz);
        A.sphere(4.6, 10, 7, lightState === 0 ? [0.2, 1, 0.45, 0.30] : [1, 0.2, 0.25, 0.30], 5);
        A.pop();
      }
    }
    B.push();
    B.setBasis([gantry.x - gantry.tx * 5, gantry.topY - 26, gantry.y - gantry.ty * 5],
               [gantry.tx, 0, gantry.ty], [0, 1, 0], [gantry.nx, 0, gantry.ny]);
    B.box(2.2, 8.5, 52, colArr('#26242c'), 8);
    B.pop();

    // item boxes: spinning gingham gift cubes with a halo
    race.boxes.forEach(function (box) {
      if (box.timer > 0) return;
      var elev = elevAt(geom, box.index);
      var bob = Math.sin(time * 2.6 + box.spin) * 2.2;
      B.push();
      B.translate(box.x, elev + 12 + bob, box.y);
      B.rotateY(time * 1.9 + box.spin);
      B.rotateX(0.35);
      if (atlas) {
        var s = 6.2, uv = atlas.regions.itemBox;
        B.quadUV([-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s], uv);
        B.quadUV([s, -s, -s], [-s, -s, -s], [-s, s, -s], [s, s, -s], uv);
        B.quadUV([s, -s, s], [s, -s, -s], [s, s, -s], [s, s, s], uv);
        B.quadUV([-s, -s, -s], [-s, -s, s], [-s, s, s], [-s, s, -s], uv);
        B.quadUV([-s, s, s], [s, s, s], [s, s, -s], [-s, s, -s], uv);
        B.quadUV([-s, -s, -s], [s, -s, -s], [s, -s, s], [-s, -s, s], uv);
      } else {
        B.box(12.4, 12.4, 12.4, colArr('#e33f4e'), 6);
      }
      B.pop();
      A.push(); A.translate(box.x, elev + 12 + bob, box.y);
      A.sphere(10.5 + Math.sin(time * 4 + box.spin) * 1.4, 12, 8, [1, 0.75, 0.3, 0.13], 5);
      A.pop();
    });
    // hazards: banana peel / jam slick
    race.hazards.forEach(function (hz) {
      var elev = elevAtXY(geom, hz.x, hz.y);
      if (hz.kind === 'jam') {
        T.push(); T.translate(hz.x, elev + 0.7, hz.y); T.scale(1, 1, 0.78);
        T.disc(hz.radius, 18, [0.78, 0.10, 0.29, 0.82], 4);
        T.pop();
        T.push(); T.translate(hz.x - 6, elev + 1.0, hz.y - 4); T.scale(1, 1, 0.6);
        T.disc(9, 12, [1, 0.75, 0.85, 0.5], 4);
        T.pop();
      } else {
        B.push(); B.translate(hz.x, elev + 1.2, hz.y); B.rotateY(hz.x * 0.1);
        for (var peel = 0; peel < 4; peel++) {
          var a = peel * Math.PI / 2 + 0.5;
          B.limb([0, 1.5, 0], [Math.cos(a) * 10, 4.5, Math.sin(a) * 10], 2.0, 0.7,
                 colArr('#ffd60a'), 4);
        }
        B.push(); B.translate(0, 2.6, 0); B.sphere(2.6, 9, 7, colArr('#f4a259'), 4); B.pop();
        B.pop();
      }
    });
    // projectiles: tomato / custard pie in flight
    race.projectiles.forEach(function (pr) {
      var elev = elevAtXY(geom, pr.x, pr.y) + 9;
      B.push(); B.translate(pr.x, elev, pr.y);
      B.rotateY(Math.atan2(pr.vy, pr.vx));
      if (pr.kind === 'pie') {
        B.push(); B.rotateX(Math.PI / 2);
        B.cyl(7.5, 6, 3.4, 14, colArr('#e8b96a'), 0, true);
        B.pop();
        B.push(); B.translate(0, 2.4, 0); B.scale(1, 0.55, 1);
        B.sphere(5.6, 12, 8, colArr('#fff7e0'), 4); B.pop();
        B.push(); B.translate(0, 5, 0); B.sphere(1.9, 9, 7, colArr('#d90429'), 4); B.pop();
      } else {
        B.sphere(6.2, 14, 10, colArr('#d90429'), 4);
        B.push(); B.translate(0, 5.6, 0); B.cyl(0.4, 2.6, 3.4, 8, colArr('#2d7a4a'), 0, false); B.pop();
      }
      B.pop();
    });
    // garage podium under the featured kart
    if (mode === 'garage' && cam.podium) {
      B.push(); B.translate(cam.podium[0], cam.podium[1] - 1.2, cam.podium[2]);
      B.cyl(34, 38, 3.2, 28, colArr('#26242c'), 4, true, colArr('#3c4350'));
      B.pop();
      A.push(); A.translate(cam.podium[0], cam.podium[1] + 0.6, cam.podium[2]);
      A.rotateX(0); A.torus(35, 0.8, 40, 6, [1, 0.84, 0.2, 0.65], 5);
      A.pop();
    }
    // karts
    race.karts.forEach(function (kart) {
      var elev = kartElev(race, kart);
      var velHeading = Math.hypot(kart.vx, kart.vy) > 24 ? Math.atan2(kart.vy, kart.vx) : kart.heading;
      var slip = TP.angleWrap(velHeading - kart.heading);
      var visualHeading = kart.heading + clamp(slip, -0.55, 0.55) * (0.28 + 0.47 * (kart.driftBlend || 0));
      if (mode === 'garage' && kart.isPlayer) visualHeading = kart.heading;
      var prevSpeed = R.prevSpeed[race.seed + ':' + kart.slot] || 0;
      var rawAccel = clamp((kart.speed - prevSpeed) / Math.max(dt, 0.001) / 260, -1, 1);
      kart.accelVis += (rawAccel - (kart.accelVis || 0)) * Math.min(1, dt * 7);
      R.prevSpeed[race.seed + ':' + kart.slot] = kart.speed;
      TP.drawKart3D(B, T, A, kart, {
        time: time, elev: elev, heading: visualHeading, weather: race.weather,
        plateUV: atlas ? atlas.regions.plates[(TP.normalizeDiy(kart.diy).number - 1) % 16] : null,
      });
    });
    // time-trial ghost: translucent kart replaying the recorded best lap
    if (race.modeState && race.modeState.ghostPose) {
      var gp = race.modeState.ghostPose;
      var gElev = elevAtXY(geom, gp.x, gp.y);
      var gh = gp.heading;
      T.push();
      T.setBasis([gp.x, gElev, gp.y], [Math.cos(gh), 0, Math.sin(gh)], [0, 1, 0],
                 [-Math.sin(gh), 0, Math.cos(gh)]);
      var ghostCol = [0.45, 0.90, 1.0, 0.34], ghostDark = [0.20, 0.60, 0.85, 0.40];
      T.push(); T.translate(2, 6.5, 0); T.wedge(30, 6.5, 17, 3.2, ghostCol, 5); T.pop();
      T.push(); T.translate(-6, 11, 0); T.scale(1.15, 0.9, 1);
      T.sphere(6.4, 12, 8, ghostDark, 5); T.pop();               // driver dome
      T.push(); T.translate(-19, 12.5, 0); T.box(6, 6, 13, ghostDark, 5); T.pop(); // basket
      [[12.5, 5.3, 11.3], [12.5, 5.3, -11.3], [-12.8, 6.4, 11.6], [-12.8, 6.4, -11.6]]
        .forEach(function (w) {
          T.push(); T.translate(w[0], w[1], w[2]); T.rotateX(Math.PI / 2);
          T.torus(w[1] - 1.2, 1.7, 16, 6, ghostCol, 5); T.pop();
        });
      T.push(); T.translate(0, 1.2, 0); T.rotateX(0);
      T.torus(17, 0.7, 28, 5, [0.45, 0.90, 1.0, 0.55], 5); T.pop(); // ground ring
      T.pop();
    }
    // particles + weather
    R.particles.update(dt);
    var fwd = [cam.look[0] - cam.pos[0], cam.look[1] - cam.pos[1], cam.look[2] - cam.pos[2]];
    var fl = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1;
    fwd = [fwd[0] / fl, fwd[1] / fl, fwd[2] / fl];
    var right = [fwd[2], 0, -fwd[0]];
    var rl = Math.hypot(right[0], right[2]) || 1;
    right = [right[0] / rl, 0, right[2] / rl];
    var upv = [right[1] * fwd[2] - right[2] * fwd[1],
               right[2] * fwd[0] - right[0] * fwd[2],
               right[0] * fwd[1] - right[1] * fwd[0]];
    R.particles.draw(T, right, upv, false);
    R.particles.draw(A, right, upv, true);
    drawWeather(race, cam, dt, T, A, right, upv);
  }
  function drawWeather(race, cam, dt, T, A, right, upv) {
    var weather = race.weather;
    if (weather !== 'rain' && weather !== 'snow' && weather !== 'dusk') return;
    if (!R.drops || R.drops.weather !== weather) {
      R.drops = { weather: weather, list: [] };
      for (var i = 0; i < 460; i++) {
        R.drops.list.push({ x: (Math.random() - 0.5) * 620, y: Math.random() * 300,
                            z: (Math.random() - 0.5) * 620, s: 0.7 + Math.random() * 0.7 });
      }
    }
    var fall = weather === 'rain' ? 460 : weather === 'snow' ? 42 : 0;
    R.drops.list.forEach(function (d, i) {
      if (weather === 'dusk') {
        // fireflies drifting near the ground
        var t = R.time * 0.7 + i * 1.7;
        var x = cam.pos[0] + d.x * 0.8 + Math.sin(t) * 22;
        var z = cam.pos[2] + d.z * 0.8 + Math.cos(t * 0.8) * 22;
        var y = 8 + (i % 40) + Math.sin(t * 1.6) * 5;
        var glow = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2));
        if (i % 3 === 0) {
          A.quad([x - right[0] * 1.5, y - 1.5, z - right[2] * 1.5],
                 [x + right[0] * 1.5, y - 1.5, z + right[2] * 1.5],
                 [x + right[0] * 1.5, y + 1.5, z + right[2] * 1.5],
                 [x - right[0] * 1.5, y + 1.5, z - right[2] * 1.5],
                 [1, 0.9, 0.45, 0.75 * glow], 5);
        }
        return;
      }
      d.y -= fall * d.s * dt;
      if (weather === 'snow') d.x += Math.sin(R.time * 1.4 + i) * 14 * dt;
      if (d.y < -10) { d.y = 290; d.x = (Math.random() - 0.5) * 620; d.z = (Math.random() - 0.5) * 620; }
      var wx = cam.pos[0] + d.x, wy = cam.pos[1] - 60 + d.y, wz = cam.pos[2] + d.z;
      if (weather === 'rain') {
        var len = 15 * d.s;
        T.quad([wx - 0.35, wy, wz], [wx + 0.35, wy, wz],
               [wx + 2.6, wy + len, wz], [wx + 1.9, wy + len, wz],
               [0.65, 0.8, 1, 0.42], 5);
      } else {
        var s = 1.7 * d.s;
        T.quad([wx - right[0] * s - upv[0] * s, wy - upv[1] * s, wz - right[2] * s - upv[2] * s],
               [wx + right[0] * s - upv[0] * s, wy - upv[1] * s, wz + right[2] * s - upv[2] * s],
               [wx + right[0] * s + upv[0] * s, wy + upv[1] * s, wz + right[2] * s + upv[2] * s],
               [wx - right[0] * s + upv[0] * s, wy + upv[1] * s, wz - right[2] * s + upv[2] * s],
               [1, 1, 1, 0.88], 5);
      }
    });
  }

  // ---------- cameras ----------
  function raceCamera(race, dt) {
    var player = race.karts.filter(function (k) { return k.isPlayer; })[0] || race.karts[0];
    var elev = kartElev(race, player);
    // frame-rate independent smoothing everywhere (exp approach)
    function appr(rate) { return 1 - Math.exp(-dt * rate); }
    if (R.camHeading == null) R.camHeading = player.heading;
    // anticipate: lean the camera into the coming bend and the
    // player's steering/drift so the road ahead stays in frame
    var pts0 = race.geom.points, N0 = pts0.length;
    var aheadHeading = pts0[(player.index + 20) % N0].heading;
    var bend = clamp(TP.angleWrap(aheadHeading - player.heading), -0.7, 0.7);
    var wantHeading = player.heading + bend * 0.30 +
                      (player.steerSmooth || 0) * 0.10 +
                      (player.driftBlend || 0) * (player.steerSmooth || 0) * 0.16;
    // follow a touch slower while drifting so the slide reads on screen
    R.camHeading = G.angleLerp(R.camHeading, wantHeading,
                               appr(player.drifting ? 3.0 : 4.2));
    var ch = R.camHeading;
    var back = 84 + clamp(Math.abs(player.speed) / 340, 0, 1) * 20;
    var chasePos = [player.x - Math.cos(ch) * back, elev + 42, player.y - Math.sin(ch) * back];
    var chaseLook = [player.x + Math.cos(ch) * 66, elev + 10, player.y + Math.sin(ch) * 66];
    var pos = chasePos, look = chaseLook;
    if (race.state === 'countdown') {
      var pts = race.geom.points, N = pts.length;
      var gp = pts[((N - 30) % N + N) % N];
      var gridPos = [gp.x - gp.tx * 30 + gp.nx * 128, gp.elev + 52, gp.y - gp.ty * 30 + gp.ny * 128];
      var gridLook = [gp.x + gp.tx * 95, gp.elev + 12, gp.y + gp.ty * 95];
      var k = clamp((race.countdown - 0.85) / 1.5, 0, 1);
      k = k * k * (3 - 2 * k);
      pos = [lerp(chasePos[0], gridPos[0], k), lerp(chasePos[1], gridPos[1], k), lerp(chasePos[2], gridPos[2], k)];
      look = [lerp(chaseLook[0], gridLook[0], k), lerp(chaseLook[1], gridLook[1], k), lerp(chaseLook[2], gridLook[2], k)];
    }
    if (!R.camPos) R.camPos = pos.slice();
    if (!R.camLook) R.camLook = look.slice();
    var smooth = appr(7.5), lookSmooth = appr(9);
    R.camPos = [lerp(R.camPos[0], pos[0], smooth), lerp(R.camPos[1], pos[1], smooth),
                lerp(R.camPos[2], pos[2], smooth)];
    R.camLook = [lerp(R.camLook[0], look[0], lookSmooth),
                 lerp(R.camLook[1], look[1], lookSmooth),
                 lerp(R.camLook[2], look[2], lookSmooth)];
    var targetFov = 63 + clamp(Math.abs(player.speed) / 340, 0, 1) * 5 +
                    (player.boostBlend || 0) * 11;
    R.fov = lerp(R.fov, targetFov, appr(3.6));
    // impact shake: decaying oscillation, not per-frame random jitter
    var shake = R.shake;
    R.shake = shake * Math.exp(-dt * 6.5);
    if (R.shake < 0.02) R.shake = 0;
    var t = R.time * 46;
    var shaken = [R.camPos[0] + Math.sin(t) * shake * 1.15,
                  R.camPos[1] + Math.sin(t * 1.31 + 1.7) * shake * 0.8,
                  R.camPos[2] + Math.cos(t * 0.87) * shake * 1.15];
    return { pos: shaken, look: R.camLook.slice(), fov: R.fov };
  }
  function orbitCamera(center, radius, height, angle, fov) {
    return { pos: [center[0] + Math.cos(angle) * radius, center[1] + height,
                   center[2] + Math.sin(angle) * radius],
             look: center, fov: fov || 58 };
  }

  // ---------- frame preparation (shared by WebGL + screenshot tool) ----------
  function prepareFrame(app, dt) {
    ensureState();
    app.use3D = true;
    R.time += dt;

    var race, cam, mode = app.screen;
    if (app.screen === 'race' && app.race) {
      race = app.race;
      if (app.fxQueue && app.fxQueue.length) {
        processEvents(app.fxQueue.splice(0, app.fxQueue.length), race, true);
      }
      cam = raceCamera(race, dt);
    } else if (app.screen === 'title') {
      // Hero shot: dusk light, one kart huge in the low foreground
      // drifting on nitro, the pack charging out of the sunset behind.
      race = getDemo('title', 'grand-picnic-finale', 'dusk', false, [5, 10, 15, 2, 7, 11, 0, 12],
                     { modelId: 'formula-1', diy: { paint: 'mint', livery: 'flames', wheels: 'spoke5', wing: 'double', number: 7, basketLook: 'golden', flame: 'chili' } });
      var pts = race.geom.points, N = pts.length;
      var heroIdx = ((N - 46) % N + N) % N;
      var gp = pts[heroIdx];
      var hero = race.karts[race.karts.length - 1];
      // pose the pack behind the hero along the centreline
      var packPose = [
        { back: 118, lat: -24, boost: 1.4 }, { back: 152, lat: 20, boost: 0 },
        { back: 196, lat: -8, boost: 1.1 }, { back: 238, lat: 26, boost: 0 },
        { back: 282, lat: -28, boost: 0 }, { back: 330, lat: 6, boost: 1.2 },
        { back: 386, lat: -16, boost: 0 },
      ];
      race.karts.slice(0, 7).forEach(function (kart, i) {
        var pose = packPose[i];
        var idx = ((heroIdx - Math.round(pose.back / 9)) % N + N) % N;
        var p = pts[idx];
        kart.index = idx;
        kart.x = p.x + p.nx * pose.lat; kart.y = p.y + p.ny * pose.lat;
        kart.heading = p.heading;
        kart.speed = 305; kart.vx = Math.cos(p.heading) * 305;
        kart.vy = Math.sin(p.heading) * 305;
        kart.boostTimer = pose.boost;
        kart.drifting = i === 1; kart.driftCharge = i === 1 ? 1.7 : 0;
        kart.driftBlend = i === 1 ? 1 : 0;
        kart.steerVis = i === 1 ? 0.8 : 0;
        kart.shieldTimer = i === 2 ? 5 : 0;
      });
      hero.index = heroIdx;
      hero.x = gp.x + gp.nx * 14; hero.y = gp.y + gp.ny * 14;
      hero.heading = gp.heading - 0.20 + Math.sin(R.time * 0.9) * 0.05;
      hero.speed = 335;
      hero.vx = Math.cos(gp.heading) * 335; hero.vy = Math.sin(gp.heading) * 335;
      hero.boostTimer = 1.8; hero.drifting = true; hero.driftCharge = 1.9;
      hero.driftBlend = 1; hero.steerVis = 0.9; hero.yawRate = 2.4;
      hero.basket = ['cake', 'chili', 'star'];
      hero.basketKg = hero.basket.reduce(function (s, id) { return s + TP.itemById(id).kg; }, 0);
      // low front three-quarter camera: hero fills the lower frame,
      // sunset and pack visible over its shoulder
      var sway = Math.sin(R.time * 0.35) * 7;
      cam = {
        pos: [hero.x + gp.tx * 86 + gp.nx * (-54 + sway),
              BASE_ELEV + gp.elev + 21,
              hero.y + gp.ty * 86 + gp.ny * (-54 + sway)],
        look: [hero.x - gp.tx * 14 - gp.nx * 4,
               BASE_ELEV + gp.elev + 15,
               hero.y - gp.ty * 14 - gp.ny * 4],
        fov: 60,
      };
      R.camPos = null; R.camHeading = null; R.camLook = null;
    } else if (app.screen === 'select') {
      var track = TP.TRACKS[app.trackIndex];
      race = getDemo('select|' + track.id + '|' + app.weather + '|' + app.reversed,
                     track.id, app.weather, app.reversed, [0, 5, 10, 15, 2, 7, 11, 14]);
      stepDemo(race, dt);
      cam = orbitCamera([0, 16, 0], 1080, 660, R.time * 0.045, 52);
      R.camPos = null; R.camHeading = null; R.camLook = null;
    } else if (app.screen === 'garage') {
      var others = TP.RACERS.map(function (r, i) { return i; })
        .filter(function (i) { return i !== app.racerIndex; }).slice(0, 7);
      var buildKey = app.modelIndex + '|' + JSON.stringify(app.diy) + '|' + JSON.stringify(app.parts);
      race = getDemo('garage|' + app.racerIndex + '|' + buildKey, 'grand-picnic-finale', 'sunny', false,
                     others.concat([app.racerIndex]),
                     { modelId: TP.MODELS[app.modelIndex].id, diy: app.diy, parts: app.parts });
      var gpts = race.geom.points;
      var sp = gpts[0];
      var featured = race.karts[race.karts.length - 1];
      featured.x = sp.x + sp.tx * 155; featured.y = sp.y + sp.ty * 155;
      featured.index = 18; featured.heading = sp.heading + 0.75 + Math.sin(R.time * 0.55) * 0.55 + (app.previewAngle || 0);
      featured.speed = 0; featured.vx = 0; featured.vy = 0;
      featured.basket = ['sandwich', 'chili']; featured.basketKg = 1.8;
      race.karts.slice(0, 7).forEach(function (kart, i) {
        var lat = -78 + i * 26;
        kart.x = sp.x + sp.tx * 42 + sp.nx * lat;
        kart.y = sp.y + sp.ty * 42 + sp.ny * lat;
        kart.index = 6;
        kart.heading = sp.heading + Math.PI;
        kart.speed = 0; kart.vx = 0; kart.vy = 0;
      });
      var camAngle = sp.heading + 2.20;
      cam = { pos: [featured.x + Math.cos(camAngle) * 108, BASE_ELEV + sp.elev + 38,
                    featured.y + Math.sin(camAngle) * 108],
              look: [featured.x, BASE_ELEV + sp.elev + 12, featured.y], fov: 52,
              podium: [featured.x, BASE_ELEV + sp.elev + 0.4, featured.y] };
      R.camPos = null; R.camHeading = null; R.camLook = null;
    } else {
      race = getDemo('backdrop', 'grand-picnic-finale', 'sunny', false, [0, 5, 10, 15, 2, 7, 11, 14]);
      stepDemo(race, dt);
      var leader = race.standings && race.standings[0] ? race.standings[0] : race.karts[0];
      var le = elevAt(race.geom, leader.index);
      var la = leader.heading + 2.6 + Math.sin(R.time * 0.3) * 0.5;
      cam = orbitCamera([leader.x, le + 12, leader.y], 150, 52, la, 56);
      R.camPos = null; R.camHeading = null; R.camLook = null;
    }

    continuousFx(race, dt);
    var scene = getSceneData(race);
    buildDynamic(race, scene, app, cam, dt, mode);
    return { race: race, cam: cam, scene: scene, mode: mode,
             dynO: R.dynO, dynT: R.dynT, dynA: R.dynA, time: R.time };
  }
  TP._prepareFrame3D = prepareFrame;

  // ---------- main entry ----------
  TP.render3D = function (canvas, app) {
    if (!canvas) return false;
    if (!initGL(canvas)) { app.use3D = false; return false; }
    var now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    var dt = R.lastNow ? clamp(now - R.lastNow, 0.001, 0.05) : 1 / 60;
    R.lastNow = now;
    var frame = prepareFrame(app, dt);
    var race = frame.race, cam = frame.cam;
    var scene = getScene(race);
    var gl = R.gl, pal = scene.data.palette;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(pal.fog[0] ? G.hexRGB(pal.fog)[0] : 0.7, G.hexRGB(pal.fog)[1], G.hexRGB(pal.fog)[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(R.prog);
    var mvp = matMul(matPerspective(cam.fov, canvas.width / canvas.height, 2, 9000),
                     matLookAt(cam.pos, cam.look, [0, 1, 0]));
    gl.uniformMatrix4fv(R.loc.uMVP, false, mvp);
    var sd = pal.sun, sl = Math.hypot(sd[0], sd[1], sd[2]);
    gl.uniform3f(R.loc.uSunDir, sd[0] / sl, sd[1] / sl, sd[2] / sl);
    gl.uniform3f(R.loc.uSunCol, pal.sunCol[0], pal.sunCol[1], pal.sunCol[2]);
    gl.uniform1f(R.loc.uAmb, pal.amb);
    var fog = G.hexRGB(pal.fog);
    gl.uniform3f(R.loc.uFogCol, fog[0], fog[1], fog[2]);
    gl.uniform1f(R.loc.uFogNear, pal.fogNear);
    gl.uniform1f(R.loc.uFogFar, pal.fogFar);
    gl.uniform3f(R.loc.uCamPos, cam.pos[0], cam.pos[1], cam.pos[2]);
    gl.uniform1f(R.loc.uTime, R.time);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, scene.tex);
    gl.uniform1i(R.loc.uTex, 0);

    gl.disable(gl.BLEND);
    gl.depthMask(false);
    drawBuffer(scene.sky.buf, scene.sky.count, null);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    drawBuffer(scene.main.buf, scene.main.count, null);
    drawBuffer(R.bufO, 0, R.dynO);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    drawBuffer(R.bufT, 0, R.dynT);
    gl.blendFunc(gl.ONE, gl.ONE);
    drawBuffer(R.bufA, 0, R.dynA);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    return true;
  };
  TP._render3dState = function () { return R; };
  TP._resetRender3D = function () {
    ensureState();
    R.camPos = null; R.camHeading = null; R.camLook = null; R.demo = null;
    R.particles.list.length = 0; R.elevSmooth = {}; R.prevSpeed = {};
    R.shake = 0; R.fov = 63; R.camLook = null;
  };

  TP._buildTrackScene = buildTrackScene;
  TP._elevAt = elevAt;
  TP._elevAtXY = elevAtXY;
  TP._palettes = PALETTES;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
