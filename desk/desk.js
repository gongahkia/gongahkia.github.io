"use strict";
// the desk: a small ray tracer, its things and how they move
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


  // v11's ANSI families, each dark, normal and light
  const HEX = {paper: "#faf9f6", ink: "#242a24"}, rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
  const u32 = h => { const [r, g, b] = rgb(h); return (255 << 24 | b << 16 | g << 8 | r) >>> 0; }, blend = (a, b, t) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join(""); }, tones = h => [blend(h, HEX.ink, 0.55), h, blend(h, HEX.paper, 0.5)];
  const FAMS = {desk: ["#a9ada3", "#e4e3dc", HEX.paper], ink: ["#121512", "#242a24", "#4b5249"], laptop: tones("#7d8479"), red: tones("#a33b2b"), blue: tones("#315d78"), ochre: tones("#9a7419"), magenta: tones("#7a3b69"), cyan: tones("#2f6f73"), green: tones("#5d7a4f"), paper: ["#bdb9ab", "#e2ddcf", "#f6f2e6"], screen: ["#3d4a3b", "#7f9e72", "#b9d8a8"], bun: tones("#b0702c"), lilac: tones("#b77ad0"), brown: tones("#6e431c"), maroon: tones("#7a2733"), olive: tones("#a7a23a"), skin: tones("#d9a77c"), suit: tones("#6f7590")}, FAMU = Object.values(FAMS).map(t => t.map(u32));
  // each thing on the desk: its link, the line it says and its hue
  const ITEMS = window.DESK, GROUPS = ["desk", "decor", ...ITEMS.map(t => t.id), "coffee", "chalk", ...CV.built.map(w => w.id), "writing-decor", "wiki-decor", "about-decor", "reader", "general", "tech", "cap", "case", "github", "cert", "xcom", "film", "goodreads", ...years.slice(1).map(y => "y" + y)], G = Object.fromEntries(GROUPS.map((k, i) => [k, i])), F = Object.fromEntries(Object.keys(FAMS).map((k, i) => [k, i]));
  let prims = [];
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
  // a windswept bonsai in a shallow tray: a bent trunk, and leaves trimmed into flat clouds
  function bonsai(g, x, z) {
    const at = v => add([x, 0, z], v), limb = (pts, r0, r1) => pts.slice(1).forEach((b, i) => { const a = pts[i], d = b.map((v, n) => v - a[n]), len = Math.hypot(...d), r = r0 + (r1 - r0) * i / Math.max(1, pts.length - 2); cyl(g, "trunk", "brown", 0.22, at(a.map((v, n) => v + d[n] / 2)), [r, len / 2 + r * 0.4], alongY(d)); });
    for (const s of [-1, 1]) box(g, "sole", "ink", 0.2, at([s * 0.15, 0.012, 0]), [0.03, 0.012, 0.09]);
    box(g, "pot", "blue", 0.5, at([0, 0.062, 0]), [0.205, 0.04, 0.125]); box(g, "pot", "blue", 0.72, at([0, 0.108, 0]), [0.225, 0.012, 0.145]); ell(g, "moss", "green", 0.62, at([0.03, 0.118, 0]), [0.17, 0.03, 0.1]);
    limb([[0.07, 0.11, 0], [0.03, 0.22, 0.01], [-0.07, 0.32, 0], [-0.05, 0.43, -0.01], [0.04, 0.54, 0]], 0.042, 0.02); limb([[-0.06, 0.32, 0], [-0.2, 0.37, 0.03]], 0.018, 0.018); limb([[-0.05, 0.42, 0], [0.1, 0.44, 0.02], [0.2, 0.43, 0.03]], 0.018, 0.014);
    for (const [c, s] of [[[-0.23, 0.4, 0.03], [0.14, 0.04, 0.1]], [[-0.18, 0.43, 0.02], [0.08, 0.035, 0.07]], [[0.23, 0.465, 0.03], [0.14, 0.04, 0.1]], [[0.19, 0.495, 0.02], [0.08, 0.035, 0.07]], [[0.03, 0.585, 0], [0.16, 0.05, 0.12]], [[0.01, 0.63, 0], [0.09, 0.045, 0.08]]]) ell(g, "foliage", "green", 0.66, at(c), s);
    return {at: [x, 0, z], top: at([0.02, 0.7, 0])};
  }
  const CUP = [0.64, 1.38];
  const SCENES = {
    home() {
      const {hinge, top} = laptop(G.work, [-0.2, 0.025, -0.32], 0.12);
      const [bx, bz] = [1.08, -0.62], tree = bonsai(G.wiki, bx, bz);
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
      const [qx, qz] = [-0.22, 1.17];
      const folder = {at: [qx, 0, qz], M: Ry(0.12)}; box(G.resume, "manila", "ochre", 0.7, [qx, 0.014, qz], [0.21, 0.014, 0.29], folder.M); folder.sheet = box(G.resume, "resume", "paper", 0.97, [qx, 0.014, qz], [0.18, 0.003, 0.26], folder.M); folder.flap = box(G.resume, "flap", "ochre", 0.62, [qx, 0.032, qz], [0.21, 0.003, 0.075], folder.M);
      // a trophy at the front right, for education, experience and awards
      const trophyTop = RECORD.trophy(G.about, ...CUP, 0.2, 1.1);
      return {
        anchors: {about: trophyTop, resume: [qx, 0.01, qz], work: top, wiki: tree.top, writing: [nx, 0.03, nz], mail: [ex, 0.03, ez], climbing: from(0, 0.32), running: [rx, 0.26, rz]},
        mug: mugTop, screen: [hinge, top], letter, folder, tree, pad, pouch, run: [rx, 0, rz], chalk: from(0.24, 0.06),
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

  const $ = s => document.querySelector(s), stage = $("#desk"), cv = $("#px"), ctx = cv.getContext("2d"), root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)"), ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  const top_ = () => box(G.desk, "desk", "desk", 1, [0, -0.06, 0], [6, 0.06, 6]); top_();
  const scene = SCENES.home(), TARGET = [0, 0.12, 0.12], HOMES = prims.slice();
  // ---------- the rooms: writing, wiki and about, each laid out on the desk round the thing that leads to it ----------
  const STAND = [0, -1, 0, 0, 0, 1, -1, 0, 0], ALB = {red: 0.5, ochre: 0.74, green: 0.6, magenta: 0.55, paper: 0.95, blue: 0.62, cyan: 0.7, ink: 0.2, laptop: 0.8};
  const blendM = (A, B, t) => { const m = A.map((v, i) => v + (B[i] - v) * t), x = norm([m[0], m[3], m[6]]), y0 = [m[1], m[4], m[7]], d = dot(x, y0), y = norm(y0.map((v, i) => v - x[i] * d)), z = cross(x, y); return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]; };
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  const ROOMS = {}, room = (id, r, build) => { const a = prims.length, slots = build(); ROOMS[id] = {...r, slots, ps: prims.slice(a), of: Object.fromEntries(r.items.map(([g, name, part]) => [G[g], {name, part}]))}; for (const p of ROOMS[id].ps) { p.room = id; measure(p); } };
  // this year's notebook lies open; the years before it stand in a file box, which widens by a spine each year
  room("writing", {az: 0.12, el: 0.66, lay: [0.3, 1.02, 0], items: [["writing", years[0], years[0]], ...years.slice(1).map(y => ["y" + y, y, y])]}, () => {
    const old = years.slice(1).reverse(), R = Ry(-0.24), w = old.length * 0.041 + 0.02, at = (x, y, z) => add([0.84 + w, 0, 0.36], apply(R, [x, y, z])), d = G["writing-decor"], fams = ["blue", "red", "green", "ochre", "magenta", "cyan"], slots = {};
    if (old.length) { box(d, "file", "ochre", 0.9, at(0, 0.008, 0), [w, 0.008, 0.2], R); box(d, "file", "ochre", 0.9, at(0, 0.16, -0.2), [w, 0.16, 0.008], R); box(d, "file", "ochre", 0.9, at(0, 0.07, 0.2), [w, 0.07, 0.008], R); for (const s of [-1, 1]) box(d, "file", "ochre", 0.9, at(s * w, 0.12, 0), [0.008, 0.12, 0.2], R); }
    old.forEach((y, i) => { const f = fams[i % fams.length]; slots[y] = [box(G["y" + y], "book", f, ALB[f], at((i - (old.length - 1) / 2) * 0.08, 0.27, 0), [0.17, 0.032, 0.25], mul(R, STAND), {band: true})]; });
    return slots;
  });
  // the bonsai stays where it is, on raked sand, and the shelves come in beside it: general on the left and tech on the right
  room("wiki", {az: 0.2, el: 0.4, lay: [1.0, -0.02, 0], items: [["general", "General notes", "General"], ["tech", "Tech notes", "Tech"], ["wiki", "Download the wiki", DUMP]]}, () => {
    const d = G["wiki-decor"], [ox, , oz] = scene.tree.at, slots = {};
    for (const [key, g, cx, fams] of [["General", "general", -0.68, ["red", "ochre", "magenta", "paper"]], ["Tech", "tech", 0.76, ["blue", "cyan", "ink", "blue", "laptop", "cyan", "green"]]]) {
      const thick = fams.map((_, i) => 0.032 + 0.01 * ((i * 7) % 3)), total = thick.reduce((t, w) => t + 2 * w + 0.006, 0); let x = ox + cx - total / 2;
      slots[key] = fams.map((fam, i) => { const t = thick[i], h = 0.2 + 0.03 * ((i * 5) % 4); x += t; const p = box(G[g], "book", fam, ALB[fam], [x, h, oz], [0.15 + 0.02 * (i % 2), t, h], STAND, {band: true}); x += t + 0.006; return p; });
      const sx = cx < 0 ? -1 : 1, ex = ox + cx + sx * (total / 2 + 0.014); box(d, "sole", "ink", 0.2, [ex, 0.17, oz], [0.008, 0.17, 0.14]); box(d, "sole", "ink", 0.2, [ex - sx * 0.09, 0.006, oz], [0.09, 0.006, 0.14]);
    }
    box(d, "sand", "paper", 0.95, [ox, 0.01, oz + 0.1], [0.38, 0.01, 0.36]); ell(d, "stone", "laptop", 0.45, [ox + 0.24, 0.035, oz + 0.3], [0.065, 0.04, 0.045], Ry(0.4)); ell(d, "stone", "laptop", 0.6, [ox + 0.14, 0.03, oz + 0.36], [0.035, 0.022, 0.03]);
    return slots;
  });
  // the trophy stays where it is; a cap, a briefcase and a row of logos join it
  room("about", {az: 0.2, el: 0.6, items: [["case", "Experience", "Experience"], ["cap", "Education", "Education"], ["about", "Awards", "Awards"], ["github", "GitHub", LINKS.github], ["cert", "LinkedIn", LINKS.linkedin], ["xcom", "X", LINKS.x], ["film", "Letterboxd", LINKS.letterboxd], ["goodreads", "Goodreads", LINKS.goodreads]]}, () => {
    const k = 1.1, put = (x, z, r) => { const R = Ry(r); return [R, v => add([CUP[0] + x, 0, CUP[1] + z], apply(R, v.map(t => t * k))), v => v.map(t => t * k)]; };
    { const [R, at, sz] = put(-1.17, -0.03, 0.35), g = G.cap; cyl(g, "capbody", "ink", 0.2, at([0, 0.065, 0]), sz([0.095, 0.065]), R); box(g, "board", "ink", 0.22, at([0, 0.138, 0]), sz([0.17, 0.008, 0.17]), mul(R, Ry(0.785))); cyl(g, "tassel", "ochre", 0.74, at([0, 0.15, 0]), sz([0.018, 0.006]), R); cyl(g, "tassel", "ochre", 0.74, at([0.12, 0.15, 0]), sz([0.006, 0.12]), mul(R, Rz(Math.PI / 2))); cyl(g, "tassel", "ochre", 0.74, at([0.235, 0.1, 0]), sz([0.008, 0.045]), R); ell(g, "tassel", "ochre", 0.74, at([0.235, 0.045, 0]), sz([0.018, 0.022, 0.018]), R); }
    { const [R, at, sz] = put(-0.58, -0.31, -0.1), g = G.case; box(g, "case", "brown", 0.3, at([0, 0.13, 0]), sz([0.2, 0.13, 0.055]), R); box(g, "sole", "ink", 0.2, at([0, 0.275, 0]), sz([0.055, 0.008, 0.012]), R); for (const s of [-1, 1]) box(g, "sole", "ink", 0.2, at([s * 0.05, 0.268, 0]), sz([0.008, 0.012, 0.012]), R); }
    // the logos stand in a row in front, square to where you look from
    const Q = Ry(0.2), T = mul(Q, Rx(-0.22)), T0 = 0.1, spot_ = n => add([CUP[0] - 0.6, 0, CUP[1] + 0.64], apply(Q, [(n - 2) * 0.3, 0, 0])), tile = (g, mat, fam, alb, n) => box(g, mat, fam, alb, add(spot_(n), [0, 0.1, 0]), [T0, T0, 0.024], T);
    { const g = G.github, at = v => add(spot_(0), apply(Q, v)); ell(g, "octo", "ink", 0.03, at([0, 0.075, 0]), [0.05, 0.065, 0.045], Q); for (const a of [-1.15, -0.4, 0.4, 1.15, 2.5, 3.8]) ell(g, "octo", "ink", 0.03, at([0.07 * Math.sin(a), 0.016, 0.07 * Math.cos(a)]), [0.018, 0.016, 0.05], mul(Q, Ry(a))); ell(g, "octoface", "ink", 0.2, at([0, 0.19, 0]), [0.125, 0.098, 0.085], T); for (const d of [-1, 1]) ell(g, "octo", "ink", 0.03, at([d * 0.075, 0.262, 0]), [0.026, 0.045, 0.024], mul(Q, Rz(-d * 0.35))); }
    tile(G.cert, "linkedin", "blue", 0.3, 1);
    { const at = (x, z) => add(spot_(2), apply(T, [x, 0.115, z])); box(G.xcom, "octo", "ink", 0.03, at(0, -0.008), [0.014, 0.14, 0.014], mul(T, Rz(-0.7))); box(G.xcom, "xbar", "ink", 0.2, at(0, 0), [0.034, 0.132, 0.024], mul(T, Rz(0.62))); }
    tile(G.film, "film", "ink", 0.2, 3); tile(G.goodreads, "goodreads", "paper", 0.95, 4);
  });
  // the book that comes off a shelf and opens: the pages under your right hand, and the ones already turned
  const half = {lo: box(G.reader, "page", "paper", 0.9, [0, 0, 0], [0.1, 0.1, 0.1], I, {hide: true}), hi: box(G.reader, "turned", "paper", 0.9, [0, 0, 0], [0.1, 0.1, 0.1], I, {hide: true})};
  // more coffee, from a mug that only comes when you ask
  const jug = [cyl(G.coffee, "mug", "blue", 0.85, [0, 0, 0], [0.13, 0.15], I, {hide: true}), ell(G.coffee, "mug", "blue", 0.85, [0.14, 0.01, 0], [0.035, 0.08, 0.04], I, {hide: true})], stream = cyl(G.coffee, "stream", "brown", 0.1, [0, 0, 0], [0.016, 0.1], I, {hide: true});
  // chalk runs out while you point at the bag and gathers on the desk, for as long as the tab is open
  const CHALK = "chalk", heap = HOMES.filter(p => p.mat === "chalk"); for (let n = 0; n < 16; n++) { const top = n > 8, a = ((n * 0.618) % 1 - 0.5) * (top ? 0.7 : 1.1) - 0.12, d = top ? 0.3 + 0.045 * (n % 4) : 0.34 + 0.04 * (n % 4) + 0.008 * n; heap.push(ell(G.climbing, "chalk", "paper", 1, add(scene.pouch.at, apply(scene.pouch.F, [d * Math.cos(a), (top ? 0.02 : 0.008) + 0.003 * n, d * Math.sin(a)])), [0.09 + 0.012 * (n % 3), 0.03 + 0.005 * (n % 4), 0.08], Ry(n))); }
  for (const p of heap) p.full = p.s; let spilt = 0; try { spilt = Math.min(heap.length, +sessionStorage.getItem(CHALK) || 0); } catch { /* private mode */ }
  const pile = () => heap.forEach((p, n) => { const e = ease(spilt - n); p.hide = !e; p.s = p.full.map(v => v * e); measure(p); if (p.rest) { p.rest.hide = p.hide; p.rest.s = p.s; } }); pile();
  const spill = to => { const n = Math.ceil(spilt); spilt = to; if (Math.ceil(spilt) !== n) try { sessionStorage.setItem(CHALK, Math.ceil(spilt)); } catch { /* private mode */ } pile(); };
  for (const p of heap) p.g = G.chalk;   // its own thing to click, to clean it up
  // how the bag shuts: its stiff rim stays round, the collar inside puckers to a point, and the cord is drawn out through a front eyelet until its toggle sits tight
  const SEALED = "sealed", lie = [scene.pouch.F[0], 0, scene.pouch.F[6]], onBag = (x, y, z) => add(scene.pouch.at, apply(scene.pouch.F, [x, 0.145 + y, z])), cordM = alongY(lie), tie = {tuft: ell(G.climbing, "pleat", "magenta", 0.62, [0, 0, 0], [0.05, 0.05, 0.05], cordM), cord: cyl(G.climbing, "cord", "ochre", 0.3, [0, 0, 0], [0.011, 0.05], cordM), knot: ell(G.climbing, "cord", "ochre", 0.3, [0, 0, 0], [0.022, 0.022, 0.022], I), toggle: ell(G.climbing, "toggle", "ink", 0.2, [0, 0, 0], [0.03, 0.036, 0.026], cordM)};
  let sealed = false, shut = 0; try { sealed = !!sessionStorage.getItem(SEALED); } catch { /* private mode */ }
  function cinch(q, tug = 0) { shut = q; const len = 0.07 + 0.12 * q + tug, top = 0.1, put = (p, c, s = p.s) => { p.c = c; p.s = s; measure(p); if (p.rest) { p.rest.c = [...c]; p.rest.s = s; p.rest.hide = p.hide; } }; tie.tuft.hide = q < 0.6;
    put(tie.tuft, onBag(0.185, 0.01, 0), [0.05, 0.05 * clamp((q - 0.6) / 0.4, 0.02, 1), 0.05]); put(tie.cord, onBag(top - len / 2, -0.085, 0.125), [0.011, len / 2]); put(tie.knot, onBag(top - len, -0.085, 0.125)); put(tie.toggle, onBag(top - 0.06 * (1 - q), -0.088, 0.13)); }
  cinch(+sealed);

  // where the flap and the sheet are, from shut (0) to fully out (1)
  function poseFolder(open, out) { const {at, M, flap, sheet} = scene.folder, put = (p, v, R) => { p.c = add(at, apply(M, v)); p.M = R; measure(p); }, ph = -open * 2.9, o = apply(Rx(ph), [0, 0, 0.075]); put(flap, [0, 0.032 + o[1], -0.29 + o[2]], mul(M, Rx(ph))); const e = clamp(out * 1.7, 0, 1), up = clamp(out * 1.7 - 0.7, 0, 1), up2 = up * up * (3 - 2 * up); put(sheet, [0, 0.014 + 0.36 * up2, -0.58 * e + 0.16 * up2], mul(M, Rx(0.85 * up2))); }
  poseFolder(0, 0); for (const p of prims) { measure(p); p.y0 = p.c[1]; p.rest = {c: [...p.c], M: p.M, s: p.s, hide: p.hide, corners: p.corners}; }
  const HOME = prims, L0 = norm([-0.55, 1, 0.5]); let L = L0;
  // a is how much of a thing shows, c how much of it is in colour
  const hop = GROUPS.map((_, g) => ({y: 0, v: 0, a: +(g < G["writing-decor"]), c: 0})), V = {id: null, was: null, k: 0, pick: null, box: null, az: 0, read: null, next: null, p: 0, o: 0}, S = {az: 0.28, turn: calm.matches ? 0 : -0.9, vel: 0, roll: 0, hot: -1, t: 0, est: 20, step: 2, mix: 0, table: false, trace: true, draw: true};
  const dark = () => root.dataset.palette === "dark";

  // ---------- the work table: the projects stand in a ring you can turn, and the one you pick spins in the middle ----------
  prims = []; top_();
  const LEAN = {"skill-hunter": 0.75, "sea-kayak": 0.2, "hot-cross-buns": 0.3}, RING = 1.12, FRONT = [0, 0], MID = [0, 0.2, 0], BIG = 0.54, SMALL = 0.36;
  const TOYS = CV.built.map((w, n) => {
    const key = w.id === "bag-of-noids" ? "hot-cross-buns" : w.id, g = G[w.id], a = prims.length, b = BOBS.length; if (PROJECTS[key]) PROJECTS[key](g, 0, 0, 0); else box(g, "book", "green", 0.5, [0, 0.07, 0], [0.24, 0.07, 0.32], Ry(0.2)); /* a plain book until it has a model */ const ps = prims.slice(a), lo = [9, 9, 9], hi = [-9, -9, -9];
    for (const p of ps) { measure(p); p.c0 = p.c; p.M0 = p.M; p.s0 = p.s; for (const c of p.corners) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i]); hi[i] = Math.max(hi[i], c[i]); } }
    return {id: w.id, g, ps, bob: BOBS[b], mid: mixv(lo, hi, 0.5), tall: (hi[1] - lo[1]) / 2, size: Math.hypot(...hi.map((v, i) => v - lo[i])) / 2, lean: LEAN[key] || 0, ang: n * Math.PI * 0.4, head: 0, from: [0, 0], to: [0, 0], m: 1, k: 0, spin: 0, nod: 0};
  });
  const TABLE = prims, here = () => ROOMS[V.id], past = () => ROOMS[V.id || V.was], held = () => here() && !S.table ? V : S; prims = HOME;
  function poseToy(t) {
    const e = ease(t.k), k = (SMALL + (BIG - SMALL) * e) / t.size, turned = t.head + (t.spin - t.head) * e, x = RING * Math.sin(t.ang), z = RING * Math.cos(t.ang), lean = t.lean * e, R = mul(mul(Ry(S.az), Rx(lean)), Ry(turned - S.az)), at = [x + (FRONT[0] - x) * e, (t.tall * Math.cos(lean) + t.size * Math.sin(lean) * 0.85) * k + 0.28 * Math.sin(Math.PI * e) + hop[t.g].y, z + (FRONT[1] - z) * e];
    const N = t.nod > 0 ? mul(Rz(0.14 * Math.sin(t.nod * 9) * t.nod), Rx(0.2 * Math.sin(t.nod * 13) * t.nod)) : null;
    for (const p of t.ps) { let c = p.c0, M = p.M0; if (N && t.bob?.prims.includes(p)) { c = add(t.bob.pivot, apply(N, c.map((v, i) => v - t.bob.pivot[i]))); M = mul(N, M); } p.c = add(at, apply(R, c.map((v, i) => (v - t.mid[i]) * k))); p.M = mul(R, M); p.s = p.s0.map(v => v * k); measure(p); }
  }
  TOYS.forEach(poseToy);
  const swap = on => { if (on === S.table) return; S.table = on; prims = on ? TABLE : HOME; if (on) { V.home = S.az; S.az = 0; } else { S.az = V.home; V.pick = null; for (const t of TOYS) { t.k = 0; poseToy(t); } } S.vel = S.roll = S.mix = 0; down = null; stage.classList.remove("drag"); };
  // the rest close up evenly round the one you pick, two behind it and two in front, so nothing stands between it and you
  const TAU = 2 * Math.PI, close = (a, b) => a - Math.round((a - b) / TAU) * TAU;
  function gather(t, old) {
    const rest = TOYS.filter(o => o !== t), fixed = rest.filter(o => o !== old), slot = (n, c) => S.az + Math.PI / 4 + (n + c) * TAU / rest.length; let best = 0, cost = Infinity;
    for (let c = 0; c < rest.length; c++) { let sum = 0; for (const o of fixed) sum += (close(slot(rest.indexOf(o), c), o.ang) - o.ang) ** 2; if (sum < cost) { cost = sum; best = c; } }
    rest.forEach((o, n) => { const a = slot(n, best), h = S.az + 0.45 * Math.sin(a - S.az), jump = !old || calm.matches || o.k === 1; if (jump) { o.ang = a; o.head = h; } o.from = [o.ang, o.head]; o.to = [close(a, o.ang), close(h, o.head)]; o.m = jump ? 1 : 0; if (o === old) o.spin = close(o.spin, h); if (jump) poseToy(o); }); t.m = 1;
  }
  function pick(id) { const t = TOYS.find(t => t.id === id); if (!t || V.pick === t) return; gather(t, V.pick); V.pick = t; t.spin = t.head; t.nod = 1; S.trace = true; if (calm.matches) for (const o of TOYS) { o.k = +(o === t); poseToy(o); } wake(); }

  // ---------- layout ----------
  const PX = 90000, BAYER = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21].map(v => (v + 0.5) / 64);
  const camTo = (at, az, el, d) => { const b = camBasis(az, el); return {...b, pos: at.map((v, i) => v - b.fwd[i] * d)}; };
  // the closest camera that keeps every point inside [x0, x1, y0, y1], from every angle given
  function fit(pts, at, el, angles, [x0, x1, y0, y1]) {
    const span = d => { let a = 9, b = -9, c = 9, e = -9; for (const az of angles) { const cam = {...camTo(at, az, el, d), asp: S.asp, ox: 0, oy: 0}; for (const w of pts) { const q = project(cam, w); if (q.z < 0.2) return [-9, 9, -9, 9]; a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.y); e = Math.max(e, q.y); } } return [a, b, c, e]; };
    let lo = 1, hi = 40; for (let n = 0; n < 18; n++) { const d = (lo + hi) / 2, [a, b, c, e] = span(d); if (b - a < x1 - x0 && e - c < y1 - y0) hi = d; else lo = d; }
    const [a, b, c, e] = span(hi); return {d: hi, ox: (x0 + x1 - a - b) / 2, oy: (y0 + y1 - c - e) / 2, high: e - c};
  }
  const head = $("header"), foot_ = $("footer");
  function layout() {
    const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return; S.dpr = Math.min(3, devicePixelRatio || 1); S.phone = W < 760; S.px = Math.max(1, Math.round(Math.max(1.6, Math.sqrt(W * H / PX)) * S.dpr)) / S.dpr;
    S.cols = Math.ceil(W / S.px); S.rows = Math.ceil(H / S.px); S.W = S.cols * S.px; S.H = S.rows * S.px; S.asp = S.W / S.H; head.style.setProperty("--px", S.px + "px"); S.el = S.phone ? 0.86 : 0.6; cv.width = S.cols; cv.height = S.rows; cv.style.width = S.W + "px"; cv.style.height = S.H + "px"; S.img = ctx.createImageData(S.cols, S.rows); S.buf = new Uint32Array(S.img.data.buffer);
    const Y = y => 1 - 2 * y / S.H, X = x => 2 * x / S.W - 1, gap = S.phone ? 34 : 30, hh = head.offsetHeight, top = S.phone ? 118 : clamp(H * 0.09, 40, 90), side = S.phone ? 8 : 40;
    const pts = HOME.slice(1).filter(p => !p.rest.hide && !p.room && p.mat !== "chalk").flatMap(p => p.rest.corners), around = Array.from({length: 18}, (_, n) => n * 0.35);
    const f = fit(pts, TARGET, S.el, around, [X(side), X(W - side), Y(H - foot_.offsetHeight - 8), Y(top + hh + gap)]); const spare = S.phone ? (Y(top + hh + gap) - Y(H - foot_.offsetHeight - 8) - f.high) / 2 : 0, lift = Math.max(0, spare - 0.16); S.dist = f.d; S.ox = 0; S.oy = f.oy + lift;
    // on a tall screen the greeting comes down to sit just above the desk
    const high = (1 - (Y(H - foot_.offsetHeight - 8) + Y(top + hh + gap)) / 2 - f.high / 2 - lift) / 2 * S.H; head.style.top = Math.max(top, high - gap - hh) + "px";
    const reach = [[0, BIG * 1.9, 0]]; for (let n = 0; n < 16; n++) for (const y of [0, SMALL * 1.7]) reach.push([(RING + SMALL * 0.9) * Math.sin(n * Math.PI / 8), y, (RING + SMALL * 0.9) * Math.cos(n * Math.PI / 8)]);
    S.tab = fit(reach, MID, 0.66, [0], S.phone ? [X(14), X(W - 14), Y(H * 0.42), Y(78)] : [X(W * 0.04), X(W * 0.49), Y(H * 0.92), Y(H * 0.12)]);
    const left = S.phone ? [X(14), X(W - 14), Y(H * 0.42), Y(78)] : [X(W * 0.04), X(W * 0.49), Y(H * 0.9), Y(H * 0.1)];
    for (const [id, r] of Object.entries(ROOMS)) { const ws = [...r.ps, ...HOME.filter(p => p.g === G[id] && !p.rest.hide)].flatMap(p => p.rest.corners), lo = [0, 1, 2].map(i => Math.min(...ws.map(w => w[i]))), hi = [0, 1, 2].map(i => Math.max(...ws.map(w => w[i]))), at = mixv(lo, hi, 0.5), el = S.phone ? Math.max(r.el, 0.6) : r.el; r.cam = {at, el, ...fit(ws, at, el, around, left)}; }
    S.left = S.phone ? left : [X(W * 0.03), X(W * 0.49), Y(H * 0.93), Y(H * 0.05)]; if (V.read) V.read.cam = pageCam(V.read);
    const n = S.cols * S.rows; S.id = new Int16Array(n); S.far = new Float32Array(n); S.lum = new Float32Array(n); S.mk = new Uint8Array(n); S.who = new Int8Array(n); S.line = new Uint8Array(n); S.trace = S.draw = true; V.box = null;
  }

  // ---------- the camera ----------
  const lap = HOME.find(p => p.mat === "screen"), glide = k => k * k * k * (k * (k * 6 - 15) + 10), sweep = (a, b, t) => { const fwd = norm(mixv(a.fwd, b.fwd, t)), right = norm(cross(fwd, mixv(a.up, b.up, t))); return {pos: mixv(a.pos, b.pos, t), fwd, right, up: cross(right, fwd), asp: S.asp}; };
  const facing = (c, M, n, up, d) => { const f = apply(M, n); return {pos: add(c, f.map(v => v * d)), fwd: f.map(v => -v), up: apply(M, up)}; };
  function view() {
    if (S.table) return {...camTo(MID, S.az, 0.66, S.tab.d), az: S.az, asp: S.asp, ox: S.tab.ox, oy: S.tab.oy};
    const az = S.az + S.turn, a = camAt(az, S.el, S.dist), t = glide(V.k), r = past();
    if (!V.k) { const q = act?.t.id === "resume" ? ease((act.at - 0.75) / 0.9) * (1 - ease((act.at - 2.2) / 0.9)) : 0; if (!q) return {...a, az, asp: S.asp, ox: 0, oy: S.oy}; const {at, M} = scene.folder; return {...sweep(a, facing(add(at, apply(M, [0, 0.374, -0.42])), mul(M, Rx(0.85)), [0, 1, 0], [0, 0, -1], 0.3 / TANH / Math.min(1, S.asp * 1.3)), q), az, ox: 0, oy: S.oy * (1 - q)}; }
    if (!r) return {...sweep(a, facing(lap.c, lap.M, [0, 0, 1], [0, 1, 0], Math.min(0.34 / TANH, 0.5 / (TANH * S.asp)) * 0.9), t), az, ox: 0, oy: S.oy * (1 - t)};   // close enough that the screen is all you see
    // round to the front of the room, then down to a single page of it
    let c = {at: mixv(TARGET, r.cam.at, t), az: az + (V.az - az) * t, el: S.el + (r.cam.el - S.el) * t, d: S.dist * (r.cam.d / S.dist) ** t, ox: r.cam.ox * t, oy: S.oy + (r.cam.oy - S.oy) * t};
    if (V.p && V.read) { const q = glide(V.p) * t, g = V.read.cam, to = close(g.yaw, V.az); c = {at: mixv(c.at, g.at, q), az: c.az + (to - c.az) * q, el: c.el + (g.el - c.el) * q, d: c.d * (g.d / c.d) ** q, ox: c.ox + (g.ox - c.ox) * q, oy: c.oy + (g.oy - c.oy) * q}; }
    return {...camTo(c.at, c.az, c.el, c.d), az: c.az, asp: S.asp, ox: c.ox, oy: c.oy};
  }

  // ---------- a page of its own for everything you open, set from its real words ----------
  const TW = 190; let SHEET = null;
  function setPage(title, art, w, h) {
    const H = Math.round(TW * h / w), c = Object.assign(document.createElement("canvas"), {width: TW, height: H}), g = c.getContext("2d", {willReadFrequently: true}), m = 16; let y = 30; g.fillStyle = "#fff"; g.fillRect(0, 0, TW, H); g.fillStyle = "#000"; g.font = "600 21px Fraunces, serif";
    let line = ""; const put = () => { if (y < H * 0.45) g.fillText(line, m, y, TW - 2 * m); y += 23; }; for (const word of title.split(" ")) { if (line && g.measureText(line + " " + word).width > TW - 2 * m) { put(); line = word; } else line = line ? line + " " + word : word; } put(); y += 2;
    const bars = (text, x0, t, pitch, gap) => { let x = x0; for (const word of text.split(/\s+/)) { const n = word.length * gap; if (!n) continue; if (x > x0 && x + n > TW - m) { x = x0; y += pitch; } if (y > H - 30) return; g.fillRect(x, y, Math.min(n, TW - m - x), t); x += n + 4; } y += pitch; };
    for (const el of art?.children || []) { if (y > H - 30) break; const tag = el.tagName; if (/^H\d/.test(tag)) { y += 5; bars(el.textContent, m, 5, 10, 3.6); y += 1; } else if (tag === "UL" || tag === "OL") { for (const li of el.children) if (y < H - 30) { g.fillRect(m, y, 3, 3); bars(li.textContent, m + 9, 3, 8, 2.5); } y += 5; } else if (tag === "PRE") { for (const row of el.textContent.split("\n")) { if (y > H - 30) break; bars(row.trim(), m + 6 + (row.length - row.trimStart().length) * 2.5, 3, 8, 2.5); } y += 5; } else if (el.querySelector?.("img")) { const q = Math.min(60, H - 30 - y); if (q > 12) { g.strokeRect(m + 0.5, y + 0.5, TW - 2 * m - 1, q); g.beginPath(); g.moveTo(m, y + q); g.lineTo(TW * 0.4, y + q * 0.35); g.lineTo(TW * 0.6, y + q * 0.75); g.lineTo(TW * 0.72, y + q * 0.55); g.lineTo(TW - m, y + q); g.fill(); } y += q + 9; } else { bars(el.textContent, m, 3, 8, 2.5); y += 5; } }
    const d = g.getImageData(0, 0, TW, H).data; SHEET = {H, ink: Uint8Array.from({length: TW * H}, (_, i) => +(d[i * 4] < 140))};
  }
  const printed = (u, w) => SHEET && SHEET.ink[Math.min(SHEET.H - 1, Math.max(0, (w + 1) / 2 * SHEET.H | 0)) * TW + Math.min(TW - 1, Math.max(0, (u + 1) / 2 * TW | 0))];
  // cut is how much of its usual width the page keeps: drag its edge and the words get the rest
  let cut = 1; const CUT = 0.4;
  function pageCam(b) {
    const M = Ry(b.yaw), ws = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => add(b.at, apply(M, [x * b.w, 0, z * b.h]))), cam = f => ({...camTo(b.at, b.yaw, 1.12, f.d), asp: S.asp, ox: f.ox, oy: f.oy}), ends = f => { const xs = ws.map(w => project(cam(f), w).x); return [Math.min(...xs), Math.max(...xs)]; };
    let f = fit(ws, b.at, 1.12, [b.yaw], S.left); const [l, e] = ends(f), k = S.phone ? 1 : cut; if (k < 1) f = fit(ws, b.at, 1.12, [b.yaw], [l, l + (e - l) * k, S.left[2], S.left[3]]);
    return {at: b.at, yaw: b.yaw, el: 1.12, ...f, wide: (e - l) / 2 * S.W, side: [ws[1], ws[3]].map(w => { const o = project(cam(f), w); return [(o.x + 1) / 2 * S.W, (1 - o.y) / 2 * S.H]; })};
  }
  // which book it is in, and how far through
  function find_(id, {slug, part, title, art, n, of}) {
    const r = ROOMS[id], h = hash(slug), run = r.slots[part], slot = run && run[Math.min(run.length - 1, Math.floor(n / of * run.length))], f = 0.14 + (h % 61) / 100; let b;
    if (slot) { const [w, t, l] = slot.rest.s, lift = Math.max(f, 1 - f) * 2 * t, [x, z, yaw] = r.lay; b = {slot, f, yaw, w, h: l, t, lift, flat: [x, 0, z], at: [x, lift, z]}; } else { const yaw = -0.18; b = {slot: null, leaves: 1 + h % 4, yaw, w: 0.17, h: 0.24, at: add(scene.pad.at, apply(Ry(yaw), [0.18, 0, 0]))}; }
    return Object.assign(b, {slug, print: () => setPage(title, art, b.w, b.h)});
  }
  function poseBook() {
    const b = V.read || V.shut, o = V.o; if (!b) return; const {lo, hi} = half;
    if (!b.slot) { const {pad} = scene; pad.leaves.forEach((p, n) => { const e = n < b.leaves ? (o * 1.1 - 0.05 - n * 0.14) / 0.6 : 0; p.hide = e <= 0 || e >= 1; const R = mul(pad.M, Rz(Math.PI * ease(e))); place(p, add(pad.at, apply(R, [0.175, 0, 0])), R); }); const up = ease(o * 2); place(pad.pen, add(pad.pen.rest.c, [-0.36 * up, 0.2 * Math.sin(Math.PI * up), 0.02 * up]), mul(Ry(up * 1.2), pad.pen.rest.M)); return; }
    const on = o > 0, e = ease(o / 0.62), q = ease((o - 0.5) / 0.5), {t, f, w, h, slot} = b; slot.hide = on; lo.hide = hi.hide = !on; if (!on) return;
    const M = blendM(slot.rest.M, Ry(b.yaw), e), c = add(mixv(slot.rest.c, [b.flat[0], t, b.flat[2]], e), [0, 0.3 * Math.sin(Math.PI * e) + q * (b.lift - 2 * t * (1 - f)), 0]), crease = t - 2 * t * f; for (const p of [lo, hi]) { p.fam = slot.fam; p.alb = slot.alb; } lo.s = [w, t * (1 - f), h]; hi.s = [w, t * f, h];
    place(lo, add(c, apply(M, [0, crease - lo.s[1], 0])), M); const T = Rz(Math.PI * q); place(hi, add(c, apply(M, add([-w, crease, 0], apply(T, [w, hi.s[1], 0])))), mul(M, T));
  }
  const POUR = 2.3; function pour() { const at = S.pour, [x, top, z] = scene.mug, yaw = Ry(S.az), tip = 1.75 * ease((at - 0.4) / 0.35) * (1 - ease((at - 1.55) / 0.3)), away = (1 - ease(at / 0.5)) + ease((at - 1.75) / 0.5), R = mul(yaw, Rz(tip)), c = add([x, 0, z], apply(yaw, [0.124 + 0.5 * away, top + 0.5 + 2.2 * away, 0])), on = at > 0 && at < POUR; jug.forEach((p, n) => { p.hide = !on; place(p, add(c, apply(R, n ? [0.14, 0.01, 0] : [0, 0, 0])), R); });
    const y1 = top + 0.345 - Math.max(0, (at - 1.55) / 0.16) * 0.34, y0 = top + 0.345 - clamp((at - 0.66) / 0.14, 0, 1) * 0.36; stream.hide = !on || at < 0.66 || y1 <= y0 + 0.01; if (!stream.hide) { stream.s = [0.016, (y1 - y0) / 2]; place(stream, [x, (y0 + y1) / 2, z], I); } }

  // ---------- surfaces: [grey, grey from light, colour, tone, tone from light]. grey is v11's dithered drawing, tone (0 to 2) its lit one ----------
  const SURF = {PLAIN: null, LIBG: [0.03, 0, "blue", 1, 0], GOODBG: [0.98, 0, "paper", 2, 0], FACE: [0.98, 0, "skin", 2, 0], REEL1: [0.98, 0, "bun", 1.5, 0.4], REEL2: [0.98, 0, "screen", 1.4, 0.4], REEL3: [0.98, 0, "blue", 2, 0], GOOD: [0.05, 0, "brown", 1, 0], SCREEN: [0.02, 0, "ink", 0.6, 0], CODE: [0.02, 0.96, "screen", 0, 1.6], KEY: [0, 0.45, "ink", 0.5, 1], PAD: [0, 0.7, "laptop", 0, 1.4], DECK: [0, 0.9, "laptop", 0, 2], PAGES: [0.55, 0.45, "paper", 1, 1], SPINE: [0.05, 0, "red", 1, 0], RULE: [0, 0.4, "blue", 1, 0], FLAP: [0, 0.3, "ochre", 1.3, 0], STAMP: [0.12, 0, "red", 1, 0], DARK: [0.05, 0.1, "ink", 0.4, 1], LACE: [0.05, 0, "ink", 0.8, 0], COFFEE: [0.08, 0, "ochre", 0.3, 0], HEAD: [0.08, 0, "ink", 1, 0], TEXT: [0, 0.45, "laptop", 1.4, 0], ICING: [0.98, 0, "paper", 1.4, 0.6], HOLE: [0.02, 0, "ink", 0.3, 0], EYE: [0.02, 0, "ink", 0, 0], PANEL: [0.03, 0, "ink", 0.4, 0], GLYPH: [0.75, 0, "olive", 1.5, 0], WHITE: [0.98, 0, "paper", 1.5, 0.5], TIE: [0.12, 0, "red", 1, 0], CLASP: [0.9, 0, "ochre", 2, 0], INKED: [0.06, 0, "ink", 0.7, 0], UPPER: [0, 0.95, null, 0.1, 2], TOE: [0, 0.6, null, 0, 1.3], SWOOSH: [0.05, 0, "paper", 2, 0], LABEL: [0.1, 0.88, "paper", 1, 1], PLEAT: [0.72, 0.28, "magenta", 0.7, 0.9]};
  const K = Object.fromEntries(Object.keys(SURF).map((k, i) => [k, i])), LOOK = Object.values(SURF).map(s => s && {...s, 2: s[2] && F[s[2]]});
  // lines of code as plain blocks, printed on the screen itself so they tilt and shrink with it
  const CODE = [[0, 5, 9], [1, 4, 8], [2, 7, 4, 3], [2, 9], [1, 5], [0, 6, 10], [1, 4, 5]], CLAWS = [[-0.45, 0.28, 0.2, 0.13], [0.22, 0.22, 0.15, 0.11], [-0.3, 0.66, 0.26, 0.2], [0.42, 0.62, 0.25, 0.22], [-0.02, -0.06, 0.08, 0.13], [-0.6, -0.42, 0.08, 0.13], [0.58, -0.48, 0.08, 0.13]];
  function code(u, v) { const y = (0.84 - v) / 1.68 * CODE.length, n = Math.floor(y); if (n < 0 || n >= CODE.length || y - n > 0.52) return false; const [indent, ...words] = CODE[n]; let x = -0.84 + indent * 0.16; for (const w of words) { if (u >= x && u < x + w * 0.062) return true; x += w * 0.062 + 0.075; } return false; }
  const IN = ["#.....", "......", "#.###.", "#.#..#", "#.#..#", "#.#..#"], GR = [".####", "#...#", "#...#", ".####", "....#", "####."];
  const LOGO = ["........##...", ".......##....", ".......#.....", "..###...###..", ".###########.", "###########..", "##########...", "##########...", "##########...", "###########..", "############.", ".###########.", ".##########..", "..########...", "...##..##...."];   // on the lid, seen from behind
  const spot = (u, v, a, b, r, q) => ((Math.abs(u) - a) / r) ** 2 + ((v - b) / q) ** 2 < 1;
  const pleat = (x, z) => (Math.atan2(z, x) / TAU * 11 + 11) % 1 < 0.36 ? K.DARK : K.PLEAT;
  function surface(p, u, v, w, lz, nx, ny, nz) {
    switch (p.mat) {
      case "screen": if (nz < -0.5) return LOGO[Math.floor((0.36 - v) / 0.72 * 15)]?.[Math.floor((0.2 - u) / 0.4 * 13)] === "#" ? K.WHITE : K.SCREEN; return nz > 0.5 && code(u, v) ? K.CODE : K.SCREEN;
      case "keys": return ny < 0.5 ? K.PLAIN : w < 0.25 && w > -0.85 && Math.abs(u) < 0.88 ? K.KEY : w > 0.42 && w < 0.88 && Math.abs(u) < 0.28 ? K.PAD : K.DECK;
      case "leaf": case "book": if (p.band && nx < -0.5) return Math.abs(w - 0.45) < 0.13 || Math.abs(w + 0.62) < 0.05 ? K.LABEL : K.PLAIN; if (p.mat === "leaf" ? Math.abs(ny) > 0.5 : p.open && ny > 0.5) return Math.abs(u) < 0.8 && Math.abs(w) < 0.84 && (w + 1) * 3.5 % 1 < 0.32 ? K.RULE : K.LABEL; return p.mat === "book" && Math.abs(ny) < 0.5 && nx > -0.5 ? K.PAGES : K.PLAIN;
      case "page": return ny > 0.5 ? printed(u, w) ? K.INKED : K.LABEL : Math.abs(ny) < 0.5 && nx > -0.5 ? K.PAGES : K.PLAIN;
      case "turned": return ny < -0.5 ? Math.abs(u) < 0.8 && Math.abs(w) < 0.86 && (w + 1) * 9 % 1 < 0.36 ? K.RULE : K.LABEL : Math.abs(ny) < 0.5 && nx > -0.5 ? K.PAGES : K.PLAIN;
      case "stream": return K.DARK;
      case "notebook": if (ny > 0.5 && u > 0.03 && V.o > 0.45 && V.read && !V.read.slot) return printed((u - 0.515) / 0.485, w) ? K.INKED : K.PLAIN; return ny < 0.5 ? K.PLAIN : Math.abs(u) < 0.035 ? K.SPINE : Math.abs(w) < 0.85 && Math.abs(Math.abs(u) - 0.5) < 0.38 && (w + 1) * 3.5 % 1 < 0.3 ? K.RULE : K.PLAIN;
      case "envelope": return ny < 0.5 ? K.PLAIN : u > 0.62 && u < 0.88 && w > 0.3 && w < 0.78 ? K.STAMP : Math.abs(w + 1 - 1.15 * (1 - Math.abs(u))) < 0.09 ? K.FLAP : K.PLAIN;
      case "resume": return ny < 0.5 ? K.PLAIN : w > -0.86 && w < -0.7 && u > -0.75 && u < 0.2 ? K.HEAD : w > -0.55 && w < 0.88 && u > -0.75 && u < [0.7, 0.4, 0.75, 0.1][Math.floor((w + 0.55) * 5) & 3] && (w + 0.55) * 5 % 1 < 0.4 ? K.TEXT : K.PLAIN;
      case "bag": return Math.abs(v - 0.1) < 0.16 ? K.DARK : K.PLAIN;
      case "fleece": { const r = Math.hypot(u, lz / p.s[0]); return ny < 0.5 || r > 0.775 ? K.PLAIN : r < 0.775 * (1 - shut) ? K.HOLE : pleat(u, lz / p.s[0]); }
      case "pleat": return pleat(u, lz / p.s[2]);
      case "manila": return ny > 0.5 && Math.abs(u) < 0.62 && w > 0.1 && w < 0.72 ? w > 0.24 && w < 0.6 && Math.abs(u) < 0.45 && (w - 0.24) * 8 % 1 < 0.45 ? K.TEXT : K.LABEL : K.PLAIN;
      case "flap": return Math.abs(ny) > 0.5 && u * u * 7.8 + (w - 0.35) ** 2 < 0.16 ? K.DARK : K.PLAIN;
      case "shoe": { const y = (v + 1) / 2, st = soleTop(u), bt = under_(u); if (y < bt + 0.06) return K.DARK; if (y < st - 0.03) return Math.abs(y - bt - (st - bt) * (0.62 - 0.22 * u)) < 0.022 && u > -0.8 && u < 0.6 ? K.TEXT : K.WHITE; if (y < st + 0.03) return K.DARK;
        if (ny > 0.4 && u > -0.8 && u < -0.24) return K.HOLE; if (ny > 0.2 && u > -0.12 && u < 0.46 && w > -0.45 && w < 0.42) return (u + 0.12) * 6.9 % 1 < 0.42 ? K.LACE : K.WHITE;
        const e = (y - st) / 0.4, sl = (u + 0.42) / 0.8; if (nz > 0.2 && sl > 0 && sl < 1 && e > 0.12 + (1 - sl) ** 2 * 0.1 && Math.abs(e - 0.2 - sl * sl * 0.75) < 0.17 * (1 - sl) + 0.05) return K.SWOOSH; return u > 0.74 || u < -0.78 ? K.TOE : K.UPPER; }
      case "bun": return ny > 0.3 && Math.min(Math.abs(u), Math.abs(w)) < 0.13 ? K.ICING : K.PLAIN;
      case "kayak": return ny > 0.4 && (u / 0.24) ** 2 + (w / 0.6) ** 2 < 1 ? K.HOLE : K.PLAIN;
      case "yuhead": return nz > 0.4 && spot(u, v, 0.34, -0.05, 0.17, 0.3) ? K.EYE : K.PLAIN;
      case "face": return nz > 0.4 && (spot(u, v, 0.33, -0.05, 0.15, 0.17) || Math.abs(u) < 0.3 && Math.abs(v + 0.5) < 0.08) ? K.EYE : K.PLAIN;
      case "suit": return nz > 0.4 && v > -0.38 && Math.abs(u) < 0.22 + Math.max(0, v) * 0.22 ? Math.abs(u) < 0.14 ? K.TIE : K.WHITE : K.PLAIN;
      case "case": return Math.abs(nz) > 0.5 && Math.abs(u) < 0.2 && v > 0.24 && v < 0.64 ? K.CLASP : K.PLAIN;
      case "hunter": if (Math.abs(ny) < 0.5) return nx > -0.5 ? K.PAGES : K.PLAIN; if (ny < 0) return K.PLAIN; if (w > -0.92 && w < -0.8 && Math.abs(u) < 0.8 && (u * 6 + 10) % 1 < 0.7) return K.PANEL; if (CLAWS.some(([a, b, c, d]) => ((u - a) / c) ** 2 + ((w - b) / d) ** 2 < 1)) return K.WHITE; return w > -0.68 && w < -0.08 && Math.abs(u) < 0.84 ? Math.abs(w + 0.38) < 0.05 && Math.abs(u) < 0.55 || Math.abs(Math.abs(u) - 0.3 + (w + 0.38) * 1.3) < 0.07 ? K.GLYPH : K.PANEL : K.PLAIN;
      case "cup": return p.type === 2 && ny > 0.5 && u * u + (lz / p.s[0]) ** 2 < 0.55 ? K.HOLE : K.PLAIN;
      case "mug": return p.type === 2 && ny > 0.5 && u * u + (lz / p.s[0]) ** 2 < 0.7 ? K.COFFEE : K.PLAIN;
      case "sand": return ny > 0.5 && Math.hypot(u, w + 0.28) * 4.5 % 1 < 0.2 ? K.DARK : K.PLAIN;
      case "linkedin": return nz < 0.5 ? K.PLAIN : IN[Math.floor((0.66 - v) / 1.32 * 6)]?.[Math.floor((u + 0.66) / 1.32 * 6)] === "#" ? K.WHITE : K.LIBG;
      case "xbar": return Math.abs(nz) > 0.5 && Math.abs(u) < 0.42 && Math.abs(v) < 0.86 ? K.WHITE : K.PLAIN;
      case "film": { const n = Math.round(clamp(u / 0.6, -1, 1)); return nz < 0.5 ? K.PLAIN : (u - n * 0.6) ** 2 + v * v * 0.6 < 0.04 ? [K.REEL1, K.REEL2, K.REEL3][n + 1] : K.EYE; }
      case "goodreads": return nz < 0.5 || Math.max(Math.abs(u), Math.abs(v)) > 0.9 ? K.PLAIN : GR[Math.floor((0.7 - v) / 1.4 * 6)]?.[Math.floor((u + 0.58) / 1.16 * 5)] === "#" ? K.GOOD : K.GOODBG;
      case "octoface": return nz < 0.2 ? K.DARK : spot(u, v, 0.42, -0.2, 0.15, 0.24) ? K.DARK : (u / 0.8) ** 2 + ((v + 0.22) / 0.56) ** 2 < 1 ? K.FACE : K.DARK;
      case "sole": return K.DARK;
    }
    return K.PLAIN;
  }

  // ---------- one ray for each pixel. n is how many pixels share a ray while things move; only is a group to redraw on its own ----------
  function trace(n, only) {
    const {cols, rows, asp, id, far, lum, mk, who} = S, cam = view(), {fwd, right, up, pos} = cam, night = dark(); S.cam = cam; L = apply(Ry(cam.az), L0);   // the light turns with you, so the side you see is always lit
    for (const p of prims) p.off = p.hide || !S.table && p.g > 1 && hop[p.g].a < 0.02;
    const px = w => { const o = project(cam, w); return o.z < 0.05 ? null : [(o.x + 1) / 2 * cols, (1 - o.y) / 2 * rows]; }, ALL = [0, cols, 0, rows], NONE = [1, 0, 1, 0], round = ws => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9, back = 0; for (const w of ws) { const q = px(w); if (!q) { back++; continue; } a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); } return back === ws.length ? NONE : back ? ALL : [a - 1, b + 1, c - 1, d + 1]; };
    const rects = prims.map((p, q) => !q ? ALL : p.off ? NONE : round(p.corners)), floor = prims.map((p, q) => { if (!q) return null; let a = 99, b = -99, c = 99, d = -99; for (const w of p.corners) for (const t of [0, w[1] / L[1]]) { const x = w[0] - L[0] * t, z = w[2] - L[2] * t; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return [a, b, c, d]; });
    const live = prims.map((_, q) => q).filter(q => q && !prims[q].off), shaded = (x, y, z) => { for (const q of live) { const p = prims[q]; const cx = p.c[0] - x, cy = p.c[1] - y, cz = p.c[2] - z, tc = cx * L[0] + cy * L[1] + cz * L[2]; if (tc < -p.radius || cx * cx + cy * cy + cz * cz - tc * tc > p.radius * p.radius) continue; if (hitPrim(p, x, y, z, L[0], L[1], L[2]) < Infinity) return true; } return false; };
    const cover = (x, z) => { for (const q of live) { const f = floor[q]; if (x > f[0] && x < f[1] && z > f[2] && z < f[3] && hitPrim(prims[q], x, 1e-3, z, L[0], L[1], L[2]) < Infinity) return true; } return false; };
    // the part of the picture that can hold anything but bare desk
    const area = qs => { const r = [1e9, -1e9, 1e9, -1e9], put = b => { if (b === NONE) return; r[0] = Math.min(r[0], b[0]); r[1] = Math.max(r[1], b[1]); r[2] = Math.min(r[2], b[2]); r[3] = Math.max(r[3], b[3]); }; for (const q of qs) { if (prims[q].off) continue; put(rects[q]); if (!night) { const [a, b, c, d] = floor[q]; put(round([[a, 0, c], [b, 0, c], [a, 0, d], [b, 0, d]])); } } return r; };
    const qs = live, all = area(only ? qs.filter(q => prims[q].g === only) : qs), old = V.box; if (only) { V.box = [...all]; if (old) for (let q = 0; q < 4; q++) all[q] = q & 1 ? Math.max(all[q], old[q]) : Math.min(all[q], old[q]); all[0] -= 3; all[1] += 3; all[2] -= 3; all[3] += 3; } else { V.box = null; who.fill(-1); id.fill(0); far.fill(1e9); mk.fill(0); S.line.fill(0); lum.fill(1); }
    const i0 = Math.max(0, Math.floor(all[0] / n) * n), i1 = Math.min(cols, Math.ceil(all[1])), j0 = Math.max(0, Math.floor(all[2] / n) * n), j1 = Math.min(rows, Math.ceil(all[3]));
    // each block of rows only asks about what could be on it
    for (let j = j0; j < j1; j += n) { const near = qs.filter(q => j >= rects[q][2] && j <= rects[q][3]); for (let i = i0; i < i1; i += n) {
      const k = j * cols + i, sx = ((i + 0.5) / cols * 2 - 1 - cam.ox) * asp * TANH, sy = (1 - (j + 0.5) / rows * 2 - cam.oy) * TANH; let dx = fwd[0] + right[0] * sx + up[0] * sy, dy = fwd[1] + right[1] * sx + up[1] * sy, dz = fwd[2] + right[2] * sx + up[2] * sy; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      let t = dy < 0 ? -pos[1] / dy : Infinity, hit = t < Infinity ? 0 : -1, nx = 0, ny = 1, nz = 0, lx = 0, ly = 0, lz = 0;
      for (const q of near) { const r = rects[q]; if (i < r[0] || i > r[1]) continue; const h = hitPrim(prims[q], pos[0], pos[1], pos[2], dx, dy, dz); if (h < t) { t = h; hit = q; nx = TN[0]; ny = TN[1]; nz = TN[2]; lx = TP[0]; ly = TP[1]; lz = TP[2]; } }
      id[k] = Math.max(0, hit); far[k] = t; who[k] = -1; lum[k] = 1; mk[k] = 0; if (hit < 0) continue; const p = prims[hit], m = p.M, hx = pos[0] + dx * t, hy = pos[1] + dy * t, hz = pos[2] + dz * t;
      if (!hit) { if (!night && cover(hx, hz)) lum[k] = 0.5; continue; }
      let wx = m[0] * nx + m[1] * ny + m[2] * nz, wy = m[3] * nx + m[4] * ny + m[5] * nz, wz = m[6] * nx + m[7] * ny + m[8] * nz; if (wx * dx + wy * dy + wz * dz > 0) { wx = -wx; wy = -wy; wz = -wz; } let f = Math.max(0, wx * L[0] + wy * L[1] + wz * L[2]); if (f > 0 && shaded(hx + wx * 2e-3, hy + wy * 2e-3, hz + wz * 2e-3)) f *= 0.3;
      who[k] = p.g; lum[k] = Math.min(1, 0.22 + 0.95 * f); mk[k] = surface(p, lx / p.s[0], ly / p.s[1], lz / p.s[2], lz, nx, ny, nz); if (mk[k] === K.CODE) lum[k] = clamp(1 - V.k * 1.7, 0, 1);
    } }
    if (n > 1) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * cols + i, a = (j - j % n) * cols + i - i % n; if (a !== k) { id[k] = id[a]; far[k] = far[a]; lum[k] = lum[a]; mk[k] = mk[a]; who[k] = who[a]; } }
    // an outline wherever one thing ends in front of another: 1 against the desk, 2 against something else
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * cols + i; S.line[k] = 0; if (id[k] < 1) continue; const g = who[k]; for (let q = 0; q < 4; q++) { const m = q === 0 ? i ? k - 1 : k : q === 1 ? i + 1 < cols ? k + 1 : k : q === 2 ? j ? k - cols : k : j + 1 < rows ? k + cols : k; if (id[m] !== id[k] && far[m] > far[k] && (id[m] < 1 || who[m] !== g || far[m] - far[k] > 0.05)) { S.line[k] = id[m] < 1 ? 1 : Math.max(S.line[k], 2); if (id[m] < 1) break; } } }
    if (S.table || hop[G.coffee].a < 0.5) S.steam = null; else { const at = project(cam, scene.mug), up1 = project(cam, add(scene.mug, [0, 0.42, 0])), wd = project(cam, add(scene.mug, right.map(v => v * 0.13))); S.steam = at.z < 0.3 || up1.z < 0.3 ? null : {x: (at.x + 1) / 2 * cols, y: (1 - at.y) / 2 * rows, h: (up1.y - at.y) / 2 * rows, w: Math.max(2, Math.abs(wd.x - at.x) / 2 * cols)}; }
    S.trace = false; S.rough = n > 1; S.draw = true;
  }

  // ---------- drawing: paper or ink through an 8x8 grid, and in colour whatever you point at ----------
  const PAPER = u32(HEX.paper), INK = u32(HEX.ink), NIGHT = u32("#0e100e"), MOON = u32("#e9ebe2");
  function steamAt(i, j) { const s = S.steam, u = (s.y - j) / s.h; if (u <= 0.04 || u >= 1 || Math.abs(i - s.x) > 2.4 * s.w) return 0; let b = 0; for (const side of S.hot === G.coffee ? [-2.2, -0.8, 0.8, 2.2] : [-1, 1]) { const x = s.x + side * s.w * 0.38 + s.w * 0.42 * Math.sin(u * 5.5 - S.t * 2.2 + side * 1.7), q = (i - x) / (s.w * (0.14 + 0.2 * u)); b = Math.max(b, Math.exp(-q * q)); } return b * Math.sin(Math.PI * u) ** 0.7; }
  function draw() {
    const {cols, rows, buf, who, id, lum, mk, line} = S, night = dark(), light = night ? MOON : PAPER, shade = night ? NIGHT : INK, desk = night ? NIGHT : PAPER, mark = night ? MOON : INK, part_ = S.table && S.mix < 1;
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
      const b = BAYER[(j & 7) * 8 + (i & 7)], g = who[k], h = hop[g]; if (part_ && S.mix < b) { buf[k] = shade; continue; }
      if (g < 0 || h.a < 1 && h.a < b) { let v = g < 0 ? lum[k] : 1; if (S.steam && v > 0.5) { const d = steamAt(i, j); if (d > 0.05) v = Math.round((1 - 0.4 * d) * 4) / 4; } buf[k] = v >= b ? desk : mark; continue; }
      if (line[k]) { buf[k] = line[k] === 1 ? mark : shade; continue; }
      const s = LOOK[mk[k]], p = prims[id[k]], l = lum[k];
      if (h.c > b) { let t = clamp(s ? s[3] + s[4] * l : l * 2, 0, 2); const f = FAMU[s && s[2] != null ? s[2] : p.fam], lo = Math.min(1, Math.floor(t)); t = Math.round((t - lo) * 4) / 4; buf[k] = f[t >= b ? lo + 1 : lo]; }
      else buf[k] = Math.round((s ? s[0] + s[1] * l : p.alb * l) * 4) / 4 >= b ? light : shade;
    }
    const block = (x, y, r, c) => { for (let b = 0; b < r; b++) for (let a = 0; a < r; a++) { const i = Math.round(x) + a, j = Math.round(y) + b; if (i >= 0 && j >= 0 && i < cols && j < rows) buf[j * cols + i] = c; } };
    const dot_ = (p, r) => { const o = project(S.cam, p); if (o.z > 0.05) block((o.x + 1) / 2 * cols, (1 - o.y) / 2 * rows, r, mark); };
    // a puff of chalk, chalk shaken out of the bag, sparkles round the trophy, and the dotted line a paper aeroplane leaves
    if (S.hot === G.wiki && (!V.k || V.k === 1 && !V.p) && !act && !calm.matches) for (let n = 0; n < 7; n++) { const e = (S.t * 0.22 + n * 0.618) % 1, a = n * 2.4; dot_(add(scene.tree.at, [Math.cos(a) * 0.26 + 0.1 * Math.sin(e * 9 + a) + 0.12 * e, 0.46 * (1 - e), 0.16 + 0.08 * Math.sin(a)]), 2); }
    if (act?.t.id === "climbing" && !act.tied) for (let n = 0; n < 34; n++) { const z = (n * 0.7549) % 1, e = (act.at - 0.6 - 0.25 * ((n * 0.5698) % 1)) / 0.7, a = n * n * 1.7; if (e <= 0 || e >= 1) continue; const d = 1 - (1 - e) ** 2; dot_(add(scene.pouch.at, [Math.cos(a) * d * (0.08 + z * 0.24), 0.6 + d * (0.1 + 0.24 * z) - 0.16 * e * e, Math.sin(a) * d * (0.08 + z * 0.2)]), e < 0.45 ? 2 : 1); }   // the last of the chalk, puffed out as it shuts
    if (act?.t.id === "about" && act.at < 1.3) for (let n = 0; n < 12; n++) { const e = (act.at * 1.6 + n * 0.618) % 1, a = n * 2.4; if (e < 0.6) dot_([CUP[0] + Math.cos(a) * 0.3, 0.2 + ((n * 0.381) % 1) * 0.6, CUP[1] + Math.sin(a) * 0.2], e < 0.3 ? 1 : 2); }
    if (S.trail) S.trail.forEach((p, n) => { if (n % 4 === 0 && n < S.trail.length - 9) dot_(p, 1); });
    for (const [x0, y0, x1, y1] of S.leads || []) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let q = 0; q <= n; q++) block(x0 + (x1 - x0) * q / n, y0 + (y1 - y0) * q / n, 1, mark); }
    ctx.putImageData(S.img, 0, 0); S.draw = false;
  }

  // ---------- name tags: beside the thing they name, wherever the desk is clear ----------
  const layer = $("#tags"), TAGS = {}, SIDES = [[0, -1], [1, 0], [-1, 0], [0, 1], [0.8, -0.8], [-0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]];
  for (const [g, name] of [...ITEMS.map(t => [G[t.id], t.name]), [G.coffee, "I love coffee"], [G.chalk, "Clean up the chalk"], ...CV.built.map(w => [G[w.id], w.title]), ...Object.values(ROOMS).flatMap(r => Object.entries(r.of).map(([g, t]) => [+g + 1000, t.name]))]) { const el = document.createElement("span"); el.className = "tag"; el.textContent = name; layer.append(el); TAGS[g] = {el}; }
  const sizeTags = () => { for (const t of Object.values(TAGS)) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; t.at = null; } };
  function tagAll() {
    const {cols, rows, who, px} = S, few = S.phone && !act, home = !S.table && !V.id && !V.k, rm = !S.table && V.k === 1 && !V.p && here(), side = S.table || rm, tk = g => rm ? +g + 1000 : g, want = rm ? few ? Object.keys(rm.of).map(Number) : rm.of[S.hot] ? [S.hot] : [] : !S.table && !home ? [] : few ? S.table ? TOYS.filter(t => t !== V.pick).map(t => t.g) : ITEMS.map(t => G[t.id]) : S.hot > 1 && S.hot !== V.pick?.g ? [S.hot] : [], on = new Set(S.mix < 1 && S.table ? [] : S.turn > 0.05 || S.turn < -0.05 ? [] : want); S.leads = [];
    if (on.size) {
      const R = {}; for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) { const g = who[k]; if (!on.has(g)) continue; const r = R[g] ||= [i, i, j, j, 0]; if (i < r[0]) r[0] = i; if (i > r[1]) r[1] = i; if (j > r[3]) r[3] = j; r[4]++; }
      const W = stage.clientWidth, H = stage.clientHeight, taken = side ? S.phone ? [[0, H * 0.43, W, H], [W - 62, 0, W, 90], [0, 0, 190, 90]] : [[W * 0.51, 0, W, H], [0, 0, 240, 130]] : [[head.offsetLeft, head.offsetTop, head.offsetLeft + head.offsetWidth, head.offsetTop + head.offsetHeight], [0, H - foot_.offsetHeight, W, H], [W - (S.phone ? 62 : 120), 0, W, S.phone ? 90 : 170]];
      for (const g of [...on].sort((a, b) => (R[b]?.[3] || 0) - (R[a]?.[3] || 0))) {
        const r = R[g], T = TAGS[tk(g)]; if (!r || r[4] < 24) { on.delete(g); continue; } const [a, b, c, d] = [r[0] * px, (r[1] + 1) * px, r[2] * px, (r[3] + 1) * px], mx = (a + b) / 2, my = (c + d) / 2; let best = null, cost = Infinity;
        for (let n = 0; n < 8; n++) for (const gap of [7, 16, 28, 44, 64, 90]) {
          const [sx, sy] = SIDES[n], x = Math.round(clamp(sx > 0.9 ? b + gap : sx < -0.9 ? a - gap - T.w : sx > 0 ? b - T.w * 0.3 + gap * 0.5 : sx < 0 ? a - T.w * 0.7 - gap * 0.5 : mx - T.w / 2, 6, W - T.w - 6)), y = Math.round(sy > 0 ? d + gap : sy < 0 ? c - gap - T.h : my - T.h / 2);
          if (y < 4 || y + T.h > H - 4 || taken.some(q => x < q[2] + 3 && x + T.w > q[0] - 3 && y < q[3] + 3 && y + T.h > q[1] - 3)) continue; let over = 0, own = false;
          for (let j = Math.max(0, Math.floor(y / px) - 1); j <= Math.min(rows - 1, Math.ceil((y + T.h) / px)) && !own; j++) for (let i = Math.max(0, Math.floor(x / px) - 1); i <= Math.min(cols - 1, Math.ceil((x + T.w) / px)); i++) { const q = who[j * cols + i]; if (q === g) { own = true; break; } if (q > 0) over++; }
          if (own) continue; if (gap > 7) { const cx = (x + T.w / 2) / px, cy = (y + T.h / 2) / px, ex = clamp(cx, r[0], r[1]), ey = clamp(cy, r[2], r[3]), L_ = Math.ceil(Math.hypot(ex - cx, ey - cy)); for (let q = 0; q <= L_; q++) { const o = who[Math.round(cy + (ey - cy) * q / (L_ || 1)) * cols + Math.round(cx + (ex - cx) * q / (L_ || 1))]; if (o > 0 && o !== g) over += 24; } } const m = over * px * px * (few ? 0.35 : 0.02) + gap * 0.9 + n * 2 - (T.at === n * 100 + gap ? 26 : 0); if (m < cost) { cost = m; best = {x, y, gap, key: n * 100 + gap}; }
        }
        if (!best) { on.delete(g); continue; } T.at = best.key; T.el.style.transform = `translate(${best.x}px,${best.y}px)`; taken.push([best.x, best.y, best.x + T.w, best.y + T.h]);
        // a thin line back to it once the tag has had to move away
        if (best.gap > 7) { const cx = best.x + T.w / 2, cy = best.y + T.h / 2; let q = null, dd = Infinity; for (let j = r[2]; j <= r[3]; j++) for (let i = r[0]; i <= r[1]; i++) if (who[j * cols + i] === g) { const e = (i * px - cx) ** 2 + (j * px - cy) ** 2; if (e < dd) { dd = e; q = [i, j]; } } S.leads.push([clamp(q[0] * px, best.x + 4, best.x + T.w - 4) / px, clamp(q[1] * px, best.y, best.y + T.h) / px, ...q]); }
      }
    }
    for (const [g, T] of Object.entries(TAGS)) { const v = on.has(rm ? +g - 1000 : +g); if (!v) T.at = null; T.el.classList.toggle("on", v); } S.draw = true;
  }

  // ---------- pointing, turning, opening ----------
  const say = $("#say"), links = [...document.querySelectorAll("[data-id]")];
  // everything but the laptop does something of its own first: [when it opens, when it is back at rest]
  let act = null, noteTill = 0;
  const TIMES = {mail: [2.15, 3.05], resume: [1.7, 3.7], writing: [0.55, 1.5], wiki: [0.95, 2.1], about: [0.8, 1.5], running: [1.2, 2], climbing: [1.3, 2.35]};
  const go = t => { if (t.id === "work" || t.id === "wiki") location.hash = t.href; else play(t); };
  const tell = html => { point(-1); say.innerHTML = html; clearTimeout(noteTill); noteTill = setTimeout(() => { say.innerHTML = ""; }, 9000); };
  function leave(t) { if (t.id === "climbing" && !sealed) { sealed = true; try { sessionStorage.setItem(SEALED, 1); } catch { /* private mode */ } if (!act) { cinch(1); S.trace = true; wake(); } } if (t.href[0] === "#") return void (location.hash = t.href); const url = t.id === "mail" && !matchMedia("(pointer: coarse)").matches ? t.compose : t.href; if (url.startsWith("mailto:")) { location.href = url; return point(-1); } const w = window.open(url, "_blank"); if (w) w.opener = null; if (w && t.id !== "mail") return point(-1); tell(!w ? `Your browser blocked the new tab. <a href="${url}" target="_blank" rel="noopener" data-now>Open it here</a>.` : `<a href="${t.href}" data-now>Use another mail app</a>`); }
  const settle = () => { for (const p of HOME) if (p.rest) { p.c = [...p.rest.c]; p.M = p.rest.M; p.s = p.rest.s; p.hide = p.rest.hide; p.open = false; measure(p); } S.trail = null; act = null; document.body.classList.remove("peek"); poseBook(); };
  function play(t) { if (act && !act.left) return; if (act) settle(); if (calm.matches) return leave(t); point(G[t.id]); hop[G[t.id]].y = hop[G[t.id]].v = 0; act = {t, at: 0, yaw: S.az - 0.28, tied: sealed, said: 0}; S.vel = 0; wake(); }
  // opening something takes its book down, or turns to its page in the open notebook; from one page straight to another, the first closes again
  function turn(id, into, it) { if (!ROOMS[id]) return; if (act) settle(); S.vel = S.roll = 0; if (!into) { V.shut = V.read || V.shut; V.next = null; V.leave = true; return wake(); } V.leave = false; if (V.read?.slug === it.slug) return; const b = find_(id, it); b.cam = pageCam(b); if (V.read && V.o > 0) V.next = b; else { V.read = b; b.print(); } V.shut = null; point(-1); S.trace = true; wake(); }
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
    // the trophy jumps and spins twice
    about(at) { const e = clamp(at / 1.4, 0, 1); group("about", [CUP[0], 0, CUP[1]], [0, 0.3 * Math.sin(Math.PI * e), 0], Ry(4 * Math.PI * ease(e))); },
    // the shoe backs up, then runs off to the right in long strides
    running(at) { const at0 = scene.run, yaw = (S.az - 0.28) * ease(at / 0.3), e = clamp((at - 0.32) / 0.95, 0, 1), x = -0.16 * ease(at / 0.34) * (1 - ease(e * 4)) + 2.6 * e ** 1.7, st = Math.abs(Math.sin(e * Math.PI * 4)), R = mul(Ry(yaw), Rz(e ? 0.32 * Math.cos(e * Math.PI * 4) * Math.min(1, e * 6) : -0.12 * ease(at / 0.34))), lift = apply(Ry(yaw), [x, 0.05 * Math.min(1, e * 8) + 0.2 * st * Math.min(1, e * 5), 0]); group("running", at0, lift, R); },
  };
  // the bag stands up and rises, the cord is tugged until it is shut, and it comes back down sealed for good
  POSE.climbing = at => { const {at: c, F} = scene.pouch, fall = clamp((at - 1.75) / 0.16, 0, 1) ** 2, e = ease(at / 0.36) * (1 - fall), q = act.tied ? 1 : 0.55 * ease((at - 0.42) / 0.2) + 0.45 * ease((at - 0.72) / 0.2), pull = t => Math.max(0, Math.sin(clamp((at - t) / 0.28, 0, 1) * Math.PI)), tug = pull(0.42) + pull(0.72), b = at > 1.91 ? 0.04 * Math.abs(Math.sin((at - 1.91) * 13)) * Math.exp(-(at - 1.91) * 7) : 0, Ft = [F[0], F[3], F[6], F[1], F[4], F[7], F[2], F[5], F[8]], R = mul(F, mul(Rz(Math.PI / 2 * e), Ft)), at0 = add(c, [0, 0.145, 0]); cinch(q, 0.05 * tug);
    for (const p of prims) if (p.g === G.climbing) place(p, add(add(at0, [0, 0.24 * e - 0.03 * tug + b, 0]), apply(R, add(p.rest.c, at0.map(v => -v)))), mul(R, p.rest.M)); };
  // a word where something lands, like the ones your clicks leave
  function word(text, p) { const o = project(S.cam, p), r = cv.getBoundingClientRect(), el = document.createElement("span"); el.className = "click-animation"; el.textContent = text; el.style.left = clamp(r.left + (o.x + 1) / 2 * r.width, 24, innerWidth - 28) + "px"; el.style.top = r.top + (1 - o.y) / 2 * r.height + 8 + "px"; el.style.setProperty("--click-tilt", (Math.random() * 10 - 5).toFixed(1) + "deg"); $("#click-container").append(el); setTimeout(() => el.remove(), 1000); }
  const STEPS = [[0.3, "tap"], [0.5, "tap"], [0.68, "tap"], [0.88, "tap"]], runner = prims.find(p => p.g === G.running);
  function step(now) { act.at = (now - (act.from ??= now)) / 1000 + (act.skip || 0); const {t} = act, [open, end] = TIMES[t.id], at = act.back ? Math.max(0, end - act.at) : act.at;   // real time, so the new tab always opens while the browser still allows it
    document.body.classList.toggle("peek", t.id === "resume" && at > 0.6 && at < 2.9); const gone = t.id === "mail" || t.id === "running"; if (!gone || at < open) POSE[t.id](at); else for (const p of prims) if (p.g === G[t.id]) p.hide = true;
    if (t.id === "running") while (STEPS[act.said] && at >= STEPS[act.said][0]) word(STEPS[act.said++][1], [runner.c[0], 0, runner.c[2]]);
    if (at >= open && !act.left) { act.left = true; leave(t); } if (act.at >= end) { settle(); if (gone && !V.id) { hop[G[t.id]].y = 1.1; hop[G[t.id]].v = 0; hop[G[t.id]].thud = t.id === "running"; } } }
  document.addEventListener("click", e => { const a = e.target.closest?.("a"); if (!a || a.dataset.now !== undefined || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; const t = ITEMS.find(t => t.id !== "work" && t.id !== "wiki" && t.href === a.getAttribute("href")); if (t && !V.id) { e.preventDefault(); play(t); } });
  const toyOf = g => TOYS.find(t => t.g === g);
  function point(g) { if (act && !act.left || g === S.hot || g > 0 && V.id && !S.table && !(V.k === 1 && !V.read && here()?.of[g])) return; S.hot = g; const t = toyOf(g); if (g === G.climbing && calm.matches && !sealed) { spill(Math.min(heap.length, spilt + 2)); S.trace = true; } if (g === G.coffee && !calm.matches) S.pour ||= 0.001; else if (g > 1 && !calm.matches && t !== (V.pick || 0)) { hop[g].v = 1.5; if (t) t.nod = 1; } stage.classList.toggle("over", g > 1 && g !== G.coffee && t !== (V.pick || 0)); tagAll(); wake(); }
  function under(e) { if (e.pointerType === "touch") for (const [g, {el}] of Object.entries(TAGS)) { if (!el.classList.contains("on")) continue; const b = el.getBoundingClientRect(); if (e.clientX > b.left - 4 && e.clientX < b.right + 4 && e.clientY > b.top - 6 && e.clientY < b.bottom + 6) return g % 1000; }   // a finger goes for the name as readily as the thing
    const r = cv.getBoundingClientRect(), i = Math.floor((e.clientX - r.left) / S.px), j = Math.floor((e.clientY - r.top) / S.px); for (let d = 0; d < (e.pointerType === "touch" ? 9 : 4); d++) for (const [a, b] of d ? [[d, 0], [-d, 0], [0, d], [0, -d]] : [[0, 0]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < S.cols && y < S.rows && S.who[y * S.cols + x] > 1) return S.who[y * S.cols + x]; } return -1; }
  const choose = id => dispatchEvent(new CustomEvent("deskpick", {detail: id}));
  let down = null; stage.addEventListener("pointerdown", e => { if (e.button) return; down = {x: e.clientX, az: held().az, id: e.pointerId, far: 0, lx: e.clientX, lt: e.timeStamp}; S.vel = 0; });
  stage.addEventListener("pointermove", e => { if (down?.id === e.pointerId) { const dx = e.clientX - down.x; down.far = Math.max(down.far, Math.abs(dx)); if (down.far > 6) { if (!stage.hasPointerCapture(e.pointerId)) stage.setPointerCapture(e.pointerId); stage.classList.add("drag"); if (V.id && !S.table && !(here() && V.k === 1 && !V.read)) return; held().az = down.az - dx * Math.PI / Math.max(360, S.W); const dt = e.timeStamp - down.lt; if (dt > 0) S.vel = -(e.clientX - down.lx) * Math.PI / Math.max(360, S.W) / dt; down.lx = e.clientX; down.lt = e.timeStamp; S.trace = true; wake(); } } else if (e.pointerType === "mouse") point(under(e)); });
  const up = e => { if (down?.id !== e.pointerId) return; const d = down; down = null; stage.classList.remove("drag"); if (d.far > 6) { if (calm.matches || e.timeStamp - d.lt > 90) S.vel = 0; return wake(); } if (e.type !== "pointerup") return; const g = under(e), t = toyOf(g); if (S.table) { if (t) choose(t.id); return; } if (V.id) { const it = V.k === 1 && !V.read && here()?.of[g]; if (it) { if (e.pointerType !== "mouse") point(g); if (it.part.startsWith("http")) { const w = window.open(it.part, "_blank"); if (w) w.opener = null; } else dispatchEvent(new CustomEvent("deskpart", {detail: it.part})); } return; } if (g === G.chalk) { S.wipe = true; wake(); } else if (g > 1 && g !== G.coffee) go(ITEMS[g - 2]); else point(g); }; stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up); stage.addEventListener("pointerleave", e => { if (!down && e.pointerType === "mouse") point(-1); });
  // scrolling up turns the desk clockwise, scrolling down turns it back
  addEventListener("wheel", e => { if (V.id && !S.table && (V.k < 1 || V.read) || e.target.closest?.("#panel") || e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; e.preventDefault(); S.vel = 0; S.roll -= e.deltaY * (e.deltaMode ? 16 : 1) * 0.0022; wake(); }, {passive: false});
  stage.addEventListener("keydown", e => { const k = {ArrowLeft: 1, ArrowRight: -1}[e.key]; if (!k) return; e.preventDefault(); if (V.id && !S.table && (V.k < 1 || V.read)) return; held().az += k * 0.2; S.trace = true; wake(); });
  links.forEach(a => { const g = G[a.dataset.id]; a.addEventListener("focus", () => { if (a.matches(":focus-visible")) point(g); }); a.addEventListener("blur", () => point(-1)); });

  // ---------- the edge of an open page: drag it left for more room to read ----------
  const grip = document.createElement("div"), hint = document.createElement("span"), panel_ = $("#panel"); grip.id = "grip"; grip.tabIndex = 0; for (const [k, v] of Object.entries({role: "separator", "aria-orientation": "vertical", "aria-label": "Page width", "aria-valuemin": CUT * 100, "aria-valuemax": 100})) grip.setAttribute(k, v); hint.className = "sign"; hint.id = "griphint"; hint.textContent = "Drag to resize"; panel_.after(grip, hint);
  let pull = null; const edge = () => {
    const c = V.read?.cam, on = !!c && !S.phone && V.p === 1 && V.o === 1 && !V.leave && !V.next, css = document.documentElement.style; grip.hidden = hint.hidden = !on; if (!c) return; css.setProperty("--shift", (S.phone ? 0 : c.wide * (1 - cut)).toFixed(1) + "px"); css.setProperty("--more", ((1 - cut) / (1 - CUT)).toFixed(3)); if (!on) return;
    const [[x0, y0], [x1, y1]] = c.side, w = 16, out = Math.min(32, S.W * 0.025), l = Math.min(x0, x1) - w; grip.style.cssText = `left:${l}px;top:${y0}px;width:${Math.abs(x1 - x0) + w + out}px;height:${y1 - y0}px;clip-path:polygon(${x0 - w - l}px 0,${x0 + out - l}px 0,${x1 + out - l}px 100%,${x1 - w - l}px 100%)`; hint.style.cssText = `left:auto;right:${stage.clientWidth - (x0 + x1) / 2 + w + 8}px;top:${(y0 + y1) / 2 - 16}px`; grip.setAttribute("aria-valuenow", Math.round(cut * 100));
  };
  // the line you were reading stays where it was while the words reflow
  const resize = v => { v = clamp(v, CUT, 1); if (v === cut || !V.read) return; const kept = panel_.scrollTop > 0 && [...panel_.querySelectorAll(".prose>*")].find(e => e.getBoundingClientRect().bottom > panel_.getBoundingClientRect().top + 20), y = kept && kept.getBoundingClientRect().top; cut = v; V.read.cam = pageCam(V.read); edge(); if (kept) panel_.scrollTop += kept.getBoundingClientRect().top - y; S.trace = true; wake(); };
  grip.addEventListener("pointerdown", e => { if (e.button || !V.read) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); pull = {x: e.clientX, cut}; document.body.classList.add("gripping"); wake(); });
  grip.addEventListener("pointermove", e => { if (pull && V.read) resize(pull.cut + (e.clientX - pull.x) / V.read.cam.wide); });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) grip.addEventListener(t, () => { pull = null; document.body.classList.remove("gripping"); wake(); });
  grip.addEventListener("dblclick", () => resize(1)); grip.addEventListener("keydown", e => { const d = {ArrowLeft: -0.1, ArrowRight: 0.1}[e.key]; if (d) { e.preventDefault(); resize(cut + d); } });

  // ---------- time ----------
  let raf = 0, last = 0, tock = 0, nap = 0; const wake = () => { clearTimeout(nap); nap = 0; raf ||= requestAnimationFrame(frame); };
  const near = (o, k, want, by) => { const d = want - o[k]; if (!d) return false; o[k] = calm.matches || Math.abs(d) <= by ? want : o[k] + Math.sign(d) * by; return true; };
  function frame(now) { raf = 0; const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; let busy = !!pull, only = 0; if (act) { step(now); S.trace = busy = true; }
    if (S.turn) { S.turn *= Math.exp(-dt * 2.6); if (Math.abs(S.turn) < 0.002) S.turn = 0; S.trace = busy = true; }
    // into the laptop: once its dark screen fills the view, the table comes up through it. out again the same way
    if (S.table && V.id !== "work") { busy = S.draw = true; near(S, "mix", 0, dt / 0.4); if (!S.mix) { swap(false); S.trace = true; } }
    else if (V.id ? V.k < 1 : V.k > 0) { V.k = calm.matches ? +!!V.id : clamp(V.k + (V.id ? dt : -dt) / 1.25, 0, 1); S.trace = busy = true; if (V.id && V.k === 1) { if (V.id === "work") swap(true); dispatchEvent(new CustomEvent("deskin", {detail: V.id})); } }
    else if (S.table && S.mix < 1) { near(S, "mix", 1, dt / 0.6); S.draw = busy = true; if (S.mix === 1) S.trace = true; }
    if (!S.table && past()) { const on = !!V.id && !!V.read && !V.leave; if (near(V, "p", +on, dt / 1.05)) S.trace = busy = true; if (near(V, "o", +(on && !V.next), dt / (V.next ? 0.45 : 1.15))) S.trace = busy = true; poseBook(); if (!V.o && V.next) { poseBook(); V.read = V.next; V.next = null; V.read.print(); S.trace = busy = true; } if (!on && !V.p && !V.o) { V.read = V.shut = null; V.leave = false; } }
    if (V.read && V.o > 0.9 && !V.leave) document.body.classList.add("paged");   // on a phone the page covers the book, once it has opened
    edge(); if (!V.id && !V.k && !V.p && !V.o) V.was = null;   // a room is only left once its book has shut
    if (S.wipe) { spill(calm.matches ? 0 : Math.max(0, spilt - dt * 30)); if (!spilt) { S.wipe = false; point(-1); } S.trace = busy = true; }
    else if (S.hot === G.climbing && !sealed && !V.k && !act && !calm.matches ? spilt < heap.length : spilt % 1) { spill(Math.min(spilt + dt * 2.2, S.hot === G.climbing && !sealed && !act ? heap.length : Math.ceil(spilt))); S.trace = busy = true; }
    if (S.pour) { S.pour += dt; if (S.pour >= POUR || V.k || calm.matches) S.pour = 0; pour(); S.trace = busy = true; }
    if (S.roll) { const d = calm.matches || Math.abs(S.roll) < 0.002 ? S.roll : S.roll * (1 - Math.exp(-dt * 11)); S.roll -= d; held().az += d; S.trace = busy = true; }
    if (S.vel && !down) { held().az += S.vel * dt * 1000; S.vel *= Math.exp(-dt * 2.8); if (Math.abs(S.vel) < 2e-5) S.vel = 0; S.trace = busy = true; }
    hop.forEach((h, g) => { if (g < 2) return; const lead = V.pick?.g === g; const away = V.p > 0.12 && V.read && !V.leave, mine = past()?.of[g] || g === G[(V.id || V.was) + "-decor"], show = g === G.reader ? V.o > 0 : g >= G["writing-decor"] ? !!mine && V.k > 0.35 && !away : g === G[V.id || V.was] ? !(away && V.read.slot) : S.table || V.id === "work" || (V.id ? V.k < 0.1 : !past() || V.k < 0.7); if (g === G.reader && show) h.a = 1; if (near(h, "a", +show, dt * 3)) S.draw = S.trace = busy = true; if (near(h, "c", +(S.hot === g || g === G.chalk && S.hot === G.climbing || lead || g === G.reader && V.o > 0 || !!here() && g === G[V.id] && (V.k < 0.6 || !!V.read && !V.read.slot)), dt * 6)) S.draw = busy = true;
      if (h.v || h.y) { h.v -= 9 * dt; h.y += h.v * dt; if (h.y <= 0 && h.v <= 0) { if (h.thud) { h.thud = false; word("thud", [runner.c[0], 0, runner.c[2]]); } h.y = 0; h.v = h.v < -0.5 ? -h.v * 0.38 : 0; } if (!S.table) for (const p of HOME) if (p.g === g && p.mat !== "chalk" && !act && !jug.includes(p) && p !== stream) { p.c[1] = p.y0 + h.y; measure(p); } S.trace = busy = true; } });
    if (S.table) for (const t of TOYS) { let moved = hop[t.g].y > 0 || hop[t.g].v; if (near(t, "m", 1, dt / 0.8)) { const e = ease(t.m); t.ang = t.from[0] + (t.to[0] - t.from[0]) * e; t.head = t.from[1] + (t.to[1] - t.from[1]) * e; moved = S.trace = busy = true; } if (near(t, "k", +(t === V.pick), dt / 0.7)) moved = S.trace = busy = true; if (t.nod > 0 && !calm.matches) { t.nod = Math.max(0, t.nod - dt / 1.4); moved = true; if (t.bob) S.trace = busy = true; } if (t === V.pick && t.k === 1 && !calm.matches) { t.spin += dt * 0.5; moved = true; only = t.g; } if (moved || t.k > 0) poseToy(t); }
    if (now - tock > 110 && !calm.matches) { tock = now; S.t += 0.11; if (S.steam || S.hot === G.wiki) S.draw = true; }
    // a computer that falls behind gets a coarser picture while things move, and a sharp one once they stop
    if (S.trace || S.rough && !busy && !down) { const a = performance.now(), n = busy || down ? S.step : 1; trace(n); S.cost = performance.now() - a; S.est += (S.cost * n * n - S.est) * 0.3; S.step = S.est < (S.step === 1 ? 13 : 9) ? 1 : S.est < (S.step === 2 ? 60 : 44) ? 2 : 3; tagAll(); } else if (only) { const a = performance.now(); trace(1, only); S.part = performance.now() - a; if (S.hot > 1 || S.phone) tagAll(); }
    if (S.draw) { const a = performance.now(); draw(); S.paint = performance.now() - a; } if (document.hidden) { last = 0; return; } if (busy || down || only) wake(); else if (!calm.matches) { last = 0; nap = setTimeout(wake, 100); } }
  // the address says what is open, so back, forward and shared links all work
  const VIEWS = ITEMS.filter(t => t.href[0] === "#").map(t => t.id);
  function sync(first) { const part = location.hash.slice(1).split("/")[0], id = VIEWS.includes(part) ? part : null; if (id === V.id) return; dispatchEvent(new CustomEvent("deskgo", {detail: id})); point(-1); if (id && V.k && V.was !== id) { V.leave = true; V.p = V.o = V.k = 0; poseBook(); V.read = V.shut = V.next = null; V.leave = false; swap(false); } S.vel = S.roll = 0; if (ROOMS[id]) V.az = close(V.k ? V.az : ROOMS[id].az, S.az); else if (past()) { V.az = close(V.az, S.az); if (V.read) turn(V.was, false); } if (id) { V.was = id; if (first) V.k = 0.999; } V.id = id; if (id === "work" && S.table) dispatchEvent(new CustomEvent("deskin", {detail: id})); S.trace = true; wake(); }
  addEventListener("hashchange", () => sync()); addEventListener("popstate", () => sync());
  window.Desk = {pick, turn, part: key => { const e = key && Object.entries(here()?.of || {}).find(([, t]) => t.part === key); point(e ? +e[0] : -1); }, point: id => point(id ? G[id] : -1), state: S, view: V, close() { history.pushState(null, "", location.pathname + location.search); sync(); }};
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); }); new MutationObserver(() => { S.trace = true; wake(); }).observe(root, {attributeFilter: ["data-palette"]});
  const lay = () => { layout(); sizeTags(); S.trace = true; wake(); }; new ResizeObserver(lay).observe(stage); document.fonts.ready.then(lay); layout(); sizeTags(); trace(1); draw(); wake(); setTimeout(() => sync(true));
})();
