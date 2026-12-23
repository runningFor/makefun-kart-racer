// Turbo Picnic Grand Prix — the 3D kart and driver models, plus the
// particle effects (drift smoke and sparks, nitro flames, item bursts,
// weather). Every kart is built from real geometry each frame so wheels
// spin and steer, the driver leans and works the wheel, the scarf
// flutters and the picnic basket sags under its load. Local kart space:
// +x forward, +y up, +z to the driver's left; ground at y=0.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};
  var G = TP._gl3;
  var colArr = G.colArr, clamp = G.clamp;

  var SKIN = ['#f2c79b', '#c68863', '#8d5a3b', '#ffe0bd', '#a9714b', '#e8b48c'];
  var HAIR = ['#3a2a1e', '#14100c', '#7a4a21', '#d9d9d9', '#b5533c', '#26242c'];

  function boxAt(B, x, y, z, sx, sy, sz, col, pat) {
    B.push(); B.translate(x, y, z); B.box(sx, sy, sz, col, pat); B.pop();
  }
  function boxTopAt(B, x, y, z, sx, sy, sz, side, top, pat) {
    B.push(); B.translate(x, y, z); B.boxTop(sx, sy, sz, side, top, pat); B.pop();
  }

  // One wheel: treaded tyre, sidewall ring, hub and spokes, spinning
  // around its axle and (at the front) steering with the driver.
  function drawWheel(B, x, z, r, width, spin, steer, accent, style) {
    B.push();
    B.translate(x, r, z);
    B.rotateY(steer);
    B.rotateZ(-spin);
    var tyre = colArr('#1b1a20'), tyreAlt = colArr('#2a2833');
    B.push(); B.rotateX(Math.PI / 2);
    B.cyl(r, r, width, 14, tyre, 0, true, tyreAlt);
    B.pop();
    // hub + spokes on both faces (DIY wheel style: spoke count, hub
    // colour, aero disc, neon ring, wooden cartwheel)
    var spokes = style ? style.spokes : 3;
    var hubCol = style && style.hub ? style.hub : accent;
    [-1, 1].forEach(function (side) {
      B.push(); B.translate(0, 0, side * (width / 2 + 0.15)); B.rotateX(Math.PI / 2);
      B.cyl(r * (spokes === 0 ? 0.94 : 0.52), r * (spokes === 0 ? 0.94 : 0.52), 0.5, 14, colArr(hubCol, 0.9), 4, true);
      B.pop();
      if (style && style.id === 'ring') {
        B.push(); B.translate(0, 0, side * (width / 2 + 0.4));
        B.torus(r * 0.78, r * 0.09, 20, 6, colArr('#48cae4'), 5);
        B.pop();
      }
      for (var s = 0; s < spokes; s++) {
        B.push();
        B.translate(0, 0, side * (width / 2 + 0.45));
        B.rotateZ(s * Math.PI / spokes);
        B.box(r * 0.92, r * (style && style.id === 'wood' ? 0.13 : 0.20), 0.4,
              colArr(style && style.id === 'wood' ? '#a9743f' : '#d7dde6'), 8);
        B.pop();
      }
      B.push(); B.translate(0, 0, side * (width / 2 + 0.5)); B.rotateX(Math.PI / 2);
      B.cyl(r * 0.18, r * 0.18, 0.7, 8, colArr('#8a93a3'), 8, true);
      B.pop();
    });
    B.pop();
  }

  // The driver: helmet with visor and stripe, racing suit, arms reaching
  // to the steering wheel, bent legs, gloves, boots and a fluttering
  // scarf. Leans into corners and pitches with acceleration.
  function drawDriver(B, kart, time, lean, pitch, noScarf) {
    var racer = kart.racer;
    var suit = colArr(racer.color), suitDark = colArr(racer.color, 0.72);
    var accent = colArr(racer.accent);
    var skin = colArr(SKIN[kart.slot % SKIN.length]);
    var bulk = 0.92 + kart.stats.weight * 0.022;
    B.push();
    B.translate(-3.5, 9.5, 0);
    B.rotateX(lean * 0.55);
    B.rotateZ(-pitch * 0.6 - 0.10);
    // hips + torso (tapered, suit colours with a chest stripe)
    B.push(); B.translate(0, 1.2, 0); B.scale(1, 1, bulk);
    B.cyl(3.1, 3.9, 3.4, 10, suitDark, 0, true); B.pop();
    B.push(); B.translate(0.4, 5.6, 0); B.rotateZ(-0.16); B.scale(1.05, 1, bulk);
    B.cyl(3.0, 3.9, 6.4, 12, suit, 0, true); B.pop();
    B.push(); B.translate(2.6, 6.2, 0); B.rotateZ(-0.16);
    B.box(1.2, 5.6, 2.2, accent, 4); B.pop();
    // shoulders
    [-1, 1].forEach(function (side) {
      B.push(); B.translate(0.2, 8.2, side * 3.6 * bulk);
      B.sphere(2.0, 8, 6, suit, 0); B.pop();
    });
    // head: face, helmet shell, stripe, visor, chin bar
    B.push(); B.translate(1.1, 11.6, 0);
    B.rotateY(clamp((kart.steerVis || 0) * 0.5, -0.6, 0.6));
    B.push(); B.sphere(3.15, 11, 8, skin, 0); B.pop();                       // face
    B.push(); B.translate(-0.35, 0.55, 0); B.scale(1.06, 1.02, 1.02);
    B.sphere(3.55, 13, 9, colArr(racer.color), 4, 0, Math.PI * 0.86); B.pop(); // helmet shell
    B.push(); B.translate(-0.35, 0.62, 0); B.scale(1.09, 1.05, 0.42);
    B.sphere(3.58, 13, 9, accent, 4, 0, Math.PI * 0.80); B.pop();            // centre stripe
    B.push(); B.translate(1.55, 0.35, 0); B.scale(0.72, 0.62, 1.02);
    B.sphere(3.3, 11, 7, colArr('#10141f'), 4, Math.PI * 0.30, Math.PI * 0.58,
             -Math.PI * 0.42, Math.PI * 0.42); B.pop();                       // visor
    B.push(); B.translate(2.2, -1.9, 0); B.rotateZ(-0.25);
    B.box(2.6, 1.7, 4.4, colArr(racer.color, 0.85), 4); B.pop();              // chin bar
    B.push(); B.translate(-3.3, 1.4, 0); B.rotateZ(0.5);
    B.box(2.4, 0.5, 3.4, accent, 4); B.pop();                                 // helmet spoiler
    B.pop();
    // scarf: fluttering ribbon behind the neck (dynamic copy in drawKart3D)
    if (!noScarf) {
    var flap = Math.sin(time * 13 + kart.slot * 2.1) * (0.5 + Math.abs(kart.speed) / 260);
    var prev = [-1.6, 9.6, 0];
    for (var si = 0; si < 4; si++) {
      var nxt = [prev[0] - 2.6, prev[1] + Math.sin(time * 11 + si * 1.4 + kart.slot) * 0.9 - si * 0.25,
                 Math.sin(time * 9 + si * 1.1) * 0.8];
      B.quad([prev[0], prev[1] + 0.9, prev[2] - 1.5], [prev[0], prev[1] + 0.9, prev[2] + 1.5],
             [nxt[0], nxt[1] + 0.7, nxt[2] + 1.3], [nxt[0], nxt[1] + 0.7, nxt[2] - 1.3],
             accent, 0);
      prev = nxt;
    }
    }
    B.pop(); // torso lean

    // arms from shoulders to the steering wheel (wheel at x 6.5, y 15.5)
    var steer = clamp(kart.steerVis || 0, -1, 1);
    [-1, 1].forEach(function (side) {
      var shoulder = [-3.3, 17.6, side * 3.8 * bulk];
      var hand = [5.6, 15.9 + side * steer * 1.7, side * 3.1];
      var elbow = [(shoulder[0] + hand[0]) / 2 - 0.6, (shoulder[1] + hand[1]) / 2 - 2.2,
                   side * 4.6 * bulk];
      B.limb(shoulder, elbow, 1.55, 1.3, suit, 0);
      B.limb(elbow, hand, 1.25, 1.05, suitDark, 0);
      B.push(); B.translate(hand[0], hand[1], hand[2]);
      B.sphere(1.35, 8, 6, colArr('#26242c'), 0); B.pop();                     // glove
    });
    // legs: thighs forward, shins down to the pedals, boots
    [-1, 1].forEach(function (side) {
      var hip = [-2.6, 10.6, side * 2.2];
      var knee = [3.6, 11.8, side * 3.0];
      var boot = [8.6, 6.4, side * 2.6];
      B.limb(hip, knee, 1.9, 1.55, suitDark, 0);
      B.limb(knee, boot, 1.4, 1.15, suit, 0);
      B.push(); B.translate(boot[0] + 0.8, boot[1] - 0.4, boot[2]); B.rotateZ(-0.35);
      B.box(4.2, 1.6, 2.2, colArr('#26242c'), 0); B.pop();
    });
  }

  // ---------- cached kart geometry ----------
  // Body, basket, wheels and steering wheel are built once per racer in
  // local space, then transformed into the frame each draw — building
  // 16k primitives per kart per frame would not hold 60 fps.
  var partsCache = {};
  function basisIdentity() { return { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }; }
  function basisRot(b, axis, a) {
    var c = Math.cos(a), s = Math.sin(a), u, v;
    if (axis === 0) { u = b.y; v = b.z; }
    else if (axis === 1) { u = b.z; v = b.x; }
    else { u = b.x; v = b.y; }
    var u2 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
    var v2 = [v[0] * c - u[0] * s, v[1] * c - u[1] * s, v[2] * c - u[2] * s];
    if (axis === 0) { b.y = u2; b.z = v2; }
    else if (axis === 1) { b.z = u2; b.x = v2; }
    else { b.x = u2; b.y = v2; }
    return b;
  }
  function basisCompose(outer, inner) {
    function map(v) {
      return [outer.x[0] * v[0] + outer.y[0] * v[1] + outer.z[0] * v[2],
              outer.x[1] * v[0] + outer.y[1] * v[1] + outer.z[1] * v[2],
              outer.x[2] * v[0] + outer.y[2] * v[1] + outer.z[2] * v[2]];
    }
    return { x: map(inner.x), y: map(inner.y), z: map(inner.z) };
  }
  function originMap(origin, basis, local) {
    return [origin[0] + basis.x[0] * local[0] + basis.y[0] * local[1] + basis.z[0] * local[2],
            origin[1] + basis.x[1] * local[0] + basis.y[1] * local[1] + basis.z[1] * local[2],
            origin[2] + basis.x[2] * local[0] + basis.y[2] * local[1] + basis.z[2] * local[2]];
  }
  function freeze(builder) {
    return { a: builder.a.slice(0, builder.n * 13), n: builder.n };
  }

  function buildKartParts(kart, plateUV) {
    var racer = kart.racer;
    var model = kart.model || TP.modelById(null);
    var diy = TP.normalizeDiy(kart.diy);
    var paint = TP.diyOption('paint', diy.paint);
    var paintHex = paint.color || racer.color;
    var body = colArr(paintHex), bodyDark = colArr(paintHex, 0.68);
    var L = model.len, Wd = model.wid, dy = (model.ride - 1) * 3.2;
    var accent = colArr(racer.accent), accentDark = colArr(racer.accent, 0.75);
    var carbon = colArr('#23222b'), chrome = colArr('#c9d2de');
    var B = new TP._gl3.Builder(32768);
    // chassis floor + undertray (model length/width/ride height)
    boxAt(B, 0, 3.4 + dy, 0, 34 * L, 1.6, 17 * Wd, carbon, 8);
    boxAt(B, 2, 4.6 + dy, 0, 30 * L, 1.4, 15 * Wd, bodyDark, 4);
    // nose cone (model nose length/height) + front wing
    var noseX = 13.5 * L, noseLen = 13 * model.nose;
    B.push(); B.translate(noseX, 6.4 + dy, 0);
    B.wedge(noseLen, 5.2 * model.noseH, 13 * Wd, 3.4 * model.noseH, body, 4); B.pop();
    // DIY livery on the nose and flanks
    if (diy.livery === 'stripe' || diy.livery === 'twin') {
      var stripeZ = diy.livery === 'twin' ? [-2.6, 2.6] : [0];
      stripeZ.forEach(function (zz) {
        B.push(); B.translate(noseX + 1, 7.6 * model.noseH + dy, zz); B.rotateZ(-0.24);
        B.box(noseLen * 0.85, 0.7, 2.2, accent, 4); B.pop();
        boxAt(B, -2, 8.9 + dy, zz, 15 * L, 0.55, 2.2, accent, 4);
      });
    } else if (diy.livery === 'checker') {
      for (var cx = 0; cx < 4; cx++) for (var cz = 0; cz < 3; cz++) {
        if ((cx + cz) % 2) continue;
        boxAt(B, noseX - 3 + cx * 2.6, 8.2 * model.noseH + dy - cx * 0.55,
              -3.4 + cz * 3.4, 2.4, 0.6, 3.1, colArr('#ffffff'), 4);
      }
    } else if (diy.livery === 'gingham') {
      B.push(); B.translate(noseX, 6.6 + dy, 0);
      B.wedge(noseLen * 0.96, 5.4 * model.noseH, 13.2 * Wd, 3.4 * model.noseH,
              colArr('#e33f4e'), 6); B.pop();
    } else if (diy.livery === 'flames') {
      [-1, 1].forEach(function (side) {
        for (var fl = 0; fl < 3; fl++) {
          B.push(); B.translate(4 - fl * 4.5, 6.4 + dy + fl * 0.7, side * (10.9 * Wd));
          B.rotateZ(0.35 + fl * 0.12);
          B.box(7 - fl * 1.4, 1.1, 0.5, colArr(fl === 0 ? '#ffd60a' : fl === 1 ? '#f4841a' : '#e33f4e'), 5);
          B.pop();
        }
      });
    } else if (diy.livery === 'dots') {
      [-1, 1].forEach(function (side) {
        [[6, 7.6], [0, 8.4], [-6, 7.6], [3, 5.8], [-3, 5.8]].forEach(function (dot) {
          B.push(); B.translate(dot[0] * L, dot[1] + dy, side * (10.9 * Wd));
          B.scale(1, 1, 0.25); B.sphere(1.5, 9, 6, colArr('#ffffff'), 4); B.pop();
        });
      });
    }
    // rounded nose tip + clearcoat highlight so the body reads curved,
    // not as stacked boxes
    B.push(); B.translate(noseX + noseLen * 0.46, 5.6 * model.noseH + dy, 0);
    B.scale(0.62, 0.52 * model.noseH, 1.02);
    B.sphere(6.4 * Wd, 13, 9, body, 4); B.pop();
    B.push(); B.translate(noseX + 1.5, 8.55 * model.noseH + dy, 0); B.rotateZ(-0.24);
    B.box(noseLen * 0.72, 0.55, 5.5 * Wd, colArr(paintHex, 1.28), 4); B.pop();
    var wingX = noseX + noseLen * 0.52;
    boxAt(B, wingX, 3.2 + dy * 0.5, 0, 4.5, 0.9, 23 * Wd, carbon, 8);
    [-1, 1].forEach(function (side) {
      boxAt(B, wingX, 4.6 + dy * 0.5, side * 11.2 * Wd, 4.5, 3.4, 0.8, body, 4);
      B.push(); B.translate(1.5, 6.2 + dy, side * 8.6 * Wd);
      B.wedge(17 * L, 5.6, 4.6, 1.6, body, 4); B.pop();
      boxAt(B, 7.6 * L, 6.0 + dy, side * 10.6 * Wd, 3.2, 3.4, 0.7, carbon, 0);
      B.push(); B.translate(-2, 8.6 + dy, side * 10.4 * Wd); B.rotateZ(0.18);
      B.box(12 * L, 0.6, 1.6, accent, 4); B.pop();
      if (plateUV) {
        var zz = side * 11.05 * Wd;
        if (side > 0) B.quadUV([-6.5, 4.6 + dy, zz], [1.5, 4.6 + dy, zz], [1.5, 9.4 + dy, zz], [-6.5, 9.4 + dy, zz], plateUV);
        else B.quadUV([1.5, 4.6 + dy, zz], [-6.5, 4.6 + dy, zz], [-6.5, 9.4 + dy, zz], [1.5, 9.4 + dy, zz], plateUV);
      }
      // wheel-arch trim rings + sidepod chamfer + roundel decal on
      // every model, so the flanks curve around the wheels
      [[12.5 * L, model.wheelF], [-12.8 * L, model.wheelR]].forEach(function (fw) {
        B.push(); B.translate(fw[0], fw[1], side * 11.55 * Wd); B.rotateX(Math.PI / 2);
        B.torus(fw[1] + 1.15, 0.62, 16, 5, bodyDark, 4); B.pop();
        B.push(); B.translate(fw[0], fw[1], side * 11.75 * Wd); B.rotateX(Math.PI / 2);
        B.torus(fw[1] + 1.15, 0.30, 16, 4, accent, 4); B.pop();
      });
      B.push(); B.translate(1.5, 9.15 + dy, side * 10.15 * Wd); B.rotateX(side * 0.72);
      B.box(16.5 * L, 0.55, 2.6, colArr(paintHex, 1.24), 4); B.pop();
      B.push(); B.translate(-1.5, 6.6 + dy, side * 11.12 * Wd); B.scale(1, 1, 0.22);
      B.sphere(2.6, 12, 8, colArr('#ffffff'), 4); B.pop();
      B.push(); B.translate(-1.5, 6.6 + dy, side * 11.30 * Wd); B.scale(1, 1, 0.22);
      B.sphere(1.55, 11, 7, accent, 4); B.pop();
      // fenders over the wheels (buggy / retro / pickup / muscle / van)
      if (model.fender) {
        [[12.5 * L, model.wheelF], [-12.8 * L, model.wheelR]].forEach(function (fw) {
          B.push(); B.translate(fw[0], fw[1] * 2 + 0.8, side * 11.3 * Wd);
          B.box(fw[1] * 2.3, 1.1, 5.6 * model.wheelW, body, 4); B.pop();
          B.push(); B.translate(fw[0] + fw[1] * 1.05, fw[1] * 1.55, side * 11.3 * Wd);
          B.rotateZ(-0.7); B.box(fw[1] * 1.1, 1.0, 5.6 * model.wheelW, body, 4); B.pop();
          B.push(); B.translate(fw[0] - fw[1] * 1.05, fw[1] * 1.55, side * 11.3 * Wd);
          B.rotateZ(0.7); B.box(fw[1] * 1.1, 1.0, 5.6 * model.wheelW, body, 4); B.pop();
        });
      }
    });
    // canopy / cab (streamliner, pickup, van): tinted dome + pillars,
    // or an open roll cage on the buggies
    if (model.canopy) {
      B.push(); B.translate(-3.2, 16.5 + dy, 0); B.scale(1.35, 0.95, 1.0);
      B.sphere(7.6, 14, 9, colArr('#9fd8ef', 0.92), 4, 0, Math.PI * 0.52,
               -Math.PI * 0.62, Math.PI * 0.62); B.pop();
      B.push(); B.translate(-9.5, 15.5 + dy, 0); B.rotateZ(0.35);
      B.box(3.2, 11, 11.5 * Wd, body, 4); B.pop();
      [-1, 1].forEach(function (side) {
        B.limb([4.5, 9 + dy, side * 6.2 * Wd], [1.5, 21 + dy, side * 5.4 * Wd], 0.75, 0.75, bodyDark, 4);
      });
      if (model.style === 'pickup') {
        // flat bed walls behind the cab
        [-1, 1].forEach(function (side) {
          boxAt(B, -14.5 * L, 10.5 + dy, side * 8.8 * Wd, 11 * L, 6.5, 1.0, body, 4);
        });
        boxAt(B, -19.8 * L, 10.5 + dy, 0, 1.0, 6.5, 18.6 * Wd, bodyDark, 4);
      }
      if (model.style === 'van') {
        boxAt(B, -13.5 * L, 15 + dy, 0, 10 * L, 17, 17.5 * Wd, body, 4);
        boxAt(B, -18.6 * L, 15 + dy, 0, 0.8, 12, 14 * Wd, colArr('#9fd8ef'), 4);
      }
    } else if (model.style === 'buggy') {
      [-1, 1].forEach(function (side) {
        B.limb([5, 8 + dy, side * 6.5 * Wd], [-1, 22 + dy, side * 6.0 * Wd], 0.8, 0.8, carbon, 8);
        B.limb([-9, 8 + dy, side * 6.5 * Wd], [-3, 22 + dy, side * 6.0 * Wd], 0.8, 0.8, carbon, 8);
      });
      B.limb([-2, 22.2 + dy, -6.2 * Wd], [-2, 22.2 + dy, 6.2 * Wd], 0.8, 0.8, carbon, 8);
      // roof light bar
      for (var lb = -1; lb <= 1; lb++) {
        B.push(); B.translate(-0.5, 23.4 + dy, lb * 4.2);
        B.sphere(1.5, 9, 6, colArr('#fff3b0'), 5); B.pop();
      }
    }
    if (model.style === 'muscle') {
      // hood scoop
      boxTopAt(B, 8.5 * L, 10.6 + dy, 0, 7, 2.6, 6.5, bodyDark, carbon, 4);
    }
    // cockpit tub, seat bucket, headrest, harness
    boxTopAt(B, -2.5, 6.4, 0, 15, 4.6, 12.5, bodyDark, carbon, 4);
    B.push(); B.translate(-8.6, 11.5, 0); B.rotateZ(0.30);
    B.box(2.6, 13, 10.5, carbon, 0); B.pop();
    B.push(); B.translate(-10.6, 17.6, 0); B.rotateZ(0.30);
    B.box(2.8, 4.6, 7.5, body, 4); B.pop();
    [-1, 1].forEach(function (side) {
      B.push(); B.translate(-6.2, 13.5, side * 2.6); B.rotateZ(0.55);
      B.box(0.7, 8.5, 1.7, accentDark, 0); B.pop();
    });
    B.limb([3.2, 9.0, 0], [6.2, 14.6, 0], 0.85, 0.85, chrome, 8);   // steering column
    boxAt(B, 9.8, 6.2, -2.6, 0.8, 3.4, 2.4, chrome, 8);              // pedals
    boxAt(B, 9.8, 6.2, 2.6, 0.8, 3.4, 2.4, chrome, 8);
    // engine block, cooling fins, exhausts
    boxTopAt(B, -13.5, 8.6, 0, 8.5, 7.5, 11, colArr('#3a3f4a'), colArr('#565e6e'), 8);
    for (var fin = 0; fin < 4; fin++) {
      boxAt(B, -16.8 + fin * 2.1, 12.6, 0, 0.9, 1.6, 10.5, colArr('#2c3038'), 8);
    }
    var exhaustSides = model.exhaust === 1 ? [0] : [-1, 1];
    exhaustSides.forEach(function (side) {
      B.limb([-15 * L, 7.5 + dy, side * 3.4], [-20.5 * L, 8.6 + dy, side * 4.2], 1.15, 1.35, chrome, 8);
      B.push(); B.translate(-20.8 * L, 8.7 + dy, side * 4.25); B.rotateZ(Math.PI / 2 - 0.18);
      B.cyl(1.5, 1.25, 1.6, 9, colArr('#17181d'), 8, true); B.pop();
    });
    // rear wing: model height/width, DIY wing look overrides the shape
    var wingLook = diy.wing;
    function rearWing(height, width, chord, yBase) {
      [-1, 1].forEach(function (side) {
        B.limb([-14.5 * L, yBase, side * 4.5], [-18.5 * L, height - 1.5, side * 5.5], 0.8, 0.8, carbon, 8);
        boxAt(B, -19.2 * L, height - 0.8, side * width * 0.49, chord, 5.2, 0.8, accent, 4);
      });
      B.push(); B.translate(-19.2 * L, height, 0); B.rotateZ(0.34);
      B.box(chord, 0.9, width, body, 4); B.pop();
      B.push(); B.translate(-18.2 * L, height - 2.2, 0); B.rotateZ(0.34);
      B.box(chord * 0.73, 0.7, width * 0.95, carbon, 8); B.pop();
    }
    if (wingLook === 'high') rearWing(27 + dy, 24 * Wd, 8.5, 11 + dy);
    else if (wingLook === 'double') {
      rearWing(20.4 * model.wingH + dy, 21.5 * model.wingW * Wd, 7.5, 11 + dy);
      rearWing(26.5 + dy, 19 * Wd, 6, 17 + dy);
    } else if (wingLook === 'low') {
      B.push(); B.translate(-19.6 * L, 13.2 + dy, 0); B.rotateZ(0.42);
      B.box(6.5, 0.9, 19 * Wd, body, 4); B.pop();
    } else if (wingLook !== 'none') {
      rearWing(20.4 * model.wingH + dy, 21.5 * model.wingW * Wd, 7.5, 11 + dy);
    }
    if (plateUV) {
      B.quadUV([-17.9, 9.5, 4.6], [-17.9, 9.5, -4.6], [-17.9, 16.5, -4.6], [-17.9, 16.5, 4.6], plateUV);
    }
    // suspension arms
    [-1, 1].forEach(function (side) {
      B.limb([9, 6.5, side * 6], [12.5, 5.3, side * 10.5], 0.7, 0.7, carbon, 8);
      B.limb([-9, 7, side * 6], [-12.8, 6.4, side * 10.8], 0.8, 0.8, carbon, 8);
      B.limb([12.5, 9.5, side * 7], [12.5, 5.6, side * 10.6], 0.55, 0.55, chrome, 8);
    });
    drawDriver(B, kart, 0, 0, 0, true);
    var bodyPart = freeze(B);

    // picnic basket (sags as a unit under load, so it stays separate)
    var BB = new TP._gl3.Builder(4096);
    var basketLook = TP.diyOption('basketLook', diy.basketLook);
    var wicker = colArr(basketLook.color), wickerDark = colArr(basketLook.color, 0.72);
    var basketH = basketLook.id === 'cooler' ? 7.6 : basketLook.id === 'rug' ? 3.4 : 6.4;
    var basketW = basketLook.id === 'rug' ? 16 : 13;
    BB.boxTop(7.5, basketH, basketW, wicker, wickerDark,
              basketLook.id === 'rug' ? 6 : 0);
    if (basketLook.id !== 'cooler' && basketLook.id !== 'rug') {
      for (var band = 0; band < 3; band++) {
        boxAt(BB, 0, -2 + band * 2.1, 0, 7.9, 0.85, basketW + 0.4, wickerDark, 0);
      }
      [-4.4, 0, 4.4].forEach(function (zz) {
        boxAt(BB, 0, 0, zz, 7.9, basketH + 0.4, 0.85, wickerDark, 0);
      });
    }
    BB.push(); BB.translate(-1.2, basketH / 2 + 0.7, 0); BB.rotateZ(0.22);
    BB.box(6.4, 1.1, basketW + 0.4, colArr(basketLook.lid),
           basketLook.id === 'wicker' || basketLook.id === 'rug' ? 6 : 4); BB.pop();
    var basketPart = freeze(BB);

    var wheelStyle = TP.diyOption('wheels', diy.wheels);
    function wheelPart(r, width) {
      var WB = new TP._gl3.Builder(8192);
      WB.push(); WB.translate(0, -r, 0);
      drawWheel(WB, 0, 0, r, width, 0, 0, racer.accent, wheelStyle);
      WB.pop();
      return freeze(WB);
    }
    var SB = new TP._gl3.Builder(4096);
    SB.rotateZ(-0.62);
    SB.push(); SB.rotateZ(Math.PI / 2); SB.torus(4.3, 0.62, 16, 6, carbon, 0); SB.pop();
    SB.box(0.7, 1.1, 7.6, carbon, 0);
    SB.box(0.7, 4.6, 1.1, carbon, 0);
    SB.push(); SB.rotateZ(Math.PI / 2); SB.cyl(1.5, 1.5, 1.0, 9, accent, 4, true); SB.pop();
    return { body: bodyPart, basket: basketPart,
             wheelF: wheelPart(model.wheelF, 4.6 * model.wheelW),
             wheelR: wheelPart(model.wheelR, 5.6 * model.wheelW),
             steering: freeze(SB) };
  }
  function kartParts(kart, plateUV) {
    var diy = TP.normalizeDiy(kart.diy);
    var key = kart.racer.id + ':' + kart.slot + ':' + (plateUV ? 'p' : 'n') + ':' +
              (kart.model ? kart.model.id : 'classic-1') + ':' +
              [diy.paint, diy.livery, diy.wheels, diy.wing, diy.basketLook].join(',');
    if (!partsCache[key]) {
      // garage cycling can mint many looks; keep the cache bounded
      if (Object.keys(partsCache).length > 28) partsCache = {};
      partsCache[key] = buildKartParts(kart, plateUV);
    }
    return partsCache[key];
  }

  // The full kart. opts: {time, elev, heading, plateUV, weather}
  // B opaque, T transparent, A additive builders.
  function drawKart3D(B, T, A, kart, opts) {
    var time = opts.time;
    var racer = kart.racer;
    var accent = colArr(racer.accent);
    var steer = clamp(kart.steerVis || 0, -1, 1);
    var speedN = clamp(Math.abs(kart.speed) / 340, 0, 1);
    var jolt = kart.jolt || 0;
    var bounce = Math.sin(time * 17 + kart.slot * 3.7) * 0.22 * speedN +
                 (kart.offAmount || 0) * Math.sin(time * 31 + kart.slot) * 0.55 * speedN +
                 Math.sin(time * 55 + kart.slot) * jolt * 0.9;
    // body roll follows the actual yaw rate (lateral load), not raw input
    var roll = clamp((kart.yawRate || 0) * speedN * 0.085 +
                     steer * (kart.driftBlend || 0) * 0.07 +
                     Math.sin(time * 48) * jolt * 0.10 * (kart.joltDir || 1), -0.32, 0.32);
    var pitch = clamp((kart.accelVis || 0) * 0.05 +
                      Math.cos(time * 52) * jolt * 0.05, -0.14, 0.14);
    var parts = kartParts(kart, opts.plateUV);

    // soft blob shadow (plus a coloured underglow while boosting)
    var flatBasis = { x: [Math.cos(opts.heading), 0, Math.sin(opts.heading)], y: [0, 1, 0],
                      z: [-Math.sin(opts.heading), 0, Math.cos(opts.heading)] };
    T.push();
    T.setBasis([kart.x, opts.elev + 0.35, kart.y], flatBasis.x, flatBasis.y, flatBasis.z);
    T.scale(1.25, 1, 0.95);
    T.disc(17, 18, [0.02, 0.03, 0.02, 0.38], 0);
    T.pop();
    if (kart.boostTimer > 0 || kart.shieldTimer > 0) {
      A.push();
      A.setBasis([kart.x, opts.elev + 0.6, kart.y], flatBasis.x, flatBasis.y, flatBasis.z);
      A.scale(1.15, 1, 0.9);
      A.disc(14, 18, kart.boostTimer > 0 ? [0.25, 0.55, 1.0, 0.16] : [0.3, 0.8, 1.0, 0.13], 5);
      A.pop();
    }

    var basis = { x: flatBasis.x.slice(), y: [0, 1, 0], z: flatBasis.z.slice() };
    basisRot(basis, 0, roll);
    basisRot(basis, 2, pitch);
    var origin = [kart.x, opts.elev + bounce, kart.y];
    B.copyFrom(parts.body.a, parts.body.n, origin, basis.x, basis.y, basis.z);

    // basket, sagging and tilting under its real kilogram load
    var sag = Math.min(2.4, kart.basketKg * 0.30);
    var basketBasis = basisCompose(basis, basisRot(basisIdentity(), 2, 0.10 + sag * 0.05));
    var model = kart.model || TP.modelById(null);
    var basketOrigin = originMap(origin, basis,
      [-21.5 * model.len, 13.6 + (model.ride - 1) * 3.2 - sag, 0]);
    B.copyFrom(parts.basket.a, parts.basket.n, basketOrigin,
               basketBasis.x, basketBasis.y, basketBasis.z);
    // items poking out of the basket
    B.push();
    B.setBasis(basketOrigin, basketBasis.x, basketBasis.y, basketBasis.z);
    kart.basket.forEach(function (id, bi) {
      var item = TP.itemById(id);
      B.push();
      B.translate(-1.6 + (bi % 2) * 2.6, 4.6 + Math.sin(time * 9 + bi * 2 + kart.slot) * 0.25,
                  -4.2 + bi * 3.4);
      B.sphere(1.9, 9, 6, colArr(item.color), 4);
      B.pop();
    });
    B.pop();

    // wheels: front pair steers, all four spin
    var spin = kart.wheelSpin || 0;
    [[parts.wheelF, 12.5 * model.len, model.wheelF, 11.3 * model.wid, steer * 0.46 * (1 - speedN * 0.38)],
     [parts.wheelF, 12.5 * model.len, model.wheelF, -11.3 * model.wid, steer * 0.46 * (1 - speedN * 0.38)],
     [parts.wheelR, -12.8 * model.len, model.wheelR, 11.6 * model.wid, 0],
     [parts.wheelR, -12.8 * model.len, model.wheelR, -11.6 * model.wid, 0]].forEach(function (w) {
      var local = basisIdentity();
      basisRot(local, 1, w[4]);
      basisRot(local, 2, -spin);
      var wb = basisCompose(basis, local);
      var wo = originMap(origin, basis, [w[1], w[2], w[3]]);
      B.copyFrom(w[0].a, w[0].n, wo, wb.x, wb.y, wb.z);
    });
    // steering wheel turns with the driver's input
    var steerBasis = basisCompose(basis, basisRot(basisIdentity(), 0, steer * 0.85));
    var steerOrigin = originMap(origin, basis, [6.5, 15.6, 0]);
    B.copyFrom(parts.steering.a, parts.steering.n, steerOrigin,
               steerBasis.x, steerBasis.y, steerBasis.z);
    // fluttering scarf (dynamic ribbon)
    B.push();
    B.setBasis(origin, basis.x, basis.y, basis.z);
    var prev = [-5.1, 19.1, 0];
    for (var si = 0; si < 4; si++) {
      var nxt = [prev[0] - 2.6,
                 prev[1] + Math.sin(time * 11 + si * 1.4 + kart.slot) * 0.9 - si * 0.25,
                 Math.sin(time * 9 + si * 1.1) * 0.8];
      B.quad([prev[0], prev[1] + 0.9, prev[2] - 1.5], [prev[0], prev[1] + 0.9, prev[2] + 1.5],
             [nxt[0], nxt[1] + 0.7, nxt[2] + 1.3], [nxt[0], nxt[1] + 0.7, nxt[2] - 1.3],
             accent, 0);
      prev = nxt;
    }
    // headlights (lit at dusk / in rain)
    var lit = opts.weather === 'dusk' || opts.weather === 'rain';
    [-1, 1].forEach(function (side) {
      B.push(); B.translate(19.9, 7.4, side * 4.6);
      B.sphere(1.25, 9, 6, lit ? colArr('#fff3b0') : colArr('#dfe8f2'), lit ? 5 : 4);
      B.pop();
    });
    B.pop();
    if (lit) {
      A.push();
      A.setBasis(origin, basis.x, basis.y, basis.z);
      [-1, 1].forEach(function (side) {
        A.push(); A.translate(20, 7.4, side * 4.6); A.rotateZ(Math.PI / 2 + 0.10);
        A.cyl(0.4, 6.5, 34, 9, [1.0, 0.9, 0.55, 0.08], 5, false);
        A.pop();
      });
      A.pop();
    }

    // ---- transparent / additive effects in kart space ----
    T.push();
    T.setBasis([kart.x, opts.elev, kart.y], flatBasis.x, flatBasis.y, flatBasis.z);
    if (kart.shieldTimer > 0) {
      var pulse = 1 + Math.sin(time * 6 + kart.slot) * 0.03;
      T.push(); T.translate(-2, 11, 0); T.scale(1.25 * pulse, 0.95 * pulse, 1.05 * pulse);
      T.sphere(17, 15, 10, [0.45, 0.85, 1.0, 0.18], 4);
      T.pop();
      T.push(); T.translate(-2, 11, 0); T.rotateX(Math.PI / 2);
      T.torus(19.5, 0.5, 26, 5, [0.6, 0.95, 1.0, 0.5], 5);
      T.pop();
    }
    if (kart.magnetTimer > 0) {
      for (var ring = 0; ring < 2; ring++) {
        var rr = 14 + ((time * 26 + ring * 11) % 22);
        T.push(); T.translate(0, 2.2, 0); T.rotateY(time * 2 + ring);
        T.torus(rr, 0.55, 28, 5, [0.75, 0.45, 1.0, 0.5 * (1 - (rr - 14) / 22)], 5);
        T.pop();
      }
    }
    if (kart.stormTimer > 0) {
      var cloud = colArr('#454e66');
      [[-6, 34, 0, 8], [2, 37, -3, 10], [9, 34, 3, 7.5], [0, 32, 6, 7]].forEach(function (s) {
        T.push(); T.translate(s[0], s[1], s[2]); T.scale(1.25, 0.62, 1);
        T.sphere(s[3], 10, 7, [cloud[0], cloud[1], cloud[2], 0.96], 0);
        T.pop();
      });
    }
    T.pop();

    if (kart.boostTimer > 0) {
      // twin nitro flames in the DIY flame colour, flickering length
      var flame = TP.diyOption('flame', TP.normalizeDiy(kart.diy).flame);
      A.push();
      A.setBasis([kart.x, opts.elev, kart.y], flatBasis.x, flatBasis.y, flatBasis.z);
      (model.exhaust === 1 ? [0] : [-1, 1]).forEach(function (side) {
        var flick = 0.82 + Math.sin(time * 47 + kart.slot * 5 + side * 2) * 0.18 +
                    Math.sin(time * 31 + side) * 0.10;
        var len = (kart.boostTimer > 1.1 ? 30 : 23) * flick;
        var ex = -21.5 * model.len, ey = 8.7 + (model.ride - 1) * 3.2;
        A.push(); A.translate(ex - len / 2, ey, side * 4.25); A.rotateZ(-Math.PI / 2);
        A.cyl(0.25, 2.5, len, 9, [flame.sheath[0], flame.sheath[1], flame.sheath[2], 0.42], 5, false);
        A.pop();
        A.push(); A.translate(ex - len * 0.34, ey, side * 4.25); A.rotateZ(-Math.PI / 2);
        A.cyl(0.15, 1.55, len * 0.68, 9, [flame.core[0], flame.core[1], flame.core[2], 0.72], 5, false);
        A.pop();
        A.push(); A.translate(ex - 1, ey, side * 4.25);
        A.sphere(2.1, 9, 6, [0.75, 0.9, 1.0, 0.8], 5);
        A.pop();
      });
      A.pop();
    }
  }

  // ---------- particles ----------
  function Particles() { this.list = []; }
  Particles.prototype.spawn = function (p) {
    if (this.list.length > 1400) this.list.splice(0, this.list.length - 1400);
    this.list.push(p);
  };
  Particles.prototype.burst = function (x, y, z, color, n, speed, life, size, opts) {
    opts = opts || {};
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var up = (Math.random() - 0.25) * (opts.up == null ? 1 : opts.up);
      var sp = speed * (0.35 + Math.random() * 0.85);
      this.spawn({
        x: x, y: y, z: z,
        vx: Math.cos(a) * sp + (opts.vx || 0), vy: up * sp * 0.8 + (opts.vy || 0),
        vz: Math.sin(a) * sp + (opts.vz || 0),
        life: life * (0.6 + Math.random() * 0.8), maxLife: life,
        size: size * (0.7 + Math.random() * 0.7), grow: opts.grow || 0,
        color: color, alpha: opts.alpha == null ? 0.9 : opts.alpha,
        grav: opts.grav == null ? -26 : opts.grav, drag: opts.drag || 0.6,
        additive: opts.additive !== false, spin: Math.random() * 6.28,
      });
    }
  };
  Particles.prototype.update = function (dt) {
    var list = this.list;
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list.splice(i, 1); continue; }
      var keep = Math.exp(-p.drag * dt);
      p.vx *= keep; p.vz *= keep;
      p.vy = p.vy * keep + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.6) { p.y = 0.6; p.vy = Math.abs(p.vy) * 0.35; }
      p.size += p.grow * dt;
    }
  };
  Particles.prototype.draw = function (B, right, up, additive) {
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      if (!!p.additive !== additive) continue;
      var fade = clamp(p.life / (p.maxLife * 0.55), 0, 1);
      var col = [p.color[0], p.color[1], p.color[2], p.alpha * fade];
      var s = p.size;
      var rx = right[0] * s, ry = right[1] * s, rz = right[2] * s;
      var ux = up[0] * s, uy = up[1] * s, uz = up[2] * s;
      B.quadUV([p.x - rx - ux, p.y - ry - uy, p.z - rz - uz],
               [p.x + rx - ux, p.y + ry - uy, p.z + rz - uz],
               [p.x + rx + ux, p.y + ry + uy, p.z + rz + uz],
               [p.x - rx + ux, p.y - ry + uy, p.z - rz + uz],
               [0, 0, 1, 1], col, 10);
    }
  };

  TP.drawKart3D = drawKart3D;
  TP.Particles = Particles;
  TP._kartParts = kartParts;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
