"use strict";
// the v11 desk, redrawn in real characters. the shapes, the ray tests and the camera come from archived/personal-site-v11/desk.js
(() => {
  const Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1,0,0, 0,c,-s, 0,s,c]; };
  const Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c,0,s, 0,1,0, -s,0,c]; };
  const Rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c,-s,0, s,c,0, 0,0,1]; };
  const mul = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i*3]*B[j] + A[i*3+1]*B[3+j] + A[i*3+2]*B[6+j]); return r; };
  const apply = (M, v) => [M[0]*v[0]+M[1]*v[1]+M[2]*v[2], M[3]*v[0]+M[4]*v[1]+M[5]*v[2], M[6]*v[0]+M[7]*v[1]+M[8]*v[2]];
  const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0]/l, v[1]/l, v[2]/l]; };
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const I = [1,0,0, 0,1,0, 0,0,1];


  // each thing on the desk: its link, the line it says and its hue
  const ITEMS = window.DESK, GROUPS = ["desk", "decor", ...ITEMS.map(t => t.id), "model", "coffee"], G = Object.fromEntries(GROUPS.map((k, i) => [k, i])), F = {};
  const prims = [];
  // alb is how light the surface is in the dithered drawing; fam is its ANSI colour
  const part = type => (g, mat, fam, alb, c, s, M = I, extra = null) => {
    const p = Object.assign({type, g: g ?? G.decor, mat, fam: F[fam], alb, c, s, M}, extra);
    prims.push(p);
    return p;
  };
  const box = part(0), ell = part(1), cyl = part(2), shoe = part(3), plate = part(4);

  // a rotation whose local y axis points along v
  const alongY = v => {
    const y = norm(v), x = norm(cross(y, Math.abs(y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), z = cross(x, y);
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  };
  // pieces more than one scene uses
  function laptop(g, c, rot) {
    const Rb = Ry(rot), tilt = 0.26, scrH = 0.34;
    box(g, "keys", "laptop", 0.8, c, [0.5, 0.025, 0.33], Rb);
    const hinge = add(c, apply(Rb, [0, 0.025, -0.33]));
    const top = add(hinge, apply(Rb, [0, 2*scrH*Math.cos(tilt), -2*scrH*Math.sin(tilt)]));
    const screenC = add(hinge, apply(Rb, [0, scrH*Math.cos(tilt), -scrH*Math.sin(tilt)]));
    box(g, "screen", "laptop", 0.6, screenC, [0.5, scrH, 0.014], mul(Rb, Rx(-tilt)));
    return {hinge, top};
  }
  function mug(x, z) {
    cyl(G.coffee, "mug", "green", 0.85, [x, 0.15, z], [0.13, 0.15]);
    ell(G.coffee, "mug", "green", 0.85, [x-0.14, 0.16, z], [0.035, 0.08, 0.04]);
    return [x, 0.31, z];
  }
  const penAt = (g, fam, alb, c, rot, len = 0.3, r = 0.026) => cyl(g, "pen", fam, alb, c, [r, len], mul(Ry(rot), Rz(Math.PI / 2)));

  // a pivot the bobblehead's head rocks about, and the pieces that rock with it
  const BOBS = [];
  const PROJECTS = {
    // two hot cross buns, iced with a cross
    "hot-cross-buns"(g, x, z, r) {
      ell(g, "bun", "bun", 0.55, [x, 0.06, z], [0.15, 0.085, 0.14], Ry(r));
      ell(g, "bun", "bun", 0.55, add([x, 0.05, z], apply(Ry(r), [0.2, 0, -0.1])), [0.11, 0.07, 0.105], Ry(r + 0.7));
      return [x + 0.05, 0.16, z];
    },
    // a sea kayak with its paddle laid across the cockpit
    "sea-kayak"(g, x, z, r) {
      ell(g, "kayak", "red", 0.5, [x, 0.035, z], [0.36, 0.055, 0.075], Ry(r));
      const pr = r + 0.55, dir = apply(Ry(pr), [1, 0, 0]);
      cyl(g, "pen", "ink", 0.2, [x, 0.098, z], [0.008, 0.2], mul(Ry(pr), Rz(Math.PI / 2)));
      for (const sd of [-1, 1]) ell(g, "blade", "ochre", 0.75, add([x, 0.098, z], dir.map(v => v * sd * 0.22)), [0.055, 0.006, 0.026], Ry(pr));
      return [x, 0.12, z];
    },
    // Yuho: a round lilac head on two long legs, with a briefcase at its feet
    yuho(g, x, z, r) {
      const R = Ry(r), at = v => add([x, 0, z], apply(R, v));
      for (const sd of [-1, 1]) {
        cyl(g, "leg", "lilac", 0.72, at([sd*0.032, 0.13, 0]), [0.016, 0.12], R);
        ell(g, "leg", "lilac", 0.72, at([sd*0.036, 0.014, 0.018]), [0.03, 0.016, 0.036], R);
      }
      ell(g, "yuhead", "lilac", 0.72, at([0, 0.32, 0]), [0.105, 0.08, 0.085], R);
      box(g, "case", "brown", 0.3, at([0.12, 0.052, 0.02]), [0.06, 0.05, 0.022], R);
      box(g, "case", "brown", 0.3, at([0.12, 0.108, 0.02]), [0.022, 0.006, 0.006], R);
      return at([0, 0.44, 0]);
    },
    // Skill Hunter: a book whose cover has a dark panel with a gold glyph and pale claw marks
    "skill-hunter"(g, x, z, r) {
      box(g, "hunter", "maroon", 0.35, [x, 0.028, z], [0.19, 0.028, 0.26], Ry(r));
      return [x, 0.06, z];
    },
    // Goodman: a lawyer bobblehead in a suit and tie, on a round base
    goodman(g, x, z, r) {
      const R = Ry(r), at = v => add([x, 0, z], apply(R, v));
      cyl(g, "sole", "ink", 0.2, [x, 0.012, z], [0.075, 0.012]);
      ell(g, "suit", "suit", 0.45, at([0, 0.1, 0]), [0.058, 0.078, 0.042], R);
      cyl(g, "skin", "skin", 0.85, at([0, 0.185, 0]), [0.014, 0.014], R);
      const head = [
        ell(g, "face", "skin", 0.85, at([0, 0.265, 0]), [0.074, 0.08, 0.07], R),
        ell(g, "sole", "ink", 0.15, at([0, 0.3, -0.014]), [0.072, 0.055, 0.062], R),
      ];
      BOBS.push({prims: head, pivot: at([0, 0.19, 0]), r});
      return at([0, 0.42, 0]);
    },
  };

  const RECORD = {
    trophy(g, x, z, r, k = 1) {
      const R = Ry(r), at = v => add([x, 0, z], apply(R, v.map(t => t * k))), sz = v => v.map(t => t * k);
      // a dark plinth, a thin stem, a deep cup with a handle on each side
      box(g, "sole", "ink", 0.2, at([0, 0.03, 0]), sz([0.09, 0.03, 0.09]), R);
      box(g, "trophy", "ochre", 0.74, at([0, 0.07, 0]), sz([0.06, 0.01, 0.06]), R);
      cyl(g, "trophy", "ochre", 0.74, at([0, 0.13, 0]), sz([0.016, 0.05]), R);
      ell(g, "trophy", "ochre", 0.74, at([0, 0.235, 0]), sz([0.105, 0.075, 0.105]), R);
      cyl(g, "cup", "ochre", 0.74, at([0, 0.3, 0]), sz([0.105, 0.065]), R);
      for (const sd of [-1, 1]) ell(g, "trophy", "ochre", 0.74, at([sd * 0.13, 0.28, 0]), sz([0.045, 0.06, 0.014]), R);
      return at([0, 0.47, 0]);
    }};
  const CUP = [0.64, 1.38];
  const SCENES = {
    home() {
      const {hinge, top} = laptop(G.work, [-0.2, 0.025, -0.32], 0.12);
      // three books, stacked a little crooked
      const [bx, bz] = [1.08, -0.62];
      box(G.wiki, "book", "red", 0.5, [bx, 0.06, bz], [0.34, 0.06, 0.25], Ry(0.1));
      box(G.wiki, "book", "blue", 0.62, [bx-0.02, 0.17, bz+0.02], [0.31, 0.05, 0.23], Ry(-0.16));
      const tome = {book: box(G.wiki, "book", "ochre", 0.74, [bx+0.02, 0.275, bz], [0.32, 0.055, 0.24], Ry(0.24)), cover: box(G.wiki, "cover", "ochre", 0.6, [bx+0.02, 0.33, bz], [0.32, 0.006, 0.24], Ry(0.24), {hide: true})};
      // a small chalk bag on its side, with a little chalk run out of its mouth
      const lie = norm([0.86, 0, 0.5]), pouch = {at: [-1.1, 0, 0.14], F: [lie[0], 0, -lie[2], 0, 1, 0, lie[2], 0, lie[0]]}, from = (along, y, side = 0) => add(pouch.at, apply(pouch.F, [along, y, side]));
      cyl(G.climbing, "bag", "magenta", 0.62, from(0, 0.145), [0.14, 0.13], alongY(lie)); cyl(G.climbing, "fleece", "paper", 0.97, from(0.15, 0.155), [0.155, 0.032], alongY(lie));
      ell(G.climbing, "chalk", "paper", 1, from(0.22, 0.04), [0.11, 0.06, 0.1], Ry(-0.53)); ell(G.climbing, "chalk", "paper", 1, from(0.35, 0.008), [0.13, 0.035, 0.1], Ry(-0.53));
      const mugTop = mug(-1.3, -0.72);
      // an open notebook with a pen lying on it
      const [nx, nz, ny] = [0.24, 0.5, -0.18];
      box(G.writing, "notebook", "paper", 0.97, [nx, 0.012, nz], [0.36, 0.012, 0.25], Ry(ny));
      const pad = {at: [nx, 0.026, nz], M: Ry(ny), pen: penAt(G.writing, "ink", 0.2, [nx+0.08, 0.05, nz-0.02], ny + 0.58), leaves: [0, 1, 2, 3].map(() => box(G.writing, "leaf", "paper", 0.97, [nx, 0.026, nz], [0.17, 0.002, 0.235], Ry(ny), {hide: true}))};
      // an envelope
      const [ex, ez, ey] = [-0.9, 0.86, 0.22];
      const ask = {hide: true}, letter = {env: box(G.mail, "envelope", "paper", 0.95, [ex, 0.012, ez], [0.3, 0.012, 0.19], Ry(ey)), at: [ex, 0.012, ez], ry: ey,
        half: [-1, 1].map(() => box(G.mail, "fold", "paper", 0.95, [ex, 0.012, ez], [0.095, 0.006, 0.3], I, ask)), wing: [[-1, 0], [0, 1]].map(([a, b]) => plate(G.mail, "fold", "paper", 0.97, [ex, 0.012, ez], [0.19, 0.004, 0.32], I, {a, b, ...ask})), keel: plate(G.mail, "keel", "paper", 0.55, [ex, 0.012, ez], [0.1, 0.004, 0.32], I, {a: 0, b: 1, ...ask})};
      // a running shoe, toe towards the right
      const [rx, rz] = [1.24, 0.48];
      shoe(G.running, "shoe", "cyan", 0.5, [rx, 0.23, rz], [0.46, 0.23, 0.165], Ry(0.1));
      // a Manila envelope near the front, with the resume inside it
      const [qx, qz] = [-0.22, 1.02];
      const folder = {at: [qx, 0, qz], M: Ry(0.12)}; box(G.resume, "manila", "ochre", 0.7, [qx, 0.014, qz], [0.21, 0.014, 0.29], folder.M); folder.sheet = box(G.resume, "resume", "paper", 0.97, [qx, 0.014, qz], [0.18, 0.003, 0.26], folder.M); folder.flap = box(G.resume, "flap", "ochre", 0.62, [qx, 0.032, qz], [0.21, 0.003, 0.075], folder.M);
      // a trophy at the front right, for education, experience and awards
      const trophyTop = RECORD.trophy(G.about, ...CUP, 0.2, 1.1);
      return {
        anchors: {about: trophyTop, resume: [qx, 0.01, qz], work: top, wiki: [bx, 0.34, bz], writing: [nx, 0.03, nz], mail: [ex, 0.03, ez], climbing: from(0, 0.32), running: [rx, 0.26, rz]},
        mug: mugTop, screen: [hinge, top], letter, folder, tome, pad, pouch, run: [rx, 0, rz], chalk: from(0.24, 0.06),
      };
    }
  };
  function measure(p) {
    const h = [p.s[0], p.s[1], p.s[p.type === 2 ? 0 : 2]];
    p.radius = Math.hypot(h[0], h[1], h[2]);
    p.corners = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) p.corners.push(add(p.c, apply(p.M, [sx*h[0], sy*h[1], sz*h[2]])));
  }
  // a running shoe seen from the side: the sole's underside, its top, and the line from heel tab to toe. u runs heel to toe, heights are 0 to 1
  const TOPLINE = [[-1, 0.56], [-0.96, 0.6], [-0.9, 1], [-0.8, 0.94], [-0.66, 0.82], [-0.45, 0.78], [-0.27, 0.86], [-0.14, 1], [0.08, 0.92], [0.34, 0.78], [0.6, 0.69], [0.8, 0.64], [0.92, 0.56], [1, 0.46]];
  const under_ = u => u > 0.2 ? (u - 0.2) ** 2 * 0.42 : u < -0.55 ? (u + 0.55) ** 2 * 0.95 : 0, soleTop = u => 0.46 - 0.05 * u + (u > 0.55 ? (u - 0.55) ** 2 * 0.3 : u < -0.6 ? (u + 0.6) ** 2 * 0.5 : 0), plan = u => Math.sqrt(Math.max(0, 1 - u ** 6)) * (0.8 + 0.18 * Math.cos((u - 0.45) * 2.4));
  const topline = u => { let n = 1; while (n < TOPLINE.length - 1 && TOPLINE[n][0] < u) n++; const [a, b] = TOPLINE[n - 1], [c, d] = TOPLINE[n], t = clamp((u - a) / (c - a), 0, 1); return b + (d - b) * t * t * (3 - 2 * t); };
  const LINES = [under_, soleTop, topline, plan].map(f => Float32Array.from({length: 257}, (_, i) => f(i / 128 - 1)));   // looked up, since each ray asks many times
  const inShoe = (s, x, y, z) => { const u = x / s[0], v = (y / s[1] + 1) / 2, i = Math.round((clamp(u, -1, 1) + 1) * 128), st = LINES[1][i], tp = LINES[2][i], e = clamp((v - st) / Math.max(0.01, tp - st), 0, 1), W = LINES[3][i] * (v < st ? 1 : 0.84 * Math.sqrt(1 - 0.74 * e * e * Math.sqrt(e))); return Math.max((LINES[0][i] - v) * 2 * s[1], (v - tp) * 2 * s[1], Math.abs(z) - W * s[2]); };
  const EPS = 1e-4, TN = [0,0,0], TP = [0,0,0];
  function hitPrim(p, ox, oy, oz, dx, dy, dz) {
    const M = p.M, rx = ox-p.c[0], ry = oy-p.c[1], rz = oz-p.c[2];
    const lox = M[0]*rx+M[3]*ry+M[6]*rz, loy = M[1]*rx+M[4]*ry+M[7]*rz, loz = M[2]*rx+M[5]*ry+M[8]*rz;
    const ldx = M[0]*dx+M[3]*dy+M[6]*dz, ldy = M[1]*dx+M[4]*dy+M[7]*dz, ldz = M[2]*dx+M[5]*dy+M[8]*dz;
    const s = p.s;
    let t = Infinity;
    if (p.type === 4) {   // a thin triangle: its nose at -z, its tail edge from a to b at +z
      if (Math.abs(ldy) < 1e-9) return Infinity; t = -loy / ldy; const x = lox + ldx * t, z = loz + ldz * t, f = (z / s[2] + 1) / 2; if (t < EPS || f < 0 || f > 1 || x < p.a * s[0] * f || x > p.b * s[0] * f) return Infinity; TN[0] = TN[2] = 0; TN[1] = ldy > 0 ? -1 : 1;
    } else if (p.type === 0 || p.type === 3) {
      // slab test, one axis at a time, without allocating
      let tn = -Infinity, tf = Infinity, ax = 0, sg = 0, t1, t2, sign;
      if (Math.abs(ldx) < 1e-12) { if (Math.abs(lox) > s[0]) return Infinity; }
      else { t1 = (-s[0]-lox)/ldx; t2 = (s[0]-lox)/ldx; sign = -1; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; sign = 1; }
             if (t1 > tn) { tn = t1; ax = 0; sg = sign; } if (t2 < tf) tf = t2; }
      if (Math.abs(ldy) < 1e-12) { if (Math.abs(loy) > s[1]) return Infinity; }
      else { t1 = (-s[1]-loy)/ldy; t2 = (s[1]-loy)/ldy; sign = -1; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; sign = 1; }
             if (t1 > tn) { tn = t1; ax = 1; sg = sign; } if (t2 < tf) tf = t2; }
      if (tn > tf) return Infinity;
      if (Math.abs(ldz) < 1e-12) { if (Math.abs(loz) > s[2]) return Infinity; }
      else { t1 = (-s[2]-loz)/ldz; t2 = (s[2]-loz)/ldz; sign = -1; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; sign = 1; }
             if (t1 > tn) { tn = t1; ax = 2; sg = sign; } if (t2 < tf) tf = t2; }
      if (tn > tf || tn < EPS) return Infinity;
      t = tn; TN[0] = TN[1] = TN[2] = 0; TN[ax] = sg;
      if (p.type === 3) { const d = Math.max((tf - tn) / 24, 0.022), at = q => inShoe(s, lox + ldx * q, loy + ldy * q, loz + ldz * q); let a = tn, b = tn; while (b <= tf && at(b) > 0) { a = b; b += d; } if (b > tf) return Infinity; for (let n = 0; n < 5; n++) { const m = (a + b) / 2; if (at(m) > 0) a = m; else b = m; } t = b;
        const x = lox + ldx * t, y = loy + ldy * t, z = loz + ldz * t, e = 0.004, gx = inShoe(s, x + e, y, z) - inShoe(s, x - e, y, z), gy = inShoe(s, x, y + e, z) - inShoe(s, x, y - e, z), gz = inShoe(s, x, y, z + e) - inShoe(s, x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; TN[0] = gx / l; TN[1] = gy / l; TN[2] = gz / l; }
    } else if (p.type === 1) {
      const qx = lox/s[0], qy = loy/s[1], qz = loz/s[2], ex = ldx/s[0], ey = ldy/s[1], ez = ldz/s[2];
      const a = ex*ex+ey*ey+ez*ez, b = qx*ex+qy*ey+qz*ez, c = qx*qx+qy*qy+qz*qz-1, disc = b*b-a*c;
      if (disc < 0) return Infinity;
      t = (-b - Math.sqrt(disc)) / a;
      if (t < EPS) return Infinity;
      const px = lox+ldx*t, py = loy+ldy*t, pz = loz+ldz*t;
      const nx = px/(s[0]*s[0]), ny = py/(s[1]*s[1]), nz = pz/(s[2]*s[2]), l = Math.hypot(nx, ny, nz);
      TN[0] = nx/l; TN[1] = ny/l; TN[2] = nz/l;
    } else {
      const r = s[0], h = s[1];
      const a = ldx*ldx+ldz*ldz;
      if (a > 1e-12) {
        const b = lox*ldx+loz*ldz, c = lox*lox+loz*loz-r*r, disc = b*b-a*c;
        if (disc >= 0) {
          const ts = (-b - Math.sqrt(disc)) / a, y = loy+ldy*ts;
          if (ts > EPS && Math.abs(y) <= h) { t = ts; TN[0] = (lox+ldx*ts)/r; TN[1] = 0; TN[2] = (loz+ldz*ts)/r; }
        }
      }
      if (Math.abs(ldy) > 1e-12) for (let side = 1; side >= -1; side -= 2) {
        const tc = (side*h-loy)/ldy;
        if (tc > EPS && tc < t) {
          const x = lox+ldx*tc, z = loz+ldz*tc;
          if (x*x+z*z <= r*r) { t = tc; TN[0] = 0; TN[1] = side; TN[2] = 0; }
        }
      }
      if (t === Infinity) return Infinity;
    }
    TP[0] = lox+ldx*t; TP[1] = loy+ldy*t; TP[2] = loz+ldz*t;
    return t;
  }

  const FOV = 0.6, TANH = Math.tan(FOV / 2);
  const camBasis = (az, el) => {
    const fwd = norm([-Math.sin(az)*Math.cos(el), -Math.sin(el), -Math.cos(az)*Math.cos(el)]);
    const right = norm(cross(fwd, [0, 1, 0]));
    return {fwd, right, up: cross(right, fwd)};
  };
  const project = (cam, w) => {
    const rel = [w[0]-cam.pos[0], w[1]-cam.pos[1], w[2]-cam.pos[2]], z = dot(rel, cam.fwd);
    return {z, x: dot(rel, cam.right) / z / (cam.asp*TANH) + cam.ox, y: dot(rel, cam.up) / z / TANH + cam.oy};
  };
  const camAt = (az, el, d) => {
    const b = camBasis(az, el);
    return {...b, pos: [TARGET[0]-b.fwd[0]*d, TARGET[1]-b.fwd[1]*d, TARGET[2]-b.fwd[2]*d]};
  };

  const $ = s => document.querySelector(s), stage = $("#desk"), cv = $("#ascii"), ctx = cv.getContext("2d"), root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)");
  box(G.desk, "desk", "desk", 1, [0, -0.06, 0], [6, 0.06, 6]);
  const scene = SCENES.home(), TARGET = [0, 0.12, 0.12];
  // where the flap and the sheet are, from shut (0) to fully out (1)
  function poseFolder(open, out) { const {at, M, flap, sheet} = scene.folder, put = (p, v, R) => { p.c = add(at, apply(M, v)); p.M = R; measure(p); }, ph = -open * 2.9, o = apply(Rx(ph), [0, 0, 0.075]); put(flap, [0, 0.032 + o[1], -0.29 + o[2]], mul(M, Rx(ph))); const e = clamp(out * 1.7, 0, 1), up = clamp(out * 1.7 - 0.7, 0, 1), up2 = up * up * (3 - 2 * up); put(sheet, [0, 0.014 + 0.36 * up2, -0.58 * e + 0.16 * up2], mul(M, Rx(0.85 * up2))); }
  poseFolder(0, 0); for (const p of prims) { measure(p); p.y0 = p.c[1]; p.rest = {c: p.c, M: p.M, s: p.s, hide: p.hide, corners: p.corners}; }
  const L0 = norm([-0.55, 1, 0.5]); let L = L0; const hop = GROUPS.map(() => ({y: 0, v: 0, a: 1})), S = {az: 0.28, turn: calm.matches ? 0 : -0.9, vel: 0, roll: 0, hot: -1, t: 0, over: 0, slow: false, trace: true, draw: true};
  const dark = () => root.dataset.palette === "dark";

  // ---------- characters: every printable one, described by how much ink falls in each of 2 x 4 squares ----------
  const FACE = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace', RAMP = " .:-=+*#%@", CHARS = [...new Set(RAMP + "'\",;~^_!|/\\()[]{}<>LJTYV7#")], EDGES = CHARS.length;   // even surfaces use the ramp, edges use whichever shape fits
  const SHAPES = (() => {
    const w = 24, h = 48, c = document.createElement("canvas"), x = c.getContext("2d", {willReadFrequently: true}); c.width = w; c.height = h; x.font = `600 40px ${FACE}`; x.textAlign = "center"; x.textBaseline = "middle";
    const all = CHARS.slice(0, EDGES).map(ch => { x.clearRect(0, 0, w, h); x.fillText(ch, w / 2, h / 2 + 1); const d = x.getImageData(0, 0, w, h).data, v = new Float32Array(8); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) v[(j / 12 | 0) * 2 + (i / 12 | 0)] += d[(j * w + i) * 4 + 3] / 255 / 144; return v; });
    const top = Math.max(...all.map(v => v.reduce((a, b) => a + b) / 8)); return all.map(v => v.map(n => Math.min(1, n / top * 0.92)));
  })();
  const best = new Uint8Array(65536).fill(255);   // four levels in each square: 65,536 possible cells, each matched once
  const match = key => { if (best[key] !== 255) return best[key]; let b = 0, bd = 1e9; SHAPES.forEach((s, n) => { let d = 0, sum = 0; for (let q = 0; q < 8; q++) { const e = (key >> (q * 2) & 3) / 3 - s[q]; d += e * e; sum += e; } d += sum * sum * 0.12; if (d < bd) { bd = d; b = n; } }); return best[key] = b; };
  const sheets = {};
  const sheet = col => sheets[col + S.cw + S.dpr] ||= (() => { const c = document.createElement("canvas"), k = S.dpr, w = Math.round(S.cw * k), h = Math.round(S.ch * k); c.width = w * CHARS.length; c.height = h; const x = c.getContext("2d"); x.font = `600 ${S.cw * k / 0.602}px ${FACE}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = col; CHARS.forEach((ch, i) => x.fillText(ch, (i + 0.5) * w, h / 2 + k * 0.5)); return c; })();

  // ---------- layout ----------
  function layout() {
    const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return; S.dpr = Math.min(3, devicePixelRatio || 1); S.phone = W < 760; const f = S.phone ? $("footer").offsetHeight / H * 0.86 : $("footer").offsetHeight / H;
    const cw = Math.max(S.phone ? 3.6 : 5, Math.min(6.5, W / 215)); S.cw = Math.round(cw * S.dpr) / S.dpr; S.ch = S.cw * 2;
    S.nx = Math.floor(W / S.cw); S.ny = Math.floor(H / S.ch); S.W = S.nx * S.cw; S.H = S.ny * S.ch; S.cols = S.nx * 2; S.rows = S.ny * 4; S.asp = S.W / S.H; S.el = S.phone ? 0.86 : 0.6;
    cv.width = Math.round(S.W * S.dpr); cv.height = Math.round(S.H * S.dpr); cv.style.width = S.W + "px"; cv.style.height = S.H + "px";
    // stand far enough back that the desk fits whichever way it is turned
    const pts = prims.slice(1).filter(p => !p.hide).flatMap(p => p.corners).concat([[-1.3, 0.75, -0.72]]); let lo = 3, hi = 30;
    for (let it = 0; it < 18; it++) { const d = (lo + hi) / 2; let ok = true; for (let a = 0; a < 6.28 && ok; a += 0.35) { const cam = {...camAt(a, S.el, d, TARGET), asp: S.asp, ox: 0, oy: 0}; ok = pts.every(w => { const q = project(cam, w); return Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97 * (1 - f); }); } if (ok) hi = d; else lo = d; }
    let y0 = 9, y1 = -9; for (let a = 0; a < 6.28; a += 0.35) for (const w of pts) { const q = project({...camAt(a, S.el, hi), asp: S.asp, ox: 0, oy: 0}, w); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } S.oy = f - (y0 + y1) / 2; S.dist = hi * Math.max(S.phone ? 1 : 0.86, (y1 - y0) / (1.92 * (1 - f))); const n = S.cols * S.rows; S.ink = new Float32Array(n); S.id = new Int16Array(n); S.far = new Float32Array(n); S.who = new Int8Array(n); S.trace = S.draw = true;
  }

  // ---------- the picture: one ray for each square of each character ----------
  const lap = prims.find(p => p.mat === "screen"), V = {id: null, k: 0, spin: 0.5, box: null, model: []};
  function endView(id) {
    if (id === "work") { const M = lap.M, n = apply(M, [0, 0, 1]), d = S.phone ? 0.34 / (1.25 * TANH) : Math.max(0.34 / (0.9 * TANH), 0.5 / (0.93 * TANH * S.asp)); return {pos: add(lap.c, n.map(v => v * d)), fwd: n.map(v => -v), up: apply(M, [0, 1, 0]), ox: 0, oy: 0, d}; }
    const ps = prims.filter(p => p.g === G[id] && !p.rest.hide), lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of ps) for (const w of p.rest.corners) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], w[i]); hi[i] = Math.max(hi[i], w[i]); }
    const wide = id === "wiki" ? V.open || 0 : 0, c = add(mixv(lo, hi, 0.5), [-0.3 * wide, 0.2 * wide, 0.1 * wide]), size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 * (1 + 0.6 * wide), d = size / TANH / (S.phone ? Math.min(0.8 * S.asp, 0.34) : Math.min(0.42 * S.asp, 0.8)), b = camBasis(S.az, S.phone ? 0.6 : 0.5); return {pos: add(c, b.fwd.map(v => -v * d)), fwd: b.fwd, up: b.up, ox: S.phone ? 0 : -0.48, oy: S.phone ? 0.58 : 0.04, d};
  }
  function view() {
    const a = camAt(S.az + S.turn, S.el, S.dist); if (!V.k) return {...a, asp: S.asp, ox: 0, oy: S.oy};
    const b = endView(V.id || V.was), k = V.k, t = k * k * k * (k * (k * 6 - 15) + 10), fwd = norm(mixv(a.fwd, b.fwd, t)), right = norm(cross(fwd, mixv(a.up, b.up, t))); return {pos: mixv(a.pos, b.pos, t), fwd, right, up: cross(right, fwd), asp: S.asp, ox: b.ox * t, oy: S.oy + (b.oy - S.oy) * t};
  }
  // the thing that turns in front of the laptop's screen: one of v11's models, scaled to fit beside the words
  const LEAN = {"skill-hunter": 1.15, "sea-kayak": 0.6, "hot-cross-buns": 0.75};
  function setModel(key, hue) { V.hue = hue; prims.splice(prims.length - V.model.length, V.model.length); V.model = []; if (key) { const n = prims.length; PROJECTS[key](G.model, 0, 0, 0); V.model = prims.slice(n); V.lean = LEAN[key] || 0.22; V.spin = -0.45; const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of V.model) { measure(p); p.c0 = p.c; p.M0 = p.M; p.s0 = p.s; for (const w of p.corners) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], w[i]); hi[i] = Math.max(hi[i], w[i]); } } V.mid = mixv(lo, hi, 0.5); V.size = Math.hypot(...hi.map((v, i) => v - lo[i])) / 2; poseModel(); } S.trace = true; wake(); }
  function poseModel() { if (!V.model.length) return; const h = endView("work").d * TANH, size = S.phone ? Math.min(h * 0.32, h * S.asp * 0.72) : 0.17, k = size / V.size, M = lap.M, R = mul(M, mul(Rx(V.lean), Ry(V.spin))), at = add(lap.c, apply(M, [S.phone ? 0 : 0.245, S.phone ? h * 0.46 : 0.02, size + 0.03])); for (const p of V.model) { p.c = add(at, apply(R, [0, 1, 2].map(i => (p.c0[i] - V.mid[i]) * k))); p.M = mul(R, p.M0); p.s = p.s0.map(v => v * k); measure(p); } }

  function trace(fast, only) {
    const {cols, rows, asp} = S, inside = V.id === "work" && V.k === 1, cam = view(), {fwd, right, up, pos} = cam, night = dark(); S.cam = cam; L = apply(Ry(S.az + S.turn), L0);   // the light turns with you, so the side you see is always lit
    for (const p of prims) p.off = p.hide || (inside ? p !== lap && p.g !== G.model && p.mat !== "keys" : V.k > 0 && p.g > 1 && p.g !== G.model && hop[p.g].a < 0.03);   // what has faded out is not worth tracing
    const rects = prims.map((p, q) => { if (!q) return null; if (p.off) return [1, 0, 1, 0]; let a = 1e9, b = -1e9, c = 1e9, d = -1e9, back = 0; for (const w of p.corners) { const o = project(cam, w); if (o.z < 0.05) { back++; continue; } const i = (o.x + 1) / 2 * cols, j = (1 - o.y) / 2 * rows; a = Math.min(a, i); b = Math.max(b, i); c = Math.min(c, j); d = Math.max(d, j); } return back === 8 ? [1, 0, 1, 0] : back ? [0, cols, 0, rows] : [a - 1, b + 1, c - 1, d + 1]; });
    const shaded = (x, y, z, self) => { for (let q = 1; q < prims.length; q++) { const p = prims[q]; if (p.off) continue; const cx = p.c[0] - x, cy = p.c[1] - y, cz = p.c[2] - z, tc = cx * L[0] + cy * L[1] + cz * L[2]; if (tc < -p.radius || cx * cx + cy * cy + cz * cz - tc * tc > p.radius * p.radius) continue; if (hitPrim(p, x, y, z, L[0], L[1], L[2]) < Infinity) return true; } return false; };
    const foot = prims.map((p, q) => { if (!q) return null; let a = 9, b = -9, c = 9, d = -9; for (const w of p.corners) for (const t of [0, w[1] / L[1]]) { const x = w[0] - L[0] * t, z = w[2] - L[2] * t; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return [a, b, c, d]; }), all = V.k ? [0, cols, 0, rows] : [1e9, -1e9, 1e9, -1e9];
    if (!V.k) for (let q = 1; q < prims.length; q++) { const [a, b, c, d] = foot[q], r = rects[q]; for (const w of [[a, 0, c], [b, 0, c], [a, 0, d], [b, 0, d]]) { const o = project(cam, w), i = (o.x + 1) / 2 * cols, j = (1 - o.y) / 2 * rows; all[0] = Math.min(all[0], i, r[0]); all[1] = Math.max(all[1], i, r[1]); all[2] = Math.min(all[2], j, r[2]); all[3] = Math.max(all[3], j, r[3]); } }
    // while only the model turns, only the part of the picture it covers is drawn again
    const mb = [cols, 0, rows, 0]; for (let q = 1; q < prims.length; q++) if (prims[q].g === G.model) { const b = rects[q]; mb[0] = Math.min(mb[0], b[0]); mb[1] = Math.max(mb[1], b[1]); mb[2] = Math.min(mb[2], b[2]); mb[3] = Math.max(mb[3], b[3]); }
    const old = V.box || mb; if (only) { all[0] = Math.min(mb[0], old[0]) - 4; all[1] = Math.max(mb[1], old[1]) + 4; all[2] = Math.min(mb[2], old[2]) - 4; all[3] = Math.max(mb[3], old[3]) + 4; } else { S.ink.fill(0); S.who.fill(-1); S.id.fill(0); S.far.fill(99); } V.box = mb;
    const step = fast ? 2 : 1, tall = fast && (V.k > 0 || S.slow) ? 4 : step, i0 = Math.max(0, Math.floor(all[0]) & ~1), i1 = Math.min(cols, Math.ceil(all[1])), j0 = Math.max(0, Math.floor(all[2]) & ~1), j1 = Math.min(rows, Math.ceil(all[3]));
    const cover = (x, z) => { for (let q = 1; q < prims.length; q++) { const f = foot[q]; if (!prims[q].off && x > f[0] && x < f[1] && z > f[2] && z < f[3] && hitPrim(prims[q], x, 1e-3, z, L[0], L[1], L[2]) < Infinity) return true; } return false; };
    for (let j = j0 - j0 % tall; j < j1; j += tall) for (let i = i0; i < i1; i += step) {
      const k = j * cols + i, sx = ((i + 0.5) / cols * 2 - 1 - cam.ox) * asp * TANH, sy = (1 - (j + 0.5) / rows * 2 - cam.oy) * TANH; let dx = fwd[0] + right[0] * sx + up[0] * sy, dy = fwd[1] + right[1] * sx + up[1] * sy, dz = fwd[2] + right[2] * sx + up[2] * sy; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      let t = dy < 0 ? -pos[1] / dy : Infinity, id = t < Infinity ? 0 : -1, nx = 0, ny = 1, nz = 0, lx = 0, ly = 0, lz = 0;
      for (let q = 1; q < prims.length; q++) { const r = rects[q]; if (i < r[0] || i > r[1] || j < r[2] || j > r[3]) continue; const h = hitPrim(prims[q], pos[0], pos[1], pos[2], dx, dy, dz); if (h < t) { t = h; id = q; nx = TN[0]; ny = TN[1]; nz = TN[2]; lx = TP[0]; ly = TP[1]; lz = TP[2]; } }
      S.id[k] = id; S.far[k] = t; 
      if (id < 0) { S.ink[k] = 0; S.who[k] = -1; continue; }
      const p = prims[id], m = p.M, hx = pos[0] + dx * t, hy = pos[1] + dy * t, hz = pos[2] + dz * t;
      if (!id) { S.who[k] = -1; S.ink[k] = !night && cover(hx, hz) ? 0.13 : 0; continue; }
      const wx = m[0] * nx + m[1] * ny + m[2] * nz, wy = m[3] * nx + m[4] * ny + m[5] * nz, wz = m[6] * nx + m[7] * ny + m[8] * nz; let f = Math.max(0, wx * L[0] + wy * L[1] + wz * L[2]); if (f > 0 && shaded(hx + wx * 2e-3, hy + wy * 2e-3, hz + wz * 2e-3)) f *= 0.3;
      const lum = Math.min(1, 0.2 + 0.95 * f), u = lx / p.s[0], w = lz / p.s[2], raw = tone(p, k, u, ly / p.s[1], w, lx, lz, nx, ny, nz), a = raw * lum; S.who[k] = p.g; S.ink[k] = raw < 0 ? -1 - raw : night ? 0.1 + a * 0.8 : 0.92 * (1 - a);
    }
    if (fast) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * cols + i, a = (j - j % tall) * cols + (i & ~1); if (a !== k) { S.id[k] = S.id[a]; S.far[k] = S.far[a]; S.ink[k] = S.ink[a]; S.who[k] = S.who[a]; } }
    // a line wherever one thing ends in front of another
    const {id, far} = S; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * cols + i; if (id[k] < 1) continue; const g = prims[id[k]].g; for (const m of [i ? k - 1 : k, i + 1 < cols ? k + 1 : k, j ? k - cols : k, j + 1 < rows ? k + cols : k]) if (id[m] !== id[k] && far[m] > far[k] && (id[m] < 1 || prims[id[m]].g !== g || far[m] - far[k] > 0.05)) { S.ink[k] = 1; break; } }
    const brim = add(scene.mug, scene.sip || [0, 0, 0]), at = project(cam, brim), up1 = project(cam, add(brim, [0, 0.5, 0])); S.steam = inside || at.z < 0.3 || up1.z < 0.3 ? null : {x: (at.x + 1) / 2 * cols, y: (1 - at.y) / 2 * rows, h: (up1.y - at.y) / 2 * rows};
    S.trace = false; S.rough = fast; S.draw = true;
  }
  // how light a surface is where the ray landed, with the print, laces and keys that make each thing readable
  // lines of code as plain blocks, printed on the screen itself so they tilt and shrink with it. they fade as you fly in
  const CODE = [[0, 5, 9], [1, 4, 8], [2, 7, 4, 3], [2, 9], [1, 5], [0, 6, 10], [1, 4, 5]];
  function glow(u, v) { const fade = clamp(1 - V.k * 1.7, 0, 1), y = (0.84 - v) / 1.68 * CODE.length, n = Math.floor(y); if (!fade || n < 0 || n >= CODE.length || y - n > 0.52) return 0; const [indent, ...words] = CODE[n]; let x = -0.84 + indent * 0.16; for (const w of words) { if (u >= x && u < x + w * 0.062) return 0.85 * fade; x += w * 0.062 + 0.075; } return 0; }
  function tone(p, k, u, v, w, lx, lz, nx, ny, nz) {
    if (p.mat === "screen") return nz > 0.5 ? -1 - glow(u, v) : -1;
    if (p.mat === "keys" && ny > 0.5) return w < 0.25 && w > -0.85 && Math.abs(u) < 0.88 ? 0.35 : w > 0.42 && w < 0.88 && Math.abs(u) < 0.28 ? 0.6 : 0.9;
    if (p.mat === "leaf" && Math.abs(ny) > 0.5 || p.open && ny > 0.5) return Math.abs(u) < 0.8 && Math.abs(w) < 0.84 && (w + 1) * 3.5 % 1 < 0.32 ? 0.25 : 0.98;
    if (p.mat === "book") return Math.abs(ny) < 0.5 && nx > -0.5 ? 0.95 : p.alb;
    if (p.mat === "notebook" && ny > 0.5) return Math.abs(u) < 0.03 ? 0 : Math.abs(w) < 0.85 && Math.abs(Math.abs(u) - 0.5) < 0.38 && (w + 1) * 3.5 % 1 < 0.3 ? 0.3 : 0.97;
    if (p.mat === "envelope" && ny > 0.5) return u > 0.62 && u < 0.88 && w > 0.3 && w < 0.78 ? 0.1 : Math.abs(w + 1 - 1.15 * (1 - Math.abs(u))) < 0.09 ? 0.15 : 0.97;
    if (p.mat === "resume" && ny > 0.5) return w > -0.86 && w < -0.7 && u > -0.75 && u < 0.2 ? 0 : w > -0.55 && w < 0.88 && u > -0.75 && u < [0.7, 0.4, 0.75, 0.1][Math.floor((w + 0.55) * 5) & 3] && (w + 0.55) * 5 % 1 < 0.4 ? 0.3 : 0.97;
    if (p.mat === "bag") return Math.abs(v - 0.1) < 0.16 ? 0.05 : p.alb;
    if (p.mat === "fleece" && ny > 0.5) return u * u + (lz / p.s[0]) ** 2 < 0.6 ? 0.1 : 0.97;
    if (p.mat === "manila" && ny > 0.5) return Math.abs(u) < 0.62 && w > 0.1 && w < 0.72 ? w > 0.24 && w < 0.6 && Math.abs(u) < 0.45 && (w - 0.24) * 8 % 1 < 0.45 ? 0.2 : 0.98 : p.alb;
    if (p.mat === "flap" && Math.abs(ny) > 0.5) return u * u * 7.8 + (w - 0.35) ** 2 < 0.16 ? 0.05 : p.alb;
    if (p.mat === "shoe") {
      const y = (v + 1) / 2, st = soleTop(u), bt = under_(u); if (y < bt + 0.06) return 0; if (y < st - 0.03) return Math.abs(y - bt - (st - bt) * (0.62 - 0.22 * u)) < 0.022 && u > -0.8 && u < 0.6 ? 0.3 : 1; if (y < st + 0.03) return 0;
      if (ny > 0.4 && u > -0.8 && u < -0.24) return 0; if (ny > 0.2 && u > -0.12 && u < 0.46 && w > -0.45 && w < 0.42) return (u + 0.12) * 6.9 % 1 < 0.42 ? 0.05 : 1;
      const e = (y - st) / 0.4, sl = (u + 0.42) / 0.8; if (nz > 0.2 && sl > 0 && sl < 1 && e > 0.12 + (1 - sl) ** 2 * 0.1 && Math.abs(e - 0.2 - sl * sl * 0.75) < 0.17 * (1 - sl) + 0.05) return 0; return u > 0.74 || u < -0.78 ? 0.6 : 0.95; }
    if (p.g === G.model) {
      if (p.mat === "bun" && ny > 0.3) return Math.min(Math.abs(u), Math.abs(w)) < 0.12 ? 1 : 0.4;
      if (p.mat === "kayak" && ny > 0.4) return (u / 0.24) ** 2 + (w / 0.6) ** 2 < 1 ? 0 : p.alb;
      if (p.mat === "yuhead" && nz > 0.4) return Math.min(((u - 0.34) / 0.17) ** 2, ((u + 0.34) / 0.17) ** 2) + ((v + 0.05) / 0.3) ** 2 < 1 ? 0 : 0.85;
      if (p.mat === "face" && nz > 0.4) return Math.min(((u - 0.34) / 0.15) ** 2, ((u + 0.34) / 0.15) ** 2) + ((v + 0.05) / 0.17) ** 2 < 1 || Math.abs(u) < 0.3 && Math.abs(v + 0.5) < 0.08 ? 0 : 0.95;
      if (p.mat === "suit" && nz > 0.4 && Math.abs(u) < 0.24 + Math.max(0, v) * 0.25) return Math.abs(u) < 0.13 ? 0 : 1;
      if (p.mat === "hunter") { if (Math.abs(ny) < 0.5) return nx > -0.5 ? 0.95 : 0.3; if (ny > 0) { if (Math.abs(u) < 0.84 && w > -0.68 && w < -0.08) return Math.abs(w + 0.38) < 0.05 && Math.abs(u) < 0.55 || Math.abs(Math.abs(u) - 0.3 + (w + 0.38) * 1.3) < 0.08 ? 0.95 : 0.05; if ([[-0.45, 0.28, 0.2, 0.13], [0.22, 0.22, 0.15, 0.11], [-0.3, 0.66, 0.26, 0.2], [0.42, 0.62, 0.25, 0.22]].some(([a, b, c, e]) => ((u - a) / c) ** 2 + ((w - b) / e) ** 2 < 1)) return 1; } return 0.45; }
    }
    if (p.mat === "mug" && p.type === 2 && ny > 0.5 && u * u + (lz / p.s[0]) ** 2 < 0.7) return 0.1;
    return p.alb;
  }
  function draw() {
    const {cols, nx, ny, ink, who, dpr} = S, w = Math.round(S.cw * dpr), h = Math.round(S.ch * dpr), night = dark(), base = getComputedStyle(root).getPropertyValue("--ink").trim(), plain = sheet(base), st = S.steam; ctx.clearRect(0, 0, cv.width, cv.height); let last = -9;
    const tint = g => g > 1 && (g === S.hot || g === G.model || V.id && V.id !== "work" && g === G[V.id]) ? `hsl(${g === G.model ? V.hue : g === G.coffee ? 24 : ITEMS[g - 2].hue} ${night ? "80% 72%" : "72% 36%"})` : base;
    const put = (n, c, r, g) => { const a = (g > 1 ? hop[g] : hop[1]).a; if (a !== last) { ctx.globalAlpha = a; last = a; } const col = g > 1 ? tint(g) : base; ctx.drawImage(col === base ? plain : sheet(col), n * w, 0, w, h, c * w, r * h, w, h); };
    for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
      let key = 0, g = -1, lo = 9, hi = 0, sum = 0, line = false; for (let q = 0; q < 8; q++) { const k = (r * 4 + (q >> 1)) * cols + c * 2 + (q & 1); if (ink[k] === 1) line = true; if (who[k] > g) g = who[k]; }
      for (let q = 0; q < 8; q++) { const i = c * 2 + (q & 1), j = r * 4 + (q >> 1), k = j * cols + i; let v = ink[k]; if (line && v < 1) v *= 0.3;
        if (who[k] < 0 && st) { const e = (st.y - j) / st.h; if (e > 0.03 && e < 1) { for (const o of S.hot === G.coffee ? [-2.6, 0, 2.6] : [0]) { const x = (i - st.x) / 2 - o * (0.6 + e * 0.7) - Math.sin(e * 6 - S.t * (o ? 2.6 : 1.8) + o) * (1 + e * 2.2); if (Math.abs(x) < 0.9) { v = Math.max(v, 0.6 * Math.sin(Math.PI * e)); g = G.coffee; } } } }
        lo = Math.min(lo, v); hi = Math.max(hi, v); sum += v; key |= Math.min(3, Math.round(v * 3)) << (q * 2); }
      if (!sum) continue; const n = !line && hi - lo < 0.3 ? Math.min(9, Math.ceil(sum / 8 * 9.4)) : match(key); if (n) put(n, c, r, g);
    }
    // a heart of steam floats up once the coffee has been drunk
    if (S.sipAt > 1.15) { const e = (S.sipAt - 1.15) / 1.5, o = project(S.cam, add(scene.mug, [0, 0.12 + e * 0.62, 0])), x = Math.round((o.x + 1) / 2 * nx + Math.sin(e * 7) * 1.2), y = Math.round((1 - o.y) / 2 * ny), rows = e < 0.12 ? ["", "", "**"] : e < 0.85 ? [".-. .-.", "|  '  |", "'.   .'", "'.'"] : [".   .", "", "."]; for (let a = -1; a < 5; a++) for (let b = -5; b < 6; b++) if (e >= 0.12 && e < 0.85 && x + b >= 0 && y + a >= 0) ctx.clearRect((x + b) * w, (y + a) * h, w, h); rows.forEach((t, a) => [...t].forEach((c, b) => { const i = x + b - (t.length >> 1); if (c !== " " && i >= 0 && i < nx && y + a >= 0 && y + a < ny) put(CHARS.indexOf(c), i, y + a, G.coffee); })); }
    // a puff of chalk, and the dotted line a paper aeroplane leaves
    const dot_ = (p, ch, g) => { const o = project(S.cam, p), x = Math.round((o.x + 1) / 2 * nx), y = Math.round((1 - o.y) / 2 * ny); if (o.z > 0.05 && x >= 0 && y >= 0 && x < nx && y < ny) put(CHARS.indexOf(ch), x, y, g); };
    if (S.hot === G.climbing && !V.k && !calm.matches) for (let n = 0; n < 16; n++) { const e = (S.t * 0.7 + n * 0.618) % 1, a = n * 2.4; dot_(add(scene.chalk, [Math.cos(a) * (0.05 + e * 0.24), e * 0.36, Math.sin(a) * (0.05 + e * 0.2)]), e < 0.3 ? "*" : e < 0.6 ? ":" : ".", G.climbing); }
    // chalk shaken out of the top of the bag, and a last breath of it as the bag flops over
    if (act?.t.id === "climbing") for (let n = 0; n < 110; n++) { const q = (n * 0.618) % 1, z = (n * 0.381) % 1, flop = n >= 70, e = flop ? (act.at - 1.08) / 0.75 : (act.at - 0.34 - q * 0.6) / 0.7; if (e <= 0 || e >= 1) continue; const a = n * 2.4, d = 1 - (1 - e) ** 2.2; dot_(add(scene.pouch.at, flop ? apply(scene.pouch.F, [0.25 + d * (0.2 + z * 0.5), 0.03 + z * 0.3 * Math.sin(Math.PI * e), (q - 0.5) * (0.2 + d * 0.7)]) : [Math.cos(a) * d * (0.12 + q * 0.32), 0.52 + z * 0.42 * d - 0.5 * e * e, Math.sin(a) * d * (0.12 + q * 0.3)]), "%*+:."[Math.min(4, Math.floor(e * 4 + z))], G.climbing); }
    if (act?.t.id === "about") for (let n = 0; n < 12; n++) { const e = (act.at * 1.6 + n * 0.618) % 1, a = n * 2.4; if (act.at < 1.3 && e < 0.6) dot_([CUP[0] + Math.cos(a) * 0.3, 0.2 + ((n * 0.381) % 1) * 0.6, CUP[1] + Math.sin(a) * 0.2], e < 0.2 ? "." : e < 0.4 ? "+" : "*", G.about); }
    if (S.trail) S.trail.forEach((p, n) => { if (n % 4 === 0 && n < S.trail.length - 9) dot_(p, ".", S.hot > 1 ? S.hot : G.mail); });
    ctx.globalAlpha = 1; S.draw = false;
  }

  // ---------- pointing, turning, opening ----------
  const say = $("#say"), rest = say.innerHTML, links = [...document.querySelectorAll("[data-id]")];
  // everything but the laptop does something of its own first: [when it opens, when it is back at rest]
  const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }; let act = null, noteTill = 0;
  const TIMES = {mail: [2.15, 3.05], resume: [1.7, 3.7], writing: [0.55, 1.5], wiki: [0.95, 2.1], about: [0.8, 1.5], running: [1.2, 2], climbing: [1.3, 1.95]};
  const go = t => { if (t.id === "work") location.hash = t.href; else play(t); };
  const tell = html => { noteTill = 0; point(-1); say.innerHTML = html; noteTill = performance.now() + 7000; };
  function leave(t) { if (t.href[0] === "#") return void (location.hash = t.href); const url = t.id === "mail" && !matchMedia("(pointer: coarse)").matches ? t.compose : t.href; if (url.startsWith("mailto:")) { location.href = url; return point(-1); } const w = window.open(url, "_blank"); if (w) w.opener = null; if (w && t.id !== "mail") return point(-1); tell(!w ? `Your browser blocked the new tab. <a href="${url}" target="_blank" rel="noopener" data-now>Open it here</a>.` : `<a href="${t.href}" data-now>Use another mail app</a>`); }
  const settle = () => { for (const p of prims) if (p.rest) { p.c = [...p.rest.c]; p.M = p.rest.M; p.s = p.rest.s; p.hide = p.rest.hide; p.open = false; measure(p); } S.trail = null; S.held = false; V.open = 0; act = null; };
  function play(t) { if (act && !act.left) return; if (act) settle(); if (calm.matches) return leave(t); noteTill = 0; point(G[t.id]); hop[G[t.id]].y = hop[G[t.id]].v = 0; act = {t, at: 0, yaw: S.az - 0.28}; S.vel = 0; wake(); }
  // opening a note opens the book beside it, and it stays open until you go back; opening a post turns the notebook's pages, forwards then back
  function turn(id, into) { if (calm.matches || V.k < 1 && into) return; const t = ITEMS[G[id] - 2]; if (id === "wiki") { if (into && S.held) return; if (into && act?.t.id === id && act.at < 1.15) return void (act.hold = 1.15); if (!into && !S.held) { if (act?.hold) act.hold = 0; return; } }
    if (id === "wiki" && !into) S.held = false; else settle(); act = {t, at: 0, left: true, yaw: 0, hold: id === "wiki" && into ? 1.15 : 0, skip: id === "wiki" && !into ? 1.2 : 0, back: id === "writing" && !into}; S.vel = 0; wake(); }
  const FOLD = 0.75, WINGS = 1.05, FLY = 2.15;
  function poseMail(at) { const {env, half, wing, keel, at: c0, ry} = scene.letter, turn = Ry(act.yaw), path = e => add([c0[0], 0.45, c0[2]], apply(turn, [3.3 * e ** 1.9 - 0.16 * Math.sin(Math.PI * Math.min(1, e * 2.5)), 1.5 * e ** 2.4 - 0.1 * Math.sin(Math.PI * Math.min(1, e * 2)), -1.1 * e ** 1.6]));
    const e = clamp((at - WINGS) / (FLY - WINGS), 0, 1), lift = ease(at / FOLD), c = e ? path(e) : [c0[0], 0.012 + (0.45 - 0.012) * lift, c0[2]], dir = apply(Ry(ry), [1, 0, 0]), ahead = e > 0 ? norm(add(path(e + 0.02), path(e).map(v => -v))) : apply(turn, [1, 0, 0]), k = ease((at - 0.2) / (WINGS - 0.1)), d = norm(dir.map((v, i) => v + ((e > 0 ? ahead[i] : apply(turn, [1, 0, 0])[i]) - v) * (e > 0 ? Math.max(k, 1) : k)));
    const right = norm(cross(d, [0, 1, 0])), up = cross(right, d), roll = Rz(-0.5 * Math.sin(e * 5)), M = mul([right[0], up[0], -d[0], right[1], up[1], -d[1], right[2], up[2], -d[2]], roll), a = 1.5 * ease((at - 0.18) / (FOLD - 0.18)), w = 1.5 - 1.34 * ease((at - FOLD) / (WINGS - FOLD));
    env.hide = true; half.forEach((p, n) => { const sd = n ? 1 : -1, R = mul(M, Rz(sd * a)); p.hide = at >= FOLD; p.M = R; p.c = add(c, apply(R, [sd * 0.095, 0, 0])); measure(p); }); wing.forEach((p, n) => { p.hide = at < FOLD; p.M = mul(M, Rz((n ? 1 : -1) * w)); p.c = c; measure(p); }); keel.hide = at < FOLD; keel.M = mul(M, Rz(-Math.PI / 2)); keel.c = c; measure(keel); if (e > 0) (S.trail ||= []).push(c); }
  // move a prim, or everything in a group, to where v and R put it; its own shape and tilt are kept
  const place = (p, c, M) => { p.c = c; p.M = M; measure(p); }, group = (id, at, lift, R) => { for (const p of prims) if (p.g === G[id] && !p.rest.hide) place(p, add(add(at, lift), apply(R, add(p.rest.c, at.map(v => -v)))), mul(R, p.rest.M)); };
  const POSE = {
    mail: poseMail,
    resume(at) { if (at < 1.7) poseFolder(ease(at / 0.45), ease((at - 0.35) / 1.1)); else { const back = Math.max(0, at - 2.6); poseFolder(1 - ease((back - 0.7) / 0.4), 1 - ease(back / 0.8)); } },
    // four pages turn, one after another, and the pen gets out of the way
    writing(at) { const {pad} = scene; pad.leaves.forEach((p, n) => { const e = (at - 0.08 - n * 0.2) / 0.62; p.hide = e <= 0 || e >= 1; const R = mul(pad.M, Rz(Math.PI * ease(e))); place(p, add(pad.at, apply(R, [0.175, 0, 0])), R); }); const up = Math.sin(Math.PI * clamp(at / 1.45, 0, 1)); place(pad.pen, add(pad.pen.rest.c, [0.1 * up, 0.34 * up, -0.1 * up]), mul(Ry(up * 1.2), pad.pen.rest.M)); },
    // the top book lifts off the pile, tips towards you and opens
    wiki(at) { const {book, cover} = scene.tome, e = ease(at / 0.5) * (1 - ease((at - 1.5) / 0.55)), o = ease((at - 0.4) / 0.5) * (1 - ease((at - 1.2) / 0.4)), M = mul(Ry(0.28 * e + 0.24 * (1 - e)), Rx(0.75 * e)), c = add(book.rest.c, [-0.06 * e, 0.34 * e, 0.3 * e]); V.open = e; place(book, c, M); book.open = o > 0.02; cover.hide = !book.open; const R = mul(M, Rz(o * 2.5)); place(cover, add(c, apply(M, add([-0.32, 0.061, 0], apply(Rz(o * 2.5), [0.32, 0, 0])))), R); },
    // the trophy jumps and spins twice
    about(at) { const e = clamp(at / 1.4, 0, 1); group("about", [CUP[0], 0, CUP[1]], [0, 0.3 * Math.sin(Math.PI * e), 0], Ry(4 * Math.PI * ease(e))); },
    // the shoe backs up, then runs off to the right in long strides
    running(at) { const at0 = scene.run, yaw = (S.az - 0.28) * ease(at / 0.3), e = clamp((at - 0.32) / 0.95, 0, 1), x = -0.16 * ease(at / 0.34) * (1 - ease(e * 4)) + 2.6 * e ** 1.7, st = Math.abs(Math.sin(e * Math.PI * 4)), R = mul(Ry(yaw), Rz(e ? 0.32 * Math.cos(e * Math.PI * 4) * Math.min(1, e * 6) : -0.12 * ease(at / 0.34))), lift = apply(Ry(yaw), [x, 0.05 * Math.min(1, e * 8) + 0.2 * st * Math.min(1, e * 5), 0]); group("running", at0, lift, R); if (e > 0 && e < 1) (S.trail ||= []).push(add(add(at0, lift.map((v, i) => i === 1 ? 0.01 : v)), apply(Ry(yaw), [-0.45, 0, 0]))); },
    // the bag stands up, shakes its chalk out and flops back down
    climbing(at) { const {at: c, F} = scene.pouch, e = ease(at / 0.34) * (1 - clamp((at - 0.98) / 0.16, 0, 1) ** 2), k = at > 0.34 && at < 0.98 ? Math.sin((at - 0.34) / 0.64 * Math.PI) : 0, w = Math.sin((at - 0.34) * 34) * k, b = at > 1.14 ? 0.05 * Math.abs(Math.sin((at - 1.14) * 13)) * Math.exp(-(at - 1.14) * 7) : 0, Ft = [F[0], F[3], F[6], F[1], F[4], F[7], F[2], F[5], F[8]], R = mul(F, mul(mul(Rx(w * 0.22), Rz(Math.PI / 2 * e)), Ft)), at0 = add(c, [0, 0.145, 0]); for (const p of prims) if (p.g === G.climbing && p.mat !== "chalk") place(p, add(add(at0, [0, 0.12 * e + 0.09 * k + 0.04 * Math.abs(w) + b, 0]), apply(R, add(p.rest.c, at0.map(v => -v)))), mul(R, p.rest.M)); },
  };
  // coffee is only for hovering over: the mug comes up, tips towards you for two gulps and goes back down
  function sip(now) { const at = S.sipAt = (now - (S.sipFrom ??= now)) / 1000, up = ease(at / 0.35) * (1 - ease((at - 1.05) / 0.3)), tilt = ease((at - 0.2) / 0.3) * (1 - ease((at - 0.92) / 0.25)) * (0.8 + 0.12 * Math.sin(at * 18)), yaw = Ry(S.az), R = mul(mul(yaw, Rx(tilt)), Ry(-S.az)), base = [scene.mug[0], 0.15, scene.mug[2]], lift = add([0, 0.34 * up, 0], apply(yaw, [0, 0, 0.1 * up])), end = at > 2.65; scene.sip = end ? null : add(lift, apply(R, [0, 0.16, 0]).map((v, i) => i === 1 ? v - 0.16 : v)); for (const p of prims) if (p.g === G.coffee) place(p, end ? [...p.rest.c] : add(add(base, lift), apply(R, add(p.rest.c, base.map(v => -v)))), end ? p.rest.M : mul(R, p.rest.M)); if (end) S.sipAt = null; }
  function step(now) { act.at = (now - (act.from ??= now)) / 1000 + (act.skip || 0); const {t} = act, [open, end] = TIMES[t.id], at = act.back ? Math.max(0, end - act.at) : act.at; if (act.hold && at >= act.hold) { POSE[t.id](act.hold); S.held = true; act = null; return; }   // real time, so the new tab always opens while the browser still allows it
    const gone = t.id === "mail" || t.id === "running"; if (!gone || at < open) POSE[t.id](at); else for (const p of prims) if (p.g === G[t.id]) p.hide = true;
    if (at >= open && !act.left) { act.left = true; leave(t); } if (act.at >= end) { settle(); if (gone && !V.id) { hop[G[t.id]].y = 1.1; hop[G[t.id]].v = 0; } } }
  document.addEventListener("click", e => { const a = e.target.closest?.("a"); if (!a || a.dataset.now !== undefined || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; const t = ITEMS.find(t => t.id !== "work" && t.href === a.getAttribute("href")); if (t) { e.preventDefault(); play(t); } });
  function point(g) { if (act && !act.left || V.id && g > 0 || g === S.hot) return; S.hot = g; S.draw = true; wake(); if (performance.now() < noteTill && g < 0) return; noteTill = 0; const t = ITEMS[g - 2]; say.innerHTML = t ? `<a href="${t.href}">${t.name}</a>` : g === G.coffee ? "I love Coffee" : rest; if (g === G.coffee && !calm.matches && S.sipAt == null) { S.sipAt = 0; S.sipFrom = null; } links.forEach(a => a.classList.toggle("on", !!t && a.dataset.id === t.id)); if (t && !calm.matches) hop[g].v = 1.5; stage.classList.toggle("over", !!t); wake(); }
  function under(e) { const r = cv.getBoundingClientRect(), i = Math.floor((e.clientX - r.left) / S.cw * 2), j = Math.floor((e.clientY - r.top) / S.cw * 2); for (let d = 0; d < 7; d++) for (const [a, b] of d ? [[d, 0], [-d, 0], [0, d], [0, -d]] : [[0, 0]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < S.cols && y < S.rows && S.who[y * S.cols + x] > 1) return S.who[y * S.cols + x]; } return -1; }
  let down = null; stage.addEventListener("pointerdown", e => { if (e.button) return; down = {x: e.clientX, az: S.az, spin: V.spin, id: e.pointerId, far: 0, lx: e.clientX, lt: e.timeStamp, was: S.hot}; S.vel = 0; });
  stage.addEventListener("pointermove", e => { if (down?.id === e.pointerId) { const dx = e.clientX - down.x; down.far = Math.max(down.far, Math.abs(dx)); if (down.far > 6) { if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId); stage.classList.add("drag"); if (V.id === "work") { V.spin = down.spin + dx * Math.PI / 260; V.held = true; return wake(); } S.az = down.az - dx * Math.PI / Math.max(360, S.W); const dt = e.timeStamp - down.lt; if (dt > 0) S.vel = -(e.clientX - down.lx) * Math.PI / Math.max(360, S.W) / dt; down.lx = e.clientX; down.lt = e.timeStamp; S.trace = true; wake(); } } else if (e.pointerType === "mouse") point(under(e)); });
  const up = e => { if (down?.id !== e.pointerId) return; const d = down; down = null; stage.classList.remove("drag"); V.held = false; if (V.id && d.far <= 6) return; if (d.far > 6) { if (calm.matches || e.timeStamp - d.lt > 90) S.vel = 0; return wake(); } if (e.type !== "pointerup") return; const g = under(e); if (g === G.coffee && g === S.hot) return; if (g > 1 && g !== G.coffee && (e.pointerType === "mouse" || g === d.was)) go(ITEMS[g - 2]); else if (g < 0 || g !== S.hot) point(g); }; stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up); stage.addEventListener("pointerleave", e => { if (!down && e.pointerType === "mouse") point(-1); });
  // scrolling up turns the desk clockwise, scrolling down turns it back
  addEventListener("wheel", e => { if (V.id || e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; e.preventDefault(); S.vel = 0; S.roll -= e.deltaY * (e.deltaMode ? 16 : 1) * 0.0022; wake(); }, {passive: false});
  stage.addEventListener("keydown", e => { const k = {ArrowLeft: 0.2, ArrowRight: -0.2}[e.key]; if (k) { e.preventDefault(); if (V.id === "work") V.spin -= k; else S.az += k; S.trace = true; wake(); } });
  links.forEach(a => { const g = G[a.dataset.id]; for (const t of ["pointerenter", "focus"]) a.addEventListener(t, () => { if (t !== "focus" || a.matches(":focus-visible")) point(g); }); for (const t of ["pointerleave", "blur"]) a.addEventListener(t, () => point(-1)); });

  // ---------- the light: a bulb on a cord, hung from the live site's pull cord (site.js swings it) and drawn in the desk's own characters ----------
  function hang(pull) {
    const rope = pull.querySelector(".pull-rope"), tip = pull.querySelector(".pull-acorn"), knob = pull.querySelector(".pull-knob"), c = document.createElement("canvas"), x = c.getContext("2d"); c.className = "bulb"; pull.prepend(c); let lit = false, was = "";
    const paint = () => { const cw = S.cw, ch = S.ch, k = S.dpr, w = Math.round(cw * k), h = Math.round(ch * k), ox = -(pull.getBoundingClientRect().left % cw), cols = Math.floor((parseFloat(pull.style.width) - ox) / cw), rows = Math.ceil((parseFloat(pull.style.height) + 70) / ch), size = [cols, rows, w, ox].join(); if (size !== was) { was = size; c.width = cols * w; c.height = rows * h; c.style.cssText = `left:${ox}px;width:${cols * cw}px;height:${rows * ch}px`; } x.clearRect(0, 0, c.width, c.height);
      const on = !dark(), img = sheet(lit ? `hsl(42 ${on ? "85% 32%" : "85% 68%"})` : getComputedStyle(root).getPropertyValue("--ink").trim()), put = (n, i, j) => n && i >= 0 && j >= 0 && i < cols && j < rows && x.drawImage(img, n * w, 0, w, h, i * w, j * h, w, h), taken = new Set();
      const p = rope.getAttribute("d").match(/-?[\d.]+/g).map(Number), [ex, ey, a] = tip.getAttribute("transform").match(/-?[\d.]+/g).map(Number), th = a * Math.PI / 180;
      const art = S.phone ? ["[=]", "/   \\", on ? "\\___/" : "\\:::/"] : on ? ["[=]", ".-'-.", "\\  /     \\  /", "-  |       |  -", "\\     /", "/  '---'  \\", "|"] : ["[=]", ".-'-.", "/:::::\\", "|:::::::|", "\\:::::/", "'---'"], j0 = Math.floor(ey / ch), lean = -Math.tan(clamp(th, -1, 1)) * ch / cw;
      art.forEach((row, n) => { const i0 = Math.round((ex - ox) / cw - row.length / 2 + lean * (n + 0.5)); [...row].forEach((g, i) => { if (g === " ") return; taken.add((j0 + n) * cols + i0 + i); put(CHARS.indexOf(g), i0 + i, j0 + n); }); });
      for (let n = 2; n < p.length; n += 2) { const dx = p[n] - p[n - 2], dy = p[n + 1] - p[n - 1], steps = Math.ceil(Math.hypot(dx, dy) / (cw / 3)) || 1, g = Math.abs(dx) < Math.abs(dy) * 0.36 ? "|" : Math.abs(dy) < Math.abs(dx) * 0.4 ? "-" : dx * dy > 0 ? "\\" : "/"; for (let s = 0; s < steps; s++) { const i = Math.floor((p[n - 2] + dx * s / steps - ox) / cw), j = Math.floor((p[n - 1] + dy * s / steps) / ch), id = j * cols + i; if (!taken.has(id)) { taken.add(id); put(CHARS.indexOf(g), i, j); } } }
      const m = Math.floor((p[0] - ox) / cw); [..."[===]"].forEach((g, i) => put(CHARS.indexOf(g), m + i - 2, 0)); };
    for (const [type, v] of [["pointerenter", true], ["pointerleave", false], ["focus", true], ["blur", false]]) knob.addEventListener(type, () => { lit = v && (type !== "focus" || knob.matches(":focus-visible")); paint(); if (!V.id && S.hot < 0) say.innerHTML = lit ? "Lights" : rest; });
    new MutationObserver(paint).observe(tip, {attributeFilter: ["transform"]}); new MutationObserver(paint).observe(root, {attributeFilter: ["data-palette"]}); addEventListener("resize", () => setTimeout(paint, 60)); paint();
  }
  (function find() { const p = $(".pull"); p ? hang(p) : setTimeout(find, 16); })();

  // ---------- time ----------
  let raf = 0, last = 0, tock = 0, nap = 0; const wake = () => { clearTimeout(nap); nap = 0; raf ||= requestAnimationFrame(frame); };
  // a computer that falls behind gets a coarser picture while things move (S.slow)
  function frame(now) { raf = 0; const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; let busy = false, turning = false; if (act) { step(now); S.trace = busy = true; } if (S.sipAt != null) { sip(now); S.trace = busy = true; }
    if (S.turn) { S.turn *= Math.exp(-dt * 2.6); if (Math.abs(S.turn) < 0.002) S.turn = 0; S.trace = busy = true; } if (V.id ? V.k < 1 : V.k > 0) { V.k = calm.matches ? +!!V.id : Math.max(0, Math.min(1, V.k + (V.id ? dt : -dt) / 1.25)); S.trace = busy = true; if (V.id && V.k === 1) dispatchEvent(new CustomEvent("deskin", {detail: V.id})); if (!V.k) { V.was = null; setModel(null); } }
    if (V.k === 1 && V.id === "work" && V.model.length && !S.trace && (!calm.matches || V.held)) { if (!V.held) V.spin += dt * 0.55; poseModel(); trace(false, true); S.draw = turning = true; }
    if (S.roll) { const d = calm.matches || Math.abs(S.roll) < 0.002 ? S.roll : S.roll * (1 - Math.exp(-dt * 11)); S.roll -= d; S.az += d; S.trace = busy = true; }
    if (S.vel && !down) { S.az += S.vel * dt * 1000; S.vel *= Math.exp(-dt * 2.8); if (Math.abs(S.vel) < 2e-5) S.vel = 0; S.trace = busy = true; }
    hop.forEach((h, g) => { const want = V.id ? +(g === G[V.id] || V.id === "work" && (g === G.model || g < 1)) : S.hot < 0 || S.hot === g ? 1 : 0.22, d = want - h.a; if (Math.abs(d) > 0.01) { h.a += calm.matches ? d : d * Math.min(1, dt * 11); S.draw = busy = true; } else if (h.a !== want) { h.a = want; S.draw = true; } if (h.v || h.y) { h.v -= 9 * dt; h.y += h.v * dt; if (h.y <= 0) { h.y = 0; h.v = h.v < -0.5 ? -h.v * 0.38 : 0; } for (const p of prims) if (p.g === g) { p.c[1] = p.y0 + h.y; measure(p); } S.trace = busy = true; } });
    if (now - tock > 110 && !calm.matches) { tock = now; S.t += 0.11; S.draw = true; } if (S.trace || S.rough && !busy && !down) { const a = performance.now(), f = busy || !!down; trace(f); S[f ? "quick" : "cost"] = performance.now() - a; if (f && S.quick > 13 && ++S.over > 5) S.slow = true; } if (S.draw) { const a = performance.now(); draw(); S.paint = performance.now() - a; }
    if (document.hidden) { last = 0; return; } if (busy || down || turning) wake(); else if (!calm.matches) { last = 0; nap = setTimeout(wake, 100); } }
  // the address says what is open, so back, forward and shared links all work
  function sync(first) { const first_ = location.hash.slice(1).split("/")[0], id = VIEWS.includes(first_) ? first_ : null; if (id === V.id) return; dispatchEvent(new CustomEvent("deskgo", {detail: id})); point(-1); if (id && V.k && V.was !== id) V.k = 0; S.vel = S.roll = 0; if (S.held && id !== "wiki") turn("wiki", false); if (id) { V.was = id; if (first) V.k = 0.999; } V.id = id; S.trace = true; wake(); }
  const VIEWS = ITEMS.filter(t => t.href[0] === "#").map(t => t.id); addEventListener("hashchange", () => sync()); addEventListener("popstate", () => sync()); window.Desk = {model: setModel, turn, hop(id) { if (!calm.matches) { hop[G[id]].v = 1.1; wake(); } }, close() { history.pushState(null, "", location.pathname + location.search); sync(); }, screen() { const c = view(), a = project(c, add(lap.c, apply(lap.M, [-lap.s[0], lap.s[1], lap.s[2]]))), b = project(c, add(lap.c, apply(lap.M, [lap.s[0], -lap.s[1], lap.s[2]]))), X = v => (v + 1) / 2 * S.W, Y = v => (1 - v) / 2 * S.H; const rim = S.ch * 1.5; return {left: X(a.x), top: Y(a.y) + rim, width: X(b.x) - X(a.x), height: Y(b.y) - Y(a.y) - rim * 1.7};   // inside the frame, never over it
     }};
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); }); new MutationObserver(() => { S.trace = true; wake(); }).observe(root, {attributeFilter: ["data-palette"]}); new ResizeObserver(() => { layout(); poseModel(); wake(); if (V.id && V.k === 1) dispatchEvent(new CustomEvent("deskin", {detail: V.id})); }).observe(stage); layout(); trace(); draw(); wake(); setTimeout(() => sync(true));
})();
