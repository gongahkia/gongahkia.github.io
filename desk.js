"use strict";
// Shared by every page of the site: the desk scenes, the pull cord, the pixel headings and the list filter.
(() => {
  // the lights stay as they were left for as long as the tab is open: on every page, going back and forward, and on
  // reload; a new visit (a new tab) starts with them off (dither). ?mode=ansi still links straight to colour
  const MODES = ["ansi", "dither"], root = document.documentElement, KEY = "desk-lights";
  const stored = () => { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } };
  try { sessionStorage.removeItem("desk-carry"); localStorage.removeItem("desk-style"); } catch (e) {}
  const askedMode = new URLSearchParams(location.search).get("mode");
  let lights = MODES.includes(askedMode) ? askedMode : MODES.includes(stored()) ? stored() : "dither";
  const setLights = m => { lights = m; root.dataset.lights = m === "ansi" ? "on" : "off"; try { sessionStorage.setItem(KEY, m); } catch (e) {} };
  setLights(lights);
  // a page brought back from the browser's memory (back, forward) shows the lights as they were when it was left:
  // match it to how they are now (the desk, once set up, redraws itself in the new style)
  let restyle = setLights;
  addEventListener("pageshow", e => { const m = stored(); if (e.persisted && MODES.includes(m) && m !== lights) restyle(m); });
  // one pixel of the pixel font, as a whole number of device pixels
  const dpr0 = window.devicePixelRatio || 1;
  root.style.setProperty("--px", (Math.max(2, Math.round(1.4 * dpr0)) / dpr0).toFixed(3) + "px");

  // long lists can be narrowed by typing
  for (const input of document.querySelectorAll("[data-filter]")) {
    const scope = document.querySelector(input.dataset.filter), empty = scope.querySelector(".list-empty");
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      for (const group of scope.querySelectorAll(".list-group")) {
        let n = 0;
        for (const li of group.querySelectorAll("li")) {
          const hit = !q || li.textContent.toLowerCase().includes(q);
          li.hidden = !hit; if (hit) n++;
        }
        group.hidden = n === 0; shown += n;
        const count = group.querySelector(".list-count");
        if (count) count.textContent = n;
      }
      if (empty) empty.hidden = shown > 0;
    });
  }

  const stage = document.querySelector(".desk-stage");
  if (!stage) return;
  const frameEl = stage.querySelector(".desk-frame"), cv = stage.querySelector("canvas"), tagLayer = stage.querySelector(".desk-tags");
  const ctx = cv.getContext("2d", {alpha: false});
  if (!ctx) { document.documentElement.classList.replace("js", "no-js"); return; }

  // ---------- small linear algebra (row-major 3x3) ----------
  const Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1,0,0, 0,c,-s, 0,s,c]; };
  const Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c,0,s, 0,1,0, -s,0,c]; };
  const Rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c,-s,0, s,c,0, 0,0,1]; };
  const mul = (A, B) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(A[i*3]*B[j] + A[i*3+1]*B[3+j] + A[i*3+2]*B[6+j]); return r; };
  const apply = (M, v) => [M[0]*v[0]+M[1]*v[1]+M[2]*v[2], M[3]*v[0]+M[4]*v[1]+M[5]*v[2], M[6]*v[0]+M[7]*v[1]+M[8]*v[2]];
  const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0]/l, v[1]/l, v[2]/l]; };
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const I = [1,0,0, 0,1,0, 0,0,1];

  // ---------- colours ----------
  const HEX = {paper: "#faf9f6", ink: "#242a24", grey: "#a9ada3", accent: "#506447"};
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return "#" + p.map((v, i) => Math.round(v + (q[i]-v)*t).toString(16).padStart(2, "0")).join(""); };
  const u32 = h => { const [r, g, b] = rgb(h); return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; };
  // ANSI families: dark, normal, light
  const tone = h => [mix(h, HEX.ink, 0.55), h, mix(h, HEX.paper, 0.5)];
  const FAMS = {
    desk: ["#a9ada3", "#e4e3dc", HEX.paper], ink: ["#121512", "#242a24", "#4b5249"], laptop: tone("#7d8479"),
    red: tone("#a33b2b"), blue: tone("#315d78"), ochre: tone("#9a7419"), magenta: tone("#7a3b69"), cyan: tone("#2f6f73"),
    green: tone("#5d7a4f"), paper: ["#bdb9ab", "#e2ddcf", "#f6f2e6"], screen: ["#3d4a3b", "#7f9e72", "#b9d8a8"], accent: tone(HEX.accent),
    bun: tone("#b0702c"), lilac: tone("#b77ad0"), brown: tone("#6e431c"), maroon: tone("#7a2733"), olive: tone("#a7a23a"),
    skin: tone("#d9a77c"), suit: tone("#6f7590"), stone: tone("#6c6f68"),
  };
  const F = Object.fromEntries(Object.keys(FAMS).map((k, i) => [k, i]));
  const FAMU = Object.values(FAMS).map(t => t.map(u32));

  // ---------- scene ----------
  // each page names its scene; its links (kept in a list for screen readers) say which objects lead where
  const links = [...document.querySelectorAll(".desk-links a[data-group]")];
  const GROUPS = ["desk", "decor", ...links.map(a => a.dataset.group)];
  const G = Object.fromEntries(GROUPS.map((k, i) => [k, i]));
  const HREFS = Object.fromEntries(links.map(a => [a.dataset.group, a.href]));
  const LABELS = Object.fromEntries(links.map(a => [a.dataset.group, a.dataset.label || a.textContent.trim()]));
  // groups 0 and 1 are scenery; the rest are links
  const pickable = g => g >= 2;
  const prims = [];
  // alb is how light the surface is in the dithered drawing; fam is its ANSI colour
  const part = type => (g, mat, fam, alb, c, s, M = I, extra = null) => {
    const p = Object.assign({type, g: g ?? G.decor, mat, fam: F[fam], alb, c, s, M}, extra);
    prims.push(p);
    return p;
  };
  const box = part(0), ell = part(1), cyl = part(2);

  // a rotation whose local y axis points along v
  const alongY = v => {
    const y = norm(v), x = norm(cross(y, Math.abs(y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), z = cross(x, y);
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  };
  // a book standing up: its spine (local -x) faces the front, its covers face the sides
  const STAND = [0, -1, 0, 0, 0, 1, -1, 0, 0];
  const ALB = {red: 0.5, ochre: 0.74, green: 0.6, magenta: 0.55, paper: 0.95, blue: 0.62, cyan: 0.7, ink: 0.2, laptop: 0.8};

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
    cyl(G.decor, "mug", "green", 0.85, [x, 0.15, z], [0.13, 0.15]);
    ell(G.decor, "mug", "green", 0.85, [x-0.14, 0.16, z], [0.035, 0.08, 0.04]);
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

  // the record of education, work and awards: a trophy, a graduation cap and a briefcase, modelled at desk size and
  // grown by k; each returns the point its tag hangs from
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
    },
    cap(g, x, z, r, k = 1) {
      const R = Ry(r), at = v => add([x, 0, z], apply(R, v.map(t => t * k))), sz = v => v.map(t => t * k);
      cyl(g, "capbody", "ink", 0.2, at([0, 0.065, 0]), sz([0.095, 0.065]), R);
      box(g, "board", "ink", 0.22, at([0, 0.138, 0]), sz([0.17, 0.008, 0.17]), mul(R, Ry(0.785)));
      cyl(g, "tassel", "ochre", 0.74, at([0, 0.15, 0]), sz([0.018, 0.006]), R);
      // the tassel's cord runs to one corner of the board and hangs over the edge
      cyl(g, "tassel", "ochre", 0.74, at([0.12, 0.15, 0]), sz([0.006, 0.12]), mul(R, Rz(Math.PI / 2)));
      cyl(g, "tassel", "ochre", 0.74, at([0.235, 0.1, 0]), sz([0.008, 0.045]), R);
      ell(g, "tassel", "ochre", 0.74, at([0.235, 0.045, 0]), sz([0.018, 0.022, 0.018]), R);
      return at([0, 0.24, 0]);
    },
    briefcase(g, x, z, r, k = 1) {
      const R = Ry(r), at = v => add([x, 0, z], apply(R, v.map(t => t * k))), sz = v => v.map(t => t * k);
      box(g, "case", "brown", 0.3, at([0, 0.13, 0]), sz([0.2, 0.13, 0.055]), R);
      box(g, "sole", "ink", 0.2, at([0, 0.275, 0]), sz([0.055, 0.008, 0.012]), R);
      for (const sd of [-1, 1]) box(g, "sole", "ink", 0.2, at([sd * 0.05, 0.268, 0]), sz([0.008, 0.012, 0.012]), R);
      return at([0, 0.36, 0]);
    },
  };

  const SCENES = {
    // the homepage: the whole desk, every object a way into the site
    home() {
      const {hinge, top} = laptop(G.work, [-0.2, 0.025, -0.32], 0.12);
      // three books, stacked a little crooked
      const [bx, bz] = [1.0, -0.52];
      box(G.wiki, "book", "red", 0.5, [bx, 0.06, bz], [0.34, 0.06, 0.25], Ry(0.1));
      box(G.wiki, "book", "blue", 0.62, [bx-0.02, 0.17, bz+0.02], [0.31, 0.05, 0.23], Ry(-0.16));
      box(G.wiki, "book", "ochre", 0.74, [bx+0.02, 0.275, bz], [0.32, 0.055, 0.24], Ry(0.24));
      // a small boulder: two lumps of stone, with a few bright climbing holds stuck on its faces
      const [cx, cz] = [-1.08, -0.5], cRot = Ry(0.85), on = v => add([cx, 0, cz], apply(cRot, v));
      ell(G.climbing, "stone", "stone", 0.5, on([0, 0.11, 0]), [0.27, 0.19, 0.21], mul(cRot, Rz(0.12)));
      ell(G.climbing, "stone", "stone", 0.5, on([0.17, 0.06, 0.06]), [0.14, 0.1, 0.13], mul(cRot, Ry(0.6)));
      ell(G.climbing, "hold", "magenta", 0.4, on([-0.06, 0.2, 0.15]), [0.04, 0.03, 0.03], cRot);
      ell(G.climbing, "hold", "ochre", 0.75, on([0.08, 0.13, 0.17]), [0.035, 0.025, 0.03], cRot);
      ell(G.climbing, "hold", "cyan", 0.6, on([-0.17, 0.12, 0.08]), [0.03, 0.03, 0.03], cRot);
      const mugTop = mug(-1.12, 0.12);
      // an open notebook with a pen lying on it
      const [nx, nz, ny] = [0.25, 0.52, -0.18];
      box(G.writing, "notebook", "paper", 0.97, [nx, 0.012, nz], [0.36, 0.012, 0.25], Ry(ny));
      penAt(G.writing, "ink", 0.2, [nx+0.08, 0.05, nz-0.02], ny + 0.58);
      // an envelope
      const [ex, ez, ey] = [-0.82, 0.68, 0.22];
      box(G.mail, "envelope", "paper", 0.95, [ex, 0.012, ez], [0.3, 0.012, 0.19], Ry(ey));
      // running shoe: a thick sole and a taller upper with laces
      const [rx, rz] = [1.08, 0.32], rRot = Ry(-0.6);
      box(G.running, "sole", "ink", 0.2, [rx, 0.035, rz], [0.29, 0.035, 0.11], rRot);
      ell(G.running, "runner", "cyan", 0.88, add([rx, 0.135, rz], apply(rRot, [-0.03, 0, 0])), [0.26, 0.115, 0.1], rRot);
      // a resume, lying face up near the front
      const [qx, qz] = [-0.22, 1.02];
      box(G.resume, "resume", "paper", 0.97, [qx, 0.004, qz], [0.2, 0.004, 0.28], Ry(0.12));
      // a trophy at the front right, for education, experience and awards
      const trophyTop = RECORD.trophy(G.about, 0.86, 1.12, 0.2, 1.25);
      return {
        anchors: {about: trophyTop, resume: [qx, 0.01, qz], work: top, wiki: [bx, 0.34, bz], writing: [nx, 0.03, nz], mail: [ex, 0.03, ez], climbing: [cx, 0.3, cz], running: [rx, 0.26, rz]},
        mug: mugTop, screen: [hinge, top],
      };
    },
    // work: the laptop up close, with a small object for each project (a sticky note for any without one)
    work() {
      const {hinge, top} = laptop(G.decor, [0, 0.025, -0.3], 0.06);
      const mugTop = mug(-0.82, -0.98);
      const spots = [[-1.12, -0.3, 0.5], [1.14, -0.4, -0.5], [-1.1, 0.64, -0.35], [1.1, 0.62, 0.3], [0.02, 0.98, 0.1], [-0.6, 1.25, 0.2], [0.65, 1.3, -0.25]];
      const fams = ["ochre", "magenta", "cyan", "green", "red", "blue", "ochre"], anchors = {};
      links.forEach((a, i) => {
        const key = a.dataset.group, [x, z, r] = spots[i % spots.length], make = PROJECTS[key];
        if (make) {
          // the objects are modelled at desk-toy size, then scaled up so they read beside the laptop
          const first = prims.length, bobs = BOBS.length, k = 1.6;
          const grow = w => [x + (w[0] - x) * k, w[1] * k, z + (w[2] - z) * k];
          const tip = make(G[key], x, z, r);
          for (const p of prims.slice(first)) { p.c = grow(p.c); p.s = p.s.map(v => v * k); }
          for (const b of BOBS.slice(bobs)) b.pivot = grow(b.pivot);
          anchors[key] = grow(tip);
          return;
        }
        const fam = fams[i % fams.length];
        box(G[key], "sticky", fam, Math.min(0.9, ALB[fam] + 0.15), [x, 0.006 + 0.001*i, z], [0.17, 0.006, 0.17], Ry(r));
        anchors[key] = [x, 0.02, z];
      });
      return {anchors, mug: mugTop, screen: [hinge, top], az: 0.18};
    },
    // writing: a notebook for each year, this year's lying open with a pen, the older ones closed and fanned out
    writing() {
      const keys = links.map(a => a.dataset.group), anchors = {};
      const [nx, nz, ny] = [-0.5, 0.05, -0.12];
      if (keys[0]) {
        box(G[keys[0]], "notebook", "paper", 0.97, [nx, 0.014, nz], [0.5, 0.014, 0.36], Ry(ny));
        penAt(G[keys[0]], "ink", 0.2, [nx+0.16, 0.05, nz+0.03], ny + 0.62);
        anchors[keys[0]] = [nx, 0.03, nz];
      }
      const fams = ["blue", "red", "green", "ochre", "magenta", "cyan"];
      keys.slice(1).forEach((key, i) => {
        // each older notebook a little further back and turned a little more, like a fanned hand of cards
        const x = 0.62 + 0.13*i, z = 0.42 - 0.3*i, r = 0.5 - 0.22*i, y = 0.022 + 0.044*i, fam = fams[i % fams.length];
        box(G[key], "book", fam, ALB[fam], [x, y, z], [0.3, 0.022, 0.22], Ry(r));
        anchors[key] = [x, y + 0.03, z];
      });
      penAt(G.decor, "ochre", 0.75, [-0.35, 0.024, 0.75], 0.25, 0.34, 0.022);
      return {anchors, az: 0.12, el: [0.95, 0.7]};
    },
    // wiki: two runs of books standing between bookends, general on the left and tech on the right, and a seedling
    wiki() {
      const anchors = {};
      // as many books in each run as it has notes, roughly: a short shelf of general notes and a long one of tech
      const runs = [["general", -0.72, ["red", "ochre", "magenta", "paper"]],
                    ["tech", 0.42, ["blue", "cyan", "ink", "blue", "laptop", "cyan", "green", "blue", "ink", "cyan"]]];
      for (const [key, cx, fams] of runs) {
        const thick = fams.map((_, i) => 0.032 + 0.01 * ((i * 7) % 3));
        const total = thick.reduce((t, w) => t + 2*w + 0.006, 0);
        let x = cx - total / 2, tallest = 0;
        fams.forEach((fam, i) => {
          const t = thick[i], h = 0.2 + 0.03 * ((i * 5) % 4), d = 0.15 + 0.02 * (i % 2);
          x += t;
          box(G[key], "book", fam, ALB[fam], [x, h, 0], [d, t, h], STAND, {band: true});
          x += t + 0.006;
          tallest = Math.max(tallest, h);
        });
        // a bookend at the outer end of each run
        const ex = cx < 0 ? cx - total/2 - 0.014 : cx + total/2 + 0.014, sx = cx < 0 ? -1 : 1;
        box(G.decor, "sole", "ink", 0.2, [ex, 0.17, 0], [0.008, 0.17, 0.14]);
        box(G.decor, "sole", "ink", 0.2, [ex - sx*0.09, 0.006, 0], [0.09, 0.006, 0.14]);
        anchors[key] = [cx, 2*tallest + 0.03, 0];
      }
      // a seedling in a pot, between the two runs
      const px = -0.3;
      cyl(G.decor, "mug", "blue", 0.55, [px, 0.07, 0.05], [0.09, 0.07]);
      ell(G.decor, "leaf", "green", 0.6, [px-0.05, 0.2, 0.05], [0.07, 0.03, 0.04], Rz(0.6));
      ell(G.decor, "leaf", "green", 0.6, [px+0.05, 0.23, 0.04], [0.07, 0.03, 0.04], Rz(-0.6));
      cyl(G.decor, "leaf", "green", 0.5, [px, 0.16, 0.05], [0.008, 0.06]);
      // an apple at the front: take one, and the whole wiki comes with it
      const [ax, az] = [-0.12, 0.42];
      ell(G.download, "apple", "red", 0.5, [ax, 0.085, az], [0.095, 0.085, 0.095]);
      cyl(G.download, "stem", "brown", 0.3, [ax, 0.185, az], [0.008, 0.024], Rz(0.25));
      ell(G.download, "leaf", "green", 0.6, [ax + 0.035, 0.19, az], [0.035, 0.008, 0.018], Rz(-0.3));
      anchors.download = [ax, 0.34, az];
      return {anchors, az: 0.32, el: [0.62, 0.38], fitAll: true};
    },
    // about: a graduation cap, a briefcase and a trophy, with a rolled certificate in front that links to LinkedIn
    about() {
      const anchors = {}, k = 1.6;
      anchors.education = RECORD.cap(G.education, -0.85, 0.15, 0.35, k);
      anchors.experience = RECORD.briefcase(G.experience, 0, -0.25, -0.1, k);
      anchors.awards = RECORD.trophy(G.awards, 0.85, 0.2, -0.3, k);
      // the certificate, rolled and tied with a ribbon
      const R = mul(Ry(0.25), Rz(Math.PI / 2));
      const roll = G.linkedin ?? G.decor;
      cyl(roll, "scroll", "paper", 0.95, [-0.05, 0.05, 0.75], [0.05, 0.3], R);
      cyl(roll, "ribbon", "red", 0.5, [-0.05, 0.05, 0.75], [0.054, 0.02], R);
      if (G.linkedin) anchors.linkedin = [-0.05, 0.1, 0.75];
      return {anchors, az: 0.2};
    },
  };

  function measure(p) {
    const h = [p.s[0], p.s[1], p.s[p.type === 2 ? 0 : 2]];
    p.radius = Math.hypot(h[0], h[1], h[2]);
    p.corners = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) p.corners.push(add(p.c, apply(p.M, [sx*h[0], sy*h[1], sz*h[2]])));
  }
  // rock a bobblehead's head about its neck: a nod and a sway
  function bob(b, nod, sway) {
    const R = mul(Ry(b.r), mul(mul(Rz(sway), Rx(nod)), Ry(-b.r)));
    for (const p of b.prims) {
      const d = [p.c0[0] - b.pivot[0], p.c0[1] - b.pivot[1], p.c0[2] - b.pivot[2]];
      p.c = add(b.pivot, apply(R, d)); p.M = mul(R, p.M0);
      measure(p);
    }
  }
  let ANCHORS = {}, MUG_TOP = null, SCREEN_SPAN = null, BOUNDS = [], TARGET = [0, 0.15, 0], SCENE = {};
  function buildScene() {
    prims.length = 0;
    // the desk top runs past the frame on every side
    box(G.desk, "desk", "desk", 1, [0, -0.06, 0], [6, 0.06, 6]);
    SCENE = (SCENES[stage.dataset.scene] || SCENES.home)();
    ANCHORS = Object.fromEntries(Object.entries(SCENE.anchors).filter(([k]) => HREFS[k]));
    MUG_TOP = SCENE.mug || null;
    SCREEN_SPAN = SCENE.screen || null;
    BOUNDS = [];
    for (const p of prims) {
      measure(p);
      p.c0 = p.c; p.M0 = p.M;
      if (p.mat !== "desk") BOUNDS.push(...p.corners);
    }
    for (const w of Object.values(ANCHORS)) BOUNDS.push(w);
    if (MUG_TOP) BOUNDS.push(add(MUG_TOP, [0, 0.4, 0]));
    TARGET = [0, 0, 0];
    for (const w of BOUNDS) { TARGET[0] += w[0] / BOUNDS.length; TARGET[1] += w[1] / BOUNDS.length; TARGET[2] += w[2] / BOUNDS.length; }
    TARGET[1] = clamp(TARGET[1], 0.1, 0.25);
  }
  buildScene();

  const tags = {};
  for (const key of Object.keys(ANCHORS)) {
    const a = document.createElement("a");
    a.className = "desk-tag"; a.tabIndex = -1; a.dataset.group = key; a.href = HREFS[key]; a.textContent = LABELS[key];
    tagLayer.append(a);
    tags[key] = a;
  }

  // code on the laptop screen: [indent, length] per line, in screen-width fractions; the last line holds the cursor
  const CODE = [[0.06,0.5],[0.06,0.3],[0.14,0.62],[0.14,0.44],[0.22,0.5],[0.14,0.2],[0.06,0.12],[0,0],[0.06,0.4],[0.14,0.66]];
  const CURSOR_LINE = [0.06, 0.08];

  // ---------- ray / primitive intersection in each primitive's local frame ----------
  const EPS = 1e-4, TN = [0,0,0], TP = [0,0,0];
  function hitPrim(p, ox, oy, oz, dx, dy, dz) {
    const M = p.M, rx = ox-p.c[0], ry = oy-p.c[1], rz = oz-p.c[2];
    const lox = M[0]*rx+M[3]*ry+M[6]*rz, loy = M[1]*rx+M[4]*ry+M[7]*rz, loz = M[2]*rx+M[5]*ry+M[8]*rz;
    const ldx = M[0]*dx+M[3]*dy+M[6]*dz, ldy = M[1]*dx+M[4]*dy+M[7]*dz, ldz = M[2]*dx+M[5]*dy+M[8]*dz;
    const s = p.s;
    let t = Infinity;
    if (p.type === 0) {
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

  // ---------- camera ----------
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
  // the objects' box on screen (in units of the view's tangent) at each step of a full turn of the desk:
  // the widest and tallest it gets, and where its middle sits at each angle
  const STEPS = 48, TURN = Array.from({length: STEPS}, (_, i) => i / STEPS * Math.PI * 2);
  function extent(el, d, every = 1) {
    let w = 0, h = 0;
    const mid = TURN.filter((_, i) => i % every === 0).map(az => {
      const cam = {...camAt(az, el, d), asp: 1 / TANH, ox: 0, oy: 0};
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const b of BOUNDS) {
        const p = project(cam, b), y = p.y * TANH;
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      w = Math.max(w, x1 - x0); h = Math.max(h, y1 - y0);
      return [(x0 + x1) / 2, (y0 + y1) / 2, y1 - y0];
    });
    return {w, h, mid};
  }
  const TAG_ROOM = 0.12, MARGIN = 0.95;
  // the closest distance that keeps everything in frame at every angle; the lens then follows the objects round,
  // so whatever faces you stays in the middle of the frame
  function fit(el, asp) {
    let lo = 0.8, hi = 40;
    for (let it = 0; it < 16; it++) {
      const d = (lo+hi)/2, m = extent(el, d, 2);
      if (m.w / (2*asp*TANH) <= MARGIN && m.h / (2*TANH) + TAG_ROOM <= MARGIN) hi = d; else lo = d;
    }
    const {mid} = extent(el, hi);
    return {dist: hi, mids: mid.map(([x, y]) => [-x / (asp*TANH), -y / TANH - TAG_ROOM / 2]), tall: mid.map(m => m[2] / (2*TANH))};
  }
  // the lens shift for any angle, eased between the measured steps
  function lensAt(az) {
    const f = ((az / (Math.PI * 2)) % 1 + 1) % 1 * STEPS, i = Math.floor(f) % STEPS, t = f - Math.floor(f);
    const a = S.mids[i], b = S.mids[(i + 1) % STEPS], k = t * t * (3 - 2 * t);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }

  // ---------- state ----------
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const S = {mode: lights, az: SCENE.az ?? 0.28, intro: 0, vel: 0, el: 0.6, dist: 5, ox: 0, oy: 0, hover: -1,
             visible: true, needTrace: true, needDraw: true, blink: true, t: 0.6, steam: null, cam: null};
  const L0 = norm([-0.5, 1, 0.55]);
  const M = {NONE: 0, DESK: 1, SHADOW: 2, SCREEN: 3, CODE: 4, CURSOR: 5, KEY: 6, KEY_B: 7, PAD: 8, DECK: 9, PAGES: 10,
             SPINE: 11, RULE: 12, FLAP_L: 13, FLAP_R: 14, STAMP: 15, SOLE: 16, LACE: 17, COFFEE: 18, RES_HEAD: 19, RES_LINE: 20,
             ICING: 21, HOLE: 22, EYE: 23, PANEL: 24, GLYPH: 25, WHITE: 26, TIE: 27, CLASP: 28};
  // the pale claw marks on Skill Hunter's cover, in cover units: [u, v, half-width, half-height]
  const CLAWS = [[-0.45, 0.28, 0.2, 0.13], [0.22, 0.22, 0.15, 0.11], [-0.3, 0.66, 0.26, 0.2], [0.42, 0.62, 0.25, 0.22],
                 [-0.02, -0.06, 0.08, 0.13], [-0.6, -0.42, 0.08, 0.13], [0.58, -0.48, 0.08, 0.13], [-0.18, -0.55, 0.07, 0.1], [0.25, -0.58, 0.07, 0.1]];

  // ---------- layout: each style samples the scene on its own grid ----------
  function layout() {
    const W = stage.clientWidth, dpr = window.devicePixelRatio || 1, phone = W < 640;
    S.dpr = dpr;
    // the tag font is drawn on an 8-pixel grid: keep each of its pixels a whole number of device pixels
    document.documentElement.style.setProperty("--tag-fs", (8 * Math.max(2, Math.round(1.4 * dpr)) / dpr).toFixed(3) + "px");
    const EL = SCENE.el || [0.95, 0.62];
    S.el = phone ? EL[0] : EL[1];
    const m = extent(S.el, 6, 2);
    const ratio = (m.h + 2*TAG_ROOM*TANH) / m.w * 1.03;
    const home = !stage.dataset.scene || stage.dataset.scene === "home";
    // the home desk also keeps to the window's height, so the greeting and the whole desk fit on one screen
    const room = home ? Math.max(260, window.innerHeight - 200) : Infinity;
    const grid = H => {
      let cols, rows, sw, sh;
      if (S.mode === "ansi") {
        // a cell is 4x8 glyph pixels, sized so each glyph pixel is a whole number of device pixels
        const k = Math.max(1, Math.round(clamp(W / 90, 4, 7) * dpr / 4));
        sw = sh = 4 * k / dpr; cols = Math.floor(W / sw); rows = Math.floor(H / (2*sw)) * 2;
      } else {
        const px = Math.max(2, Math.round(Math.sqrt(W * H / 48000)));
        sw = sh = px; cols = Math.floor(W / px); rows = Math.floor(H / px);
      }
      Object.assign(S, {cols, rows, sw, sh, cssW: cols*sw, cssH: rows*sh});
      S.asp = S.cssW / S.cssH;
      Object.assign(S, fit(S.el, S.asp));
    };
    const tagH = Math.max(0, ...Object.values(tags).map(el => el.offsetHeight)) + 8;
    // the part of the frame the desk fills at rest: from its highest tag to its lowest edge
    // (it keeps room for the desk's tallest angle, so the turning scene never slides under the heading or the text below)
    const rest = () => {
      const f = Math.max(...S.tall), c = 0.5 + TAG_ROOM / 4;
      return [Math.max(0, (c - f/2) * S.cssH - tagH - 6), Math.min(S.cssH, (c + f/2) * S.cssH + 16)];
    };
    let H = phone ? Math.min(W * (home ? 1.2 : 0.95), W * ratio) : clamp(W * ratio, 300, home ? 700 : 460);
    grid(H);
    if (home) {
      // the frame is tall enough for every angle, but only the desk at rest takes up room on the page: the
      // frame spills over its box when the desk turns. Size it so the resting desk fits the window
      const [t, b] = rest(), H2 = Math.min(H, room * S.cssH / (b - t));
      if (H2 < H - 4) grid(H = H2);
    }
    frameEl.style.width = S.cssW + "px"; frameEl.style.height = S.cssH + "px";
    const [top, bottom] = rest();
    frameEl.style.marginTop = -top + "px"; frameEl.style.marginBottom = -(S.cssH - bottom) + "px";
    const {cols, rows} = S;
    cv.width = S.mode === "ansi" ? cols * 4 : cols; cv.height = S.mode === "ansi" ? rows / 2 * 8 : rows;
    S.img = ctx.createImageData(cv.width, cv.height);
    S.buf = new Uint32Array(S.img.data.buffer);
    measureTags();
    const n = cols * rows;
    S.ids = new Int16Array(n); S.depth = new Float32Array(n); S.lum = new Float32Array(n);
    S.mark = new Uint8Array(n); S.pick = new Int8Array(n); S.edge = new Uint8Array(n);
    S.needTrace = true;
  }

  // tag sizes never change with the view, so read them here (and again once the pixel font is in) rather than every frame
  function measureTags() {
    S.tagSize = Object.fromEntries(Object.entries(tags).map(([key, el]) => [key, [el.offsetWidth, el.offsetHeight]]));
  }

  // ---------- 3D pass: runs only when the view changes ----------
  // fast traces a quarter of the samples, for while the desk is moving on a slow device
  function trace(fast = false) {
    const started = performance.now();
    const {cols, rows, asp, mode} = S, n = cols * rows, thin = mode === "dither";
    const az = S.az + S.intro;
    [S.ox, S.oy] = lensAt(az);
    const cam = {...camAt(az, S.el, S.dist), asp, ox: S.ox, oy: S.oy}, {fwd, right, up, pos} = cam;
    S.cam = cam;
    // the light turns with the viewer, so the side facing you stays lit
    const L = apply(Ry(az), L0);

    // where each object can appear on screen, and where its shadow can fall on the desk
    const rects = [], foot = [];
    for (const p of prims) {
      if (p.mat === "desk") { rects.push(null); foot.push(null); continue; }
      let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity, fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity, behind = false;
      for (const w of p.corners) {
        const q = project(cam, w);
        if (q.z <= 0.05) behind = true;
        const i = (q.x+1)/2*cols, j = (1-q.y)/2*rows;
        if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
        const k = w[1] / L[1], fx = w[0] - L[0]*k, fz = w[2] - L[2]*k;
        if (fx < fx0) fx0 = fx; if (fx > fx1) fx1 = fx; if (fz < fz0) fz0 = fz; if (fz > fz1) fz1 = fz;
      }
      rects.push(behind ? null : [i0 - 1, i1 + 1, j0 - 1, j1 + 1]);
      foot.push([Math.min(fx0, p.c[0] - p.radius), Math.max(fx1, p.c[0] + p.radius), Math.min(fz0, p.c[2] - p.radius), Math.max(fz1, p.c[2] + p.radius)]);
    }
    const shadowed = (ox, oy, oz, onDesk) => {
      for (let q = 0; q < prims.length; q++) {
        const p = prims[q], f = foot[q];
        if (!f || (onDesk && (ox < f[0] || ox > f[1] || oz < f[2] || oz > f[3]))) continue;
        const cx = p.c[0]-ox, cy = p.c[1]-oy, cz = p.c[2]-oz, tc = cx*L[0] + cy*L[1] + cz*L[2];
        if (tc < -p.radius || cx*cx + cy*cy + cz*cz - tc*tc > p.radius*p.radius) continue;
        if (hitPrim(p, ox, oy, oz, L[0], L[1], L[2]) < Infinity) return true;
      }
      return false;
    };

    // how many lines of code fit on the screen at this size
    let lines = 6;
    if (SCREEN_SPAN) {
      const sa = project(cam, SCREEN_SPAN[0]), sb = project(cam, SCREEN_SPAN[1]);
      lines = clamp(Math.floor(Math.abs(sa.y - sb.y) / 2 * rows * 0.84 / (thin ? 2.6 : 2)), 2, CODE.length + 1);
    }

    const BN = [0,0,0], BP = [0,0,0];
    // inside an object's screen rectangle every sample is traced; on open desk only every other one
    const nearObject = (i, j) => {
      for (let q = 1; q < rects.length; q++) { const r = rects[q]; if (!r || (i >= r[0] && i <= r[1] && j >= r[2] && j <= r[3])) return true; }
      return false;
    };
    const cast = (i, j) => {
      const k = j*cols + i;
      const sx = ((i+0.5)/cols*2-1-S.ox)*asp*TANH, sy = (1-(j+0.5)/rows*2-S.oy)*TANH;
      let dx = fwd[0]+right[0]*sx+up[0]*sy, dy = fwd[1]+right[1]*sx+up[1]*sy, dz = fwd[2]+right[2]*sx+up[2]*sy;
      const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
      // the desk is the plane y = 0; objects are tested only where they can appear
      let best = dy < 0 ? -pos[1] / dy : Infinity, bi = best < Infinity ? 0 : -1;
      BN[0] = 0; BN[1] = 1; BN[2] = 0;
      for (let q = 1; q < prims.length; q++) {
        const r = rects[q];
        if (r && (i < r[0] || i > r[1] || j < r[2] || j > r[3])) continue;
        const t = hitPrim(prims[q], pos[0], pos[1], pos[2], dx, dy, dz);
        if (t < best) { best = t; bi = q; BN[0] = TN[0]; BN[1] = TN[1]; BN[2] = TN[2]; BP[0] = TP[0]; BP[1] = TP[1]; BP[2] = TP[2]; }
      }
      S.edge[k] = 0;
      if (bi < 0) { S.ids[k] = -1; S.depth[k] = Infinity; S.mark[k] = M.DESK; S.pick[k] = -1; S.lum[k] = 0; return; }
      const p = prims[bi], PM = p.M;
      let wx = PM[0]*BN[0]+PM[1]*BN[1]+PM[2]*BN[2], wy = PM[3]*BN[0]+PM[4]*BN[1]+PM[5]*BN[2], wz = PM[6]*BN[0]+PM[7]*BN[1]+PM[8]*BN[2];
      if (wx*dx + wy*dy + wz*dz > 0) { wx = -wx; wy = -wy; wz = -wz; }
      const hx = pos[0]+dx*best, hy = pos[1]+dy*best, hz = pos[2]+dz*best;
      let diff = Math.max(0, wx*L[0] + wy*L[1] + wz*L[2]);
      const desk = bi === 0;
      const shadow = diff > 0 && shadowed(hx+wx*1e-3, hy+wy*1e-3, hz+wz*1e-3, desk);
      if (shadow) diff *= 0.3;
      const lx = BP[0], ly = BP[1], lz = BP[2], nx = BN[0], ny = BN[1], nz = BN[2], s = p.s;
      let mk = M.NONE;

      if (desk) mk = shadow ? M.SHADOW : M.DESK;
      else if (p.mat === "screen" && nz > 0.5) {
        // a little terminal: code lines and a cursor on the last line
        const u = (lx/s[0]+1)/2, v = 1-(ly/s[1]+1)/2, f = (v - 0.08) / 0.84 * lines, li = Math.floor(f);
        const line = li === lines - 1 ? CURSOR_LINE : CODE[li];
        mk = M.SCREEN;
        if (u > 0.05 && u < 0.95 && v > 0.06 && v < 0.94 && line && u >= line[0] && u < line[0] + line[1] && f - li > 0.2 && f - li < (thin ? 0.75 : 0.6))
          mk = li === lines - 1 ? M.CURSOR : M.CODE;
      } else if (p.mat === "screen" && Math.abs(nz) < 0.5) mk = M.SCREEN;
      else if (p.mat === "keys" && ny > 0.5) {
        const u = (lx/s[0]+1)/2, v = (lz/s[2]+1)/2;
        if (v < 0.62 && u > 0.06 && u < 0.94 && v > 0.08) {
          mk = M.KEY;
        } else if (v > 0.7 && v < 0.94 && u > 0.36 && u < 0.64) mk = M.PAD;
        else mk = M.DECK;
      } else if (p.mat === "book" && p.band && nx < -0.5) {
        // a standing book's spine: a title band and a thin rule near the foot
        const w = lz / s[2];
        if (Math.abs(w - 0.45) < 0.13 || Math.abs(w + 0.62) < 0.05) mk = M.RES_HEAD;
      } else if ((p.mat === "book" || p.mat === "hunter") && Math.abs(ny) < 0.5 && nx > -0.5) mk = M.PAGES;
      else if (p.mat === "hunter" && ny > 0.5) {
        const u = lx/s[0], v = lz/s[2], inPanel = v > -0.68 && v < -0.08 && Math.abs(u) < 0.84;
        if (v > -0.92 && v < -0.8 && Math.abs(u) < 0.8 && (u * 6 + 10) % 1 < 0.7) mk = M.PANEL;
        else if (CLAWS.some(([cu, cv, hw, hh]) => ((u-cu)/hw)**2 + ((v-cv)/hh)**2 < 1)) mk = M.WHITE;
        else if (inPanel) mk = Math.abs(v + 0.38) < 0.05 && Math.abs(u) < 0.55 || Math.abs(u + 0.3 - (v + 0.38) * 1.3) < 0.07 || Math.abs(u - 0.3 + (v + 0.38) * 1.3) < 0.07 ? M.GLYPH : M.PANEL;
      } else if (p.mat === "bun" && ny > 0.3) {
        // a piped cross over the top
        const w = thin ? 0.1 : 0.13;
        if (Math.abs(lx/s[0]) < w || Math.abs(lz/s[2]) < w) mk = M.ICING;
      } else if (p.mat === "cup" && p.type === 2 && ny > 0.5 && lx*lx + lz*lz < s[0]*s[0]*0.4) mk = M.HOLE;
      else if (p.mat === "kayak" && ny > 0.5 && (lx/s[0]/0.22)**2 + (lz/s[2]/0.6)**2 < 1) mk = M.HOLE;
      else if (p.mat === "yuhead" && nz > 0.5) {
        const u = lx/s[0], w = ly/s[1];
        for (const sd of [-1, 1]) if (((u - sd*0.34)/0.16)**2 + ((w + 0.05)/0.3)**2 < 1) mk = M.EYE;
      } else if (p.mat === "face" && nz > 0.5) {
        const u = lx/s[0], w = ly/s[1];
        for (const sd of [-1, 1]) if (((u - sd*0.32)/0.15)**2 + ((w + 0.05)/0.16)**2 < 1) mk = M.EYE;
        if (Math.abs(u) < 0.3 && Math.abs(w + 0.52) < 0.075) mk = M.EYE;
      } else if (p.mat === "suit" && nz > 0.4 && Math.abs(lx/s[0]) < 0.21 + Math.max(0, ly/s[1]) * 0.2 && ly/s[1] > -0.38) mk = Math.abs(lx/s[0]) < 0.155 ? M.TIE : M.WHITE;
      else if (p.mat === "case" && Math.abs(nz) > 0.5 && Math.abs(lx/s[0]) < 0.2 && ly/s[1] > 0.24 && ly/s[1] < 0.64) mk = M.CLASP;
      else if (p.mat === "sticky" && ny > 0.5) {
        // three scribbled lines on a sticky note
        const u = lx/s[0], v = lz/s[2], f = (v + 0.55) / 1.1 * 3, row = Math.floor(f);
        if (v > -0.55 && v < 0.55 && u > -0.7 && f - row < (thin ? 0.38 : 0.5) && u + 0.7 < [1.3, 1.05, 0.7][row]) mk = M.RES_LINE;
      } else if (p.mat === "notebook" && ny > 0.5) {
        const v = (lz/s[2]+1)/2, f = v * (thin ? 6 : 8) * s[2] / 0.25;
        if (Math.abs(lx) < (thin ? 0.015 : 0.02)) mk = M.SPINE;
        else if (thin ? f % 1 < 0.3 && v > 0.1 && v < 0.92 : Math.floor(f) % 2) mk = M.RULE;
      } else if (p.mat === "envelope" && ny > 0.5) {
        const u = lx/s[0], v = lz/s[2];
        if (u > 0.62 && u < 0.9 && v > 0.3 && v < 0.8) mk = M.STAMP;
        else if (Math.abs(v + 1 - 1.15*(1-Math.abs(u))) < (thin ? 0.08 : 0.2)) mk = u < 0 ? M.FLAP_L : M.FLAP_R;
      } else if (p.mat === "resume" && ny > 0.5) {
        // a name across the top, then section headings and lines of text
        const u = lx/s[0], v = lz/s[2];
        if (v > -0.86 && v < -0.7 && u > -0.75 && u < 0.2) mk = M.RES_HEAD;
        else if (v > -0.58 && v < 0.88 && Math.abs(u) < 0.8) {
          const f = (v + 0.58) / 1.46 * (thin ? 11 : 7), row = Math.floor(f), len = [0.5, 1.6, 1.3, 1.5, 0.5, 1.4, 1.6, 1.1, 0.5, 1.5, 1.2][row % 11];
          if (f - row < (thin ? 0.38 : 0.5) && u + 0.8 < len) mk = row % 4 === 0 ? M.RES_HEAD : M.RES_LINE;
        }
      } else if (p.mat === "sole") mk = M.SOLE;
      else if (p.mat === "runner" && ly > s[1]*0.5 && Math.abs(lz) < s[2]*0.5 && lx > -0.08) {
        if ((lx * (thin ? 30 : 14)) % 1 < 0.45 || lx < 0) mk = M.LACE;
      } else if (p.mat === "mug" && p.type === 2 && ny > 0.5 && lx*lx + lz*lz < s[0]*s[0]*0.72) mk = M.COFFEE;

      S.ids[k] = bi; S.depth[k] = best; S.mark[k] = mk; S.pick[k] = pickable(p.g) ? p.g : -1;
      S.lum[k] = Math.min(1, 0.22 + 0.95*diff);
    };
    for (let j = 0; j < rows; j += 2) for (let i = 0; i < cols; i += 2) cast(i, j);
    if (fast) for (let j = 0; j < rows; j++) for (let i = (j & 1) ? 0 : 1; i < cols; i += (j & 1) ? 1 : 2) {
      const k = j*cols + i, a = (j & ~1)*cols + (i & ~1);
      S.edge[k] = 0; S.ids[k] = S.ids[a]; S.mark[k] = S.mark[a]; S.pick[k] = S.pick[a]; S.depth[k] = S.depth[a]; S.lum[k] = S.lum[a];
    }
    // fill the rest from traced neighbours when they agree, and trace it when they don't
    const same = (a, b) => S.ids[a] === S.ids[b] && S.mark[a] === S.mark[b];
    if (!fast) for (let j = 0; j < rows; j++) for (let i = (j & 1) ? 0 : 1; i < cols; i += (j & 1) ? 1 : 2) {
      const k = j*cols + i, oi = i & 1, oj = j & 1;
      if (i + oi >= cols || j + oj >= rows || nearObject(i, j)) { cast(i, j); continue; }
      const a = (j - oj)*cols + (i - oi), b = (j + oj)*cols + (i + oi), c = (j - oj)*cols + (i + oi), d = (j + oj)*cols + (i - oi);
      if (!same(a, b) || !same(a, c) || !same(a, d)) { cast(i, j); continue; }
      S.edge[k] = 0; S.ids[k] = S.ids[a]; S.mark[k] = S.mark[a]; S.pick[k] = S.pick[a];
      S.depth[k] = (S.depth[a] + S.depth[b]) / 2; S.lum[k] = (S.lum[a] + S.lum[b]) / 2;
    }

    // outlines, where one surface ends against another that is farther away
    const solid = k => S.ids[k] >= 0 && prims[S.ids[k]].mat !== "desk";
    const differs = (k, m) => {
      if (S.ids[m] === S.ids[k]) return false;
      if (S.ids[m] < 0) return true;
      const gk = prims[S.ids[k]].g, gm = prims[S.ids[m]].g;
      if (gk !== gm || Math.abs(S.depth[m]-S.depth[k]) > 0.06) return S.depth[k] < S.depth[m];
      return false;
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j*cols + i;
      if (!solid(k)) {
        continue;
      }
      if (screenish(S.mark[k])) continue;
      const l = i > 0 && differs(k, k-1), r = i+1 < cols && differs(k, k+1);
      const u = j > 0 && differs(k, k-cols), d = j+1 < rows && differs(k, k+cols);
      let e = 0;
      if ((u && l && !r) || (d && r && !l)) e = 3;
      else if ((u && r && !l) || (d && l && !r)) e = 4;
      else if (l || r) e = 1;
      else if (d) e = 2;
      else if (u) e = 6;
      S.edge[k] = e;
    }

    // how much of each object shows, so tags of hidden objects can step aside; and whether a blinking cursor is in view
    S.seen = new Array(GROUPS.length).fill(0);
    let cursor = false;
    for (let k = 0; k < n; k++) { if (S.pick[k] > 0) S.seen[S.pick[k]]++; if (S.mark[k] === M.CURSOR) cursor = true; }
    S.cursor = cursor;

    // steam rises from the mug, in screen pixels
    const m0 = MUG_TOP && project(cam, MUG_TOP);
    const px = q => [(q.x+1)/2*S.cssW, (1-q.y)/2*S.cssH];
    if (m0 && m0.z > 0) {
      const m1 = project(cam, add(MUG_TOP, [0, 0.42, 0])), m2 = project(cam, add(MUG_TOP, [right[0]*0.13, 0, right[2]*0.13]));
      const [x0, y0] = px(m0), [, y1] = px(m1), [x2] = px(m2);
      S.steam = {x: x0, y: y0, h: Math.max(8, y0 - y1), w: Math.max(4, Math.abs(x2 - x0))};
    } else S.steam = null;

    placeTags();
    if (!fast) S.cost = performance.now() - started;
    S.rough = fast;
    S.needTrace = false;
  }

  // steam density at a point on screen, and which way the wisp leans there
  let wispChar = "(";
  function steamAt(x, y) {
    const st = S.steam;
    if (!st || x < st.x - 2.2*st.w || x > st.x + 2.2*st.w) return 0;
    const u = (st.y - y) / st.h;
    if (u <= 0.04 || u >= 1) return 0;
    let best = 0;
    for (const side of [-1, 1]) {
      const ph = u*5.5 - S.t*2.2 + side*1.7, xc = st.x + side*st.w*0.38 + st.w*0.42*Math.sin(ph);
      const q = (x - xc) / (st.w*(0.14 + 0.2*u)), d = Math.exp(-q*q);
      if (d > best) { best = d; wispChar = u > 0.82 ? "'" : Math.cos(ph) > 0 ? "(" : ")"; }
    }
    return best * Math.pow(Math.sin(Math.PI * u), 0.7);
  }

  // tags: beside each object, on whichever side hides the least of the others
  // the strip of the frame that nothing else covers: below the heading and above what follows the desk
  const deskEl = stage.closest(".desk"), helloEl = deskEl?.querySelector(".hello");
  function openBand() {
    const fr = frameEl.getBoundingClientRect();
    let top = 0, bottom = S.cssH;
    const art = helloEl && (helloEl.querySelector(".hello-art:not([hidden])") || helloEl);
    if (art) { const r = art.getBoundingClientRect(); if (r.height) top = Math.max(top, r.bottom - fr.top + 2); }
    const next = deskEl?.nextElementSibling || document.querySelector(".page-footer");
    if (next) { const r = next.getBoundingClientRect(); if (r.height && r.top > fr.top) bottom = Math.min(bottom, r.top - fr.top - 2); }
    return bottom - top > 40 ? [top, bottom] : [0, S.cssH];
  }
  function placeTags() {
    const {cols, rows, sw, sh} = S, W = S.cssW, H = S.cssH, placed = [], minSeen = cols * rows * 0.0012;
    const [top, bottom] = openBand();
    const items = Object.entries(ANCHORS).map(([key, w]) => ({key, p: project(S.cam, w)})).sort((a, b) => b.p.y - a.p.y);
    const cost = (g, x, y, tw, th) => {
      if (x < 0 || y < top || x + tw > W || y + th > bottom) return 1e6;
      if (placed.some(r => x < r.x + r.w + 4 && x + tw + 4 > r.x && y < r.y + r.h + 3 && y + th + 3 > r.y)) return 1e5;
      let c = 0;
      for (let j = Math.floor(y / sh); j <= Math.min(rows-1, Math.floor((y+th) / sh)); j++)
        for (let i = Math.floor(x / sw); i <= Math.min(cols-1, Math.floor((x+tw) / sw)); i++) {
          const q = S.pick[j*cols + i], id = S.ids[j*cols + i];
          if (q > 0 && q !== g) c += 3; else if (id >= 0 && prims[id].g === G.decor) c += 2; else if (q === g) c += 0.4;
        }
      return c * sw * sh / 40;
    };
    for (const {key, p} of items) {
      const el = tags[key], g = G[key], gone = p.z <= 0 || S.seen[g] < minSeen;
      el.classList.toggle("gone", gone);
      if (gone) continue;
      const [tw, th] = S.tagSize[key], ax = (p.x+1)/2*W, ay = (1-p.y)/2*H;
      const options = [[ax - tw/2, ay - th - 6], [ax - tw/2, ay + 14], [ax - tw - 18, ay - th/2], [ax + 18, ay - th/2], [ax - tw/2, ay - th - 30],
                       [ax - tw/2, ay + 38], [ax - tw - 18, ay + 10], [ax + 18, ay + 10], [ax - tw - 18, ay - th - 10], [ax + 18, ay - th - 10]];
      let bx = 0, by = 0, bc = Infinity;
      options.forEach(([x, y], n) => {
        // keep clear of the screen's edges when the desk runs full width on a phone
        const edge = W >= window.innerWidth - 1 ? 10 : 2;
        x = clamp(x, edge, W - tw - edge);
        const c = cost(g, x, y, tw, th) + n * 1.5;
        if (c < bc) { bc = c; bx = x; by = y; }
      });
      // crowded (every spot covers another tag or runs out of room): look further out for a clear spot
      if (bc >= 1e5) for (let dy = -96; dy <= 96; dy += 12) for (let dx = -160; dx <= 160; dx += 16) {
        const x = clamp(ax - tw/2 + dx, 2, W - tw - 2), y = ay - th/2 + dy, c = cost(g, x, y, tw, th) + Math.hypot(dx, dy) / 8;
        if (c < bc) { bc = c; bx = x; by = y; }
      }
      const x = bx, y = clamp(by, top, Math.max(top, bottom - th));
      placed.push({x, y, w: tw, h: th});
      el.style.transform = `translate(${Math.round(x / sw) * sw}px,${Math.round(y / sh) * sh}px)`;
    }
  }

  // ---------- drawing: one per style, from the same traced frame ----------
  function screenish(mk) { return mk === M.SCREEN || mk === M.CODE || mk === M.CURSOR; }

  // ANSI: each text cell is two square samples, drawn as a half block, or as a shade block when they match
  const PATS = [null, [], [], []];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
    const light = (y & 1) === 0 && ((x + (y >> 1)) & 1) === 0;
    PATS[1].push(light); PATS[2].push(((x + y) & 1) === 0); PATS[3].push(!light);
  }
  let TF = 0, TT = 0;
  function ansiTone(i, j) {
    const k = j*S.cols + i, mk = S.mark[k], lum = S.lum[k];
    if (mk === M.DESK || mk === M.SHADOW) {
      TF = F.desk; TT = mk === M.SHADOW ? 1.3 : 2;
      const d = steamAt((i+0.5)*S.sw, (j+0.5)*S.sh);
      if (d > 0.08) TT = Math.min(TT, 2 - 1.1*d);
      return;
    }
    switch (mk) {
      case M.SCREEN: TF = F.ink; TT = 0.6; return;
      case M.CODE: TF = F.screen; TT = 1.6; return;
      case M.CURSOR: if (S.blink) { TF = F.screen; TT = 2; } else { TF = F.ink; TT = 0.6; } return;
      case M.KEY: TF = F.ink; TT = 0.5 + lum; break;
      case M.PAD: TF = F.laptop; TT = lum * 1.4; break;
      case M.DECK: TF = F.laptop; TT = lum * 2; break;
      case M.PAGES: TF = F.paper; TT = 1 + lum; break;
      case M.SPINE: TF = F.ink; TT = 1; break;
      case M.RULE: TF = F.blue; TT = 1.5; break;
      case M.FLAP_L: case M.FLAP_R: TF = F.ochre; TT = 1.3; break;
      case M.STAMP: TF = F.red; TT = 1; break;
      case M.SOLE: TF = F.ink; TT = 0.4 + lum; break;
      case M.LACE: TF = F.ink; TT = 0.8; break;
      case M.COFFEE: TF = F.ochre; TT = 0.3; break;
      case M.RES_HEAD: TF = F.ink; TT = 1; break;
      case M.RES_LINE: TF = F.laptop; TT = 1.4; break;
      case M.ICING: TF = F.paper; TT = 1.4 + lum * 0.6; break;
      case M.HOLE: TF = F.ink; TT = 0.3; break;
      case M.EYE: TF = F.ink; TT = 0; break;
      case M.PANEL: TF = F.ink; TT = 0.4; break;
      case M.GLYPH: TF = F.olive; TT = 1.5; break;
      case M.WHITE: TF = F.paper; TT = 1.5 + lum * 0.5; break;
      case M.TIE: TF = F.red; TT = 1; break;
      case M.CLASP: TF = F.ochre; TT = 2; break;
      default: TF = prims[S.ids[k]].fam; TT = lum * 2;
    }
    if (S.hover > 0 && S.pick[k] === S.hover) TF = F.accent;
  }
  function drawAnsi() {
    const {cols, rows} = S, IW = cols * 4, buf = S.buf;
    for (let r = 0; r < rows / 2; r++) for (let i = 0; i < cols; i++) {
      ansiTone(i, 2*r); const fa = TF, ta = clamp(TT, 0, 2);
      ansiTone(i, 2*r+1); const fb = TF, tb = clamp(TT, 0, 2);
      const base = r*8*IW + i*4;
      if (fa === fb && Math.abs(ta - tb) < 0.34) {
        const t = (ta + tb) / 2, tones = FAMU[fa];
        let lo = Math.floor(t), lev = Math.round((t - lo) * 4);
        if (lo >= 2) { lo = 2; lev = 0; }
        const bgc = tones[lo], fgc = lev ? tones[lo+1] : bgc, pat = PATS[lev];
        for (let y = 0; y < 8; y++) {
          const row = base + y*IW;
          for (let x = 0; x < 4; x++) buf[row + x] = lev === 0 ? bgc : lev === 4 ? fgc : pat[y*4 + x] ? fgc : bgc;
        }
      } else {
        const top = FAMU[fa][Math.round(ta)], bot = FAMU[fb][Math.round(tb)];
        for (let y = 0; y < 8; y++) { const row = base + y*IW, c = y < 4 ? top : bot; buf[row] = buf[row+1] = buf[row+2] = buf[row+3] = c; }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(S.img, 0, 0);
  }

  // dither: one bit per pixel through an 8x8 Bayer matrix, with ink outlines
  const BAYER = [0,32,8,40,2,34,10,42,48,16,56,24,50,18,58,26,12,44,4,36,14,46,6,38,60,28,52,20,62,30,54,22,
                 3,35,11,43,1,33,9,41,51,19,59,27,49,17,57,25,15,47,7,39,13,45,5,37,63,31,55,23,61,29,53,21].map(v => (v + 0.5) / 64);
  const PAPER32 = u32(HEX.paper), INK32 = u32(HEX.ink), ACCENT32 = u32(HEX.accent);
  function ditherValue(k) {
    const lum = S.lum[k];
    switch (S.mark[k]) {
      case M.DESK: return 1;
      case M.SHADOW: return 0.6;
      case M.SCREEN: return 0.02;
      case M.CODE: return 0.98;
      case M.CURSOR: return S.blink ? 0.98 : 0.02;
      case M.KEY: return lum * 0.45;
      case M.PAD: return lum * 0.7;
      case M.DECK: return lum * 0.9;
      case M.PAGES: return 0.55 + 0.45*lum;
      case M.SPINE: return 0.05;
      case M.RULE: return lum * 0.4;
      case M.FLAP_L: case M.FLAP_R: return lum * 0.3;
      case M.STAMP: return 0.12;
      case M.SOLE: return 0.05 + 0.15*lum;
      case M.LACE: return 0.05;
      case M.COFFEE: return 0.08;
      case M.RES_HEAD: return 0.08;
      case M.RES_LINE: return lum * 0.45;
      case M.ICING: case M.WHITE: return 0.98;
      case M.HOLE: case M.EYE: return 0.02;
      case M.PANEL: return 0.03;
      case M.GLYPH: return 0.75;
      case M.TIE: return 0.12;
      case M.CLASP: return 0.9;
    }
    return prims[S.ids[k]].alb * lum;
  }
  function drawDither() {
    const {cols, rows, sw} = S, buf = S.buf, hov = S.hover;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j*cols + i, mk = S.mark[k], ed = S.edge[k];
      let v = ed ? 0 : ditherValue(k);
      if (mk === M.DESK || mk === M.SHADOW) { const d = steamAt((i+0.5)*sw, (j+0.5)*sw); if (d > 0.05) v = Math.min(v, 1 - 0.4*d); }
      // five even tones, so each surface gets one clean, regular pattern instead of a speckle
      v = Math.round(v * 4) / 4;
      buf[k] = v >= BAYER[(j & 7)*8 + (i & 7)] ? PAPER32 : hov > 0 && S.pick[k] === hov ? ACCENT32 : INK32;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(S.img, 0, 0);
  }

  function draw() {
    if (S.mode === "ansi") drawAnsi(); else drawDither();
    for (const [key, el] of Object.entries(tags)) el.classList.toggle("on", G[key] === S.hover);
    S.needDraw = false; S.shown = true;
  }

  // ---------- interaction ----------
  const groupAt = e => {
    if (!S.pick) return -1;
    const r = cv.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left) / r.width * S.cols), j = Math.floor((e.clientY - r.top) / r.height * S.rows);
    return i < 0 || j < 0 || i >= S.cols || j >= S.rows ? -1 : S.pick[j*S.cols + i];
  };
  const setHover = g => {
    if (g === S.hover) return;
    if (g > 1 && BOBS.length && BOBS[0].prims[0].g === g && !reduceMotion.matches) S.bobAt = performance.now();
    S.hover = g; S.needDraw = true; wake();
  };
  // a drag across the full width turns the desk half way round
  const turnPerPx = () => Math.PI / Math.max(320, stage.clientWidth);
  let down = null, draggedAt = 0;
  stage.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    down = {x: e.clientX, az: S.az, moved: false, id: e.pointerId, lx: e.clientX, lt: e.timeStamp};
    S.vel = 0;
  });
  stage.addEventListener("pointermove", e => {
    if (down && e.pointerId === down.id) {
      const dx = e.clientX - down.x;
      if (!down.moved && Math.abs(dx) > 6) { down.moved = true; stage.setPointerCapture(e.pointerId); stage.classList.add("dragging"); setHover(-1); }
      if (down.moved) {
        S.az = down.az - dx * turnPerPx();
        const dt = e.timeStamp - down.lt;
        if (dt > 0) S.vel = 0.6 * (-(e.clientX - down.lx) * turnPerPx() / dt) + 0.4 * S.vel;
        down.lx = e.clientX; down.lt = e.timeStamp;
        S.needTrace = true; wake();
      }
      return;
    }
    if (e.pointerType === "mouse") {
      const g = e.target.classList.contains("desk-tag") ? G[e.target.dataset.group] : groupAt(e);
      setHover(g); stage.classList.toggle("pointing", g > 0);
    }
  });
  const end = e => {
    if (!down || e.pointerId !== down.id) return;
    const wasDrag = down.moved, still = e.timeStamp - down.lt > 90;
    down = null; stage.classList.remove("dragging");
    if (wasDrag) {
      draggedAt = performance.now();
      S.vel = reduceMotion.matches || still ? 0 : clamp(S.vel, -0.012, 0.012);
      wake(); return;
    }
    S.vel = 0;
    if (e.type === "pointercancel" || e.target.classList.contains("desk-tag")) return;
    const g = groupAt(e);
    if (g > 0) { setHover(g); draw(); location.href = HREFS[GROUPS[g]]; }
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
  stage.addEventListener("pointerleave", e => { if (e.pointerType === "mouse" && !down) { setHover(-1); stage.classList.remove("pointing"); } });
  stage.addEventListener("click", e => { if (performance.now() - draggedAt < 80) e.preventDefault(); }, true);
  for (const a of document.querySelectorAll(".desk-links a")) {
    const g = G[a.dataset.group];
    a.addEventListener("pointerenter", () => setHover(g));
    a.addEventListener("pointerleave", () => setHover(-1));
    a.addEventListener("focus", () => setHover(g));
    a.addEventListener("blur", () => setHover(-1));
  }

  // the pull cord switches style: lights on is colour (ANSI), lights off is one-bit dither
  function setStyle(m) {
    S.mode = m;
    setLights(m);
    labelCord(); layout(); trace(); draw(); redrawHello(); drawCord(); wake();
  }
  restyle = setStyle;
  function toggleStyle() {
    S.mode = S.mode === "dither" ? "ansi" : "dither";
    setLights(S.mode);
    document.dispatchEvent(new CustomEvent("lightswitch", {detail: {on: S.mode === "ansi"}}));
    const url = new URL(location.href);
    if (url.searchParams.has("mode")) { url.searchParams.delete("mode"); history.replaceState(null, "", url); }
    labelCord(); layout(); trace(); draw(); redrawHello(); drawCord(); wake();
  }
  // ---------- greeting: the pixel font and a waving hand, drawn in whichever style the desk is in ----------
  const hello = document.querySelector(".hello"), helloCv = hello && hello.querySelector(".hello-art");
  const hctx = helloCv && helloCv.getContext("2d");
  const helloOff = document.createElement("canvas"), hoff = helloOff.getContext("2d", {willReadFrequently: true});
  // colours the hand may take in ANSI: ink, paper, a grey and four golds
  const HAND = ["#242a24", "#faf9f6", "#a9ada3", "#6b4a16", "#b9822a", "#e3ae3f", "#f4d585"].map(h => [rgb(h), u32(h)]);
  const nearest = (r, g, b) => {
    let best = 0, bd = Infinity;
    HAND.forEach(([c], i) => { const d = (c[0]-r)**2 + (c[1]-g)**2 + (c[2]-b)**2; if (d < bd) { bd = d; best = i; } });
    return HAND[best][1];
  };
  // a waving hand drawn pixel by pixel, so it looks the same on every device: o outline, s skin, d shade
  const HAND_SPRITE = [
    "......oo........",
    "...ooossooo.....",
    "..ossossosso....",
    "..ossossossooo..",
    "..osdosdosdosdo.",
    "..osdosdosdosdo.",
    "..osdosdosdosdo.",
    "ooosdosdosdosdo.",
    "ossssssssssssdo.",
    "ossssssssssssdo.",
    ".osssssssssssdo.",
    ".osssssssssssdo.",
    "..ossssssssssdo.",
    "...ossssssssdo..",
    "...ossssssssdo..",
    "...ooooooooooo..",
  ];
  const handCv = document.createElement("canvas");
  handCv.width = handCv.height = 16;
  {
    const h = handCv.getContext("2d"), cols = {o: HEX.ink, s: "#f2c14e", d: "#d4962c"};
    HAND_SPRITE.forEach((row, y) => [...row].forEach((ch, x) => { if (cols[ch]) { h.fillStyle = cols[ch]; h.fillRect(x, y, 1, 1); } }));
  }
  // the letters are drawn at the font's native 8px, where each font pixel is one canvas pixel, then doubled
  let textMask = null, textW = 0, textH = 0, fontTries = 0;
  const HELLO_TEXT = hello ? (hello.dataset.text || hello.querySelector(".hello-text").textContent).trim() : "";
  const HAS_HAND = !!hello && hello.hasAttribute("data-wave");
  // Safari can report the pixel font as loaded before canvas text can use it, and a canvas that once drew the fallback
  // can keep drawing it, which garbles the greeting until a reload. So the letters are only drawn once measuring shows
  // the pixel font's own widths, each time on a fresh canvas
  function pixelFontReady() {
    const c = document.createElement("canvas").getContext("2d"), probe = "Hi! I'm 0123 ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const width = f => { c.font = f; return c.measureText(probe).width; };
    const a = width("8px Silkscreen, monospace"), b = width("8px Silkscreen, serif");
    return a === b && (a !== width("8px monospace") || b !== width("8px serif"));
  }
  function buildText() {
    const TEXT = HELLO_TEXT;
    const textCv = document.createElement("canvas"), tctx = textCv.getContext("2d", {willReadFrequently: true});
    tctx.font = "8px Silkscreen";
    const w = Math.ceil(tctx.measureText(TEXT).width) + 2;
    textCv.width = w; textCv.height = 12;
    tctx.font = "8px Silkscreen"; tctx.textBaseline = "alphabetic"; tctx.fillStyle = "#000";
    tctx.fillText(TEXT, 1, 9);
    const d = tctx.getImageData(0, 0, w, 12).data, rows = [];
    for (let y = 0; y < 12; y++) {
      const row = [];
      for (let x = 0; x < w; x++) row.push(d[(y*w + x)*4 + 3] > 110);
      if (row.some(Boolean)) rows.push(row);
    }
    textMask = rows; textW = w; textH = rows.length;
  }
  function drawHello(angle = 0) {
    if (!hctx) return;
    if (!textMask) {
      // not there yet: look again shortly (the font's load event also redraws), for up to about ten seconds
      if (!pixelFontReady()) { if (fontTries++ < 60) setTimeout(() => { if (!textMask) redrawHello(); }, 160); return; }
      buildText();
    }
    // the grid: letters at two pixels per font pixel, then the hand, which turns about its wrist
    const PAD = 4, GAP = 8, F2 = 2, tw = textW * F2, th = textH * F2, gw = PAD + tw + (HAS_HAND ? GAP + 20 : 0) + PAD, gh = 24;
    const ty = Math.round((gh - th) / 2) + 1, ansi = S.mode === "ansi";
    if (helloOff.width !== gw || helloOff.height !== gh) { helloOff.width = gw; helloOff.height = gh; }
    hoff.setTransform(1, 0, 0, 1, 0, 0);
    hoff.clearRect(0, 0, gw, gh);
    hoff.imageSmoothingEnabled = false;
    hoff.translate(PAD + tw + GAP + 11, gh - 7); hoff.rotate(angle);
    if (HAS_HAND) hoff.drawImage(handCv, -11, -13);
    hoff.setTransform(1, 0, 0, 1, 0, 0);
    const src = hoff.getImageData(0, 0, gw, gh).data;
    if (helloCv.width !== gw || helloCv.height !== gh) { helloCv.width = gw; helloCv.height = gh; }
    const out = hctx.createImageData(gw, gh), buf = new Uint32Array(out.data.buffer);
    const letter = (x, y) => { const fx = (x - PAD) >> 1, fy = (y - ty) >> 1; return x >= PAD && y >= ty && fy < textH && fx < textW && textMask[fy][fx]; };
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const k = y*gw + x, a = src[k*4 + 3];
      let c = PAPER32;
      if (letter(x, y)) c = INK32;
      else if (a > 60) {
        const r = src[k*4], g = src[k*4+1], b = src[k*4+2], lum = (0.299*r + 0.587*g + 0.114*b) / 255;
        if (lum < 0.3) c = INK32;
        else if (ansi) c = nearest(r, g, b);
        else c = Math.round(lum * 4) / 4 < BAYER[(y & 7)*8 + (x & 7)] ? INK32 : PAPER32;
      }
      buf[k] = c;
    }
    hctx.putImageData(out, 0, 0);
    // scale up by a whole number of device pixels so every pixel stays square and sharp
    // (the heading's own column, side padding included: on phones the desk runs wider than the text does)
    const dpr = window.devicePixelRatio || 1, room = hello.clientWidth, avail = Math.min(room, 520);
    // the same pixel size on every page, whatever the length of the heading, but never wider than the column
    const scale = Math.max(1, Math.min(Math.floor(avail * dpr / Math.max(gw, 180)), Math.floor(room * dpr / gw))) / dpr;
    helloCv.style.width = gw*scale + "px"; helloCv.style.height = gh*scale + "px";
    hello.style.minHeight = "";
    hello.classList.add("drawn"); markReady();
  }

  // the hand waves all the time, like the old site's: a 3.6s loop, four and a half times faster when hovered or tapped
  const WAVE_KEYS = [0, 14, -8, 12, -6, 0].map(d => d * Math.PI / 180), WAVE_MS = 3600;
  let wavePhase = 0, waveLast = 0, waveRaf = 0, waveDrawn = NaN, excited = false, tapTimer = 0, helloVisible = true;
  const waveAngle = p => {
    const f = p * 5, i = Math.min(4, Math.floor(f)), t = f - i, e = t < 0.5 ? 2*t*t : 1 - 2*(1 - t)*(1 - t);
    return WAVE_KEYS[i] + (WAVE_KEYS[i+1] - WAVE_KEYS[i]) * e;
  };
  function waveTick(t) {
    waveRaf = 0;
    if (!HAS_HAND || !helloVisible || document.hidden || reduceMotion.matches) { waveLast = 0; if (waveDrawn !== 0) { waveDrawn = 0; drawHello(0); } return; }
    const dt = waveLast ? Math.min(100, t - waveLast) : 0; waveLast = t;
    wavePhase = (wavePhase + dt * (excited ? 4.5 : 1) / WAVE_MS) % 1;
    // a 16px hand only changes every degree or so; redraw when it would look different
    const a = waveAngle(wavePhase);
    if (!(Math.abs(a - waveDrawn) < 0.02)) { waveDrawn = a; drawHello(a); }
    waveRaf = requestAnimationFrame(waveTick);
  }
  const startWave = () => { if (!waveRaf) waveRaf = requestAnimationFrame(waveTick); };
  if (hello) {
    hello.addEventListener("pointerenter", e => { if (e.pointerType !== "touch") { excited = true; } });
    hello.addEventListener("pointerleave", () => { excited = false; });
    hello.addEventListener("click", () => { clearTimeout(tapTimer); excited = true; tapTimer = setTimeout(() => { excited = false; }, 1800); });
    new IntersectionObserver(([e]) => { helloVisible = e.isIntersecting; if (helloVisible) startWave(); }).observe(hello);
  }
  document.addEventListener("visibilitychange", startWave);
  reduceMotion.addEventListener("change", startWave);

  // ---------- pull cord: a rope of point masses that swings in from the top right; pull it to switch the lights ----------
  const pull = document.querySelector(".pull");
  let labelCord = () => {}, drawCord = () => {};
  if (pull) {
  const pullCv = pull.querySelector(".pull-art"), knob = pull.querySelector(".pull-knob");
  const pctx = pullCv.getContext("2d");
  const C = {pts: [], n: 14, seg: 0, ext: 0, extV: 0, held: null, dragged: false, clicked: false, hover: false,
             raf: 0, last: 0, acc: 0, calm: 0, P: 2, w: 240, h: 0, mx: 0, my: 0, img: null, buf: null};
  const ROSE_W = 9, ROSE_H = 4, KNOB_W = 6, KNOB_H = 10, PULL_AT = 26, MAX_EXT = 40;
  labelCord = function () {
    knob.setAttribute("aria-pressed", String(S.mode === "ansi"));
  }
  function layoutCord(swingIn) {
    const dpr = window.devicePixelRatio || 1, phone = window.innerWidth < 640;
    C.P = Math.max(1, Math.round(2 * dpr)) / dpr;
    const len = phone ? 40 : 96;
    C.h = len + MAX_EXT + 60;
    pull.style.height = C.h + "px";
    const gw = Math.round(C.w / C.P), gh = Math.round(C.h / C.P);
    pullCv.width = gw; pullCv.height = gh;
    C.img = pctx.createImageData(gw, gh); C.buf = new Uint32Array(C.img.data.buffer);
    // in from the corner, clear of the scrollbar and the page edge
    C.mx = C.w - (phone ? 44 : 96); C.my = ROSE_H * C.P;
    C.seg = len / C.n; C.ext = 0; C.extV = 0;
    // arriving, the cord starts out flat to the right, off the page, and falls in like a pendulum
    C.pts = Array.from({length: C.n + 1}, (_, i) => {
      const x = swingIn ? C.mx + i * C.seg : C.mx, y = swingIn ? C.my : C.my + i * C.seg;
      return {x, y, px: x, py: y, w: i === 0 ? 0 : i === C.n ? 0.35 : 1};
    });
  }
  const GRAV = 1500, STEP = 1 / 120;
  function stepCord() {
    const pts = C.pts, end = pts[C.n];
    // the switch's spring: held, the cord is drawn out as far as the pull; let go, it snaps back
    if (C.held) {
      const want = Math.hypot(C.held.x - C.mx, C.held.y - C.my) - C.n * C.seg;
      C.ext = clamp(want, 0, MAX_EXT); C.extV = 0;
    } else {
      C.extV += (-900 * C.ext - 16 * C.extV) * STEP; C.ext += C.extV * STEP;
    }
    if (C.ext > PULL_AT && !C.clicked) { C.clicked = true; toggleStyle(); }
    if (C.ext < 6 && !C.held) C.clicked = false;
    let moved = 0;
    for (let i = 1; i <= C.n; i++) {
      const p = pts[i];
      if (i === C.n && C.held) { p.px = p.x; p.py = p.y; p.x = C.held.x; p.y = C.held.y; continue; }
      const vx = (p.x - p.px) * 0.992, vy = (p.y - p.py) * 0.992;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy + GRAV * STEP * STEP;
      moved = Math.max(moved, Math.abs(vx) + Math.abs(vy));
    }
    const seg = C.seg + C.ext / C.n;
    for (let it = 0; it < 14; it++) {
      pts[0].x = C.mx; pts[0].y = C.my;
      for (let i = 0; i < C.n; i++) {
        const a = pts[i], b = pts[i+1], wa = a.w, wb = i + 1 === C.n && C.held ? 0 : b.w, ws = wa + wb;
        if (!ws) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - seg) / d;
        a.x += dx * diff * wa / ws; a.y += dy * diff * wa / ws;
        b.x -= dx * diff * wb / ws; b.y -= dy * diff * wb / ws;
      }
    }
    return moved + Math.abs(C.extV) * STEP + Math.abs(C.ext) * 0.05;
  }
  function cordTick(t) {
    C.raf = 0;
    if (document.hidden) { C.last = 0; return; }
    const dt = C.last ? Math.min(0.05, (t - C.last) / 1000) : STEP; C.last = t;
    C.acc += dt;
    let motion = 0;
    while (C.acc >= STEP) { motion = Math.max(motion, stepCord()); C.acc -= STEP; }
    drawCord();
    // sleep once the cord has settled
    C.calm = motion < 0.02 && !C.held ? C.calm + 1 : 0;
    if (C.calm < 30) C.raf = requestAnimationFrame(cordTick); else C.last = 0;
  }
  const wakeCord = () => { C.calm = 0; if (!C.raf) C.raf = requestAnimationFrame(cordTick); };

  drawCord = function () {
    if (!C.buf) return;
    const gw = pullCv.width, gh = pullCv.height, buf = C.buf, P = C.P, ansi = S.mode === "ansi";
    buf.fill(0);
    const put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < gw && y < gh) buf[y*gw + x] = c; };
    const line = (x0, y0, x1, y1, c) => {
      x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      let e = dx + dy;
      for (;;) { put(x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2*e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    };
    const ink = INK32, hot = C.hover || C.held, metal = FAMU[F.laptop], knobFam = FAMU[hot ? F.accent : F.ochre];
    // the cord, from the ceiling rose down through every point
    const pts = C.pts, cordC = ansi ? FAMU[F.ink][2] : ink;
    for (let i = 0; i < C.n; i++) line(pts[i].x / P, pts[i].y / P, pts[i+1].x / P, pts[i+1].y / P, cordC);
    // the ceiling rose: a flat dome screwed to the top edge
    const rx = Math.round(C.mx / P);
    for (let y = 0; y < ROSE_H; y++) for (let x = -ROSE_W; x <= ROSE_W; x++) {
      const edge = y === ROSE_H - 1 || Math.abs(x) === ROSE_W;
      const v = ansi ? (y === 0 ? metal[2] : y === ROSE_H - 1 ? metal[0] : metal[1]) : edge ? ink : (0.75 >= BAYER[(y & 7)*8 + ((x + rx) & 7)] ? PAPER32 : ink);
      put(rx + x, y, edge && ansi ? ink : v);
    }
    // a small bead halfway down, as on a real switch cord
    const mid = pts[C.n >> 1];
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) put(mid.x / P + x, mid.y / P + y, ansi ? metal[1] : ink);
    // the pull: a little bobbin hanging from the end
    const end = pts[C.n], kx = Math.round(end.x / P) - (KNOB_W >> 1), ky = Math.round(end.y / P);
    for (let y = 0; y < KNOB_H; y++) for (let x = 0; x < KNOB_W; x++) {
      const corner = (y === 0 || y === KNOB_H - 1) && (x === 0 || x === KNOB_W - 1);
      if (corner) continue;
      const rim = x === 0 || x === KNOB_W - 1 || y === 0 || y === KNOB_H - 1 || (y === 1 && (x === 0 || x === KNOB_W - 1)) || (y === KNOB_H - 2 && (x === 0 || x === KNOB_W - 1));
      let c;
      if (rim) c = hot && !ansi ? ACCENT32 : ink;
      else if (ansi) c = x === 1 ? knobFam[2] : x === KNOB_W - 2 ? knobFam[0] : knobFam[1];
      else c = (x === 1 ? 0.9 : x === KNOB_W - 2 ? 0.25 : 0.5) >= BAYER[((ky + y) & 7)*8 + ((kx + x) & 7)] ? PAPER32 : hot ? ACCENT32 : ink;
      put(kx + x, ky + y, c);
    }
    pctx.putImageData(C.img, 0, 0);
    knob.style.transform = `translate(${Math.round(end.x - 18)}px,${Math.round(end.y - 6)}px)`;
  }

  // dragging the pull moves the end of the cord; a tap, a click or the keyboard gives it a short tug
  let suppressClick = false;
  knob.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    knob.setPointerCapture(e.pointerId);
    const end = C.pts[C.n], r = pull.getBoundingClientRect();
    C.held = {id: e.pointerId, x: end.x, y: end.y, ox: e.clientX - r.left - end.x, oy: e.clientY - r.top - end.y, sx: e.clientX, sy: e.clientY};
    C.dragged = false;
    wakeCord();
  });
  knob.addEventListener("pointermove", e => {
    if (!C.held || e.pointerId !== C.held.id) return;
    const r = pull.getBoundingClientRect();
    let hx = e.clientX - r.left - C.held.ox, hy = e.clientY - r.top - C.held.oy;
    const dx = hx - C.mx, dy = hy - C.my, d = Math.hypot(dx, dy), reach = C.n * C.seg + MAX_EXT;
    if (d > reach) { hx = C.mx + dx * reach / d; hy = C.my + dy * reach / d; }
    const m = KNOB_W * C.P;
    C.held.x = clamp(hx, m, C.w - m); C.held.y = clamp(hy, C.my, C.h - (KNOB_H + 2) * C.P);
    if (Math.hypot(e.clientX - C.held.sx, e.clientY - C.held.sy) > 4) C.dragged = true;
    wakeCord();
  });
  const letGo = e => {
    if (!C.held || e.pointerId !== C.held.id) return;
    const end = C.pts[C.n];
    end.px = end.x; end.py = end.y;
    C.held = null;
    if (C.dragged) suppressClick = true;
    wakeCord();
  };
  knob.addEventListener("pointerup", letGo);
  knob.addEventListener("pointercancel", letGo);
  knob.addEventListener("click", () => {
    if (suppressClick) { suppressClick = false; return; }
    C.clicked = true;
    toggleStyle();
    if (!reduceMotion.matches) { C.extV = 520; C.pts[C.n].py -= 5; wakeCord(); }
  });
  knob.addEventListener("pointerenter", () => { C.hover = true; drawCord(); });
  knob.addEventListener("pointerleave", () => { C.hover = false; drawCord(); });
  document.addEventListener("visibilitychange", wakeCord);
  let cordWidth = window.innerWidth;
  window.addEventListener("resize", () => {
    if (Math.abs(window.innerWidth - cordWidth) < 1) return;
    cordWidth = window.innerWidth; layoutCord(false); drawCord(); wakeCord();
  });
  labelCord();
  layoutCord(!reduceMotion.matches);
  drawCord();
  setTimeout(wakeCord, 250);
  }

  // hold the greeting's height before its font arrives, so the page doesn't move when it's drawn: short headings are
  // drawn on a grid at least 180 pixels wide, so their height is known up front (the home page fades in instead)
  function reserveHello() {
    if (!hello) return;
    const dpr = window.devicePixelRatio || 1, avail = Math.min(hello.clientWidth, 520);
    hello.style.minHeight = 24 * Math.max(1, Math.floor(avail * dpr / 180)) / dpr + "px";
  }
  // the pixel font may arrive after the first frame; measure the tags again and draw the greeting once it has
  const redrawHello = () => { waveDrawn = NaN; drawHello(waveAngle(wavePhase)); startWave(); };
  if (document.fonts) document.fonts.load("8px Silkscreen").then(() => {
    textMask = null; measureTags(); S.needDraw = true; redrawHello(); wake();
  });
  else redrawHello();

  // ---------- loop: a turn on arrival, a glide after a flick, then only steam and cursor move ----------
  let raf = 0, last = 0, lastSteam = 0, lastBlink = 0, introStart = null, nap = 0;
  const INTRO = -0.9, INTRO_MS = 1800;
  function tick(t) {
    raf = 0; clearTimeout(nap); nap = 0;
    if (!S.visible || document.hidden || !S.buf) { last = 0; return; }
    const dt = last ? Math.min(64, t - last) : 16; last = t;
    const moving = !reduceMotion.matches;
    let busy = false;
    if (moving) {
      if (introStart === null) introStart = t;
      const p = Math.min(1, (t - introStart) / INTRO_MS), intro = INTRO * Math.pow(1 - p, 3);
      if (intro !== S.intro) { S.intro = intro; S.needTrace = true; busy = true; }
      if (S.vel && !down) {
        S.az += S.vel * dt; S.vel *= Math.exp(-dt / 380);
        if (Math.abs(S.vel) < 2e-5) S.vel = 0;
        S.needTrace = true; busy = true;
      }
      if (S.bobAt) {
        // a damped wobble: a quick nod and a slower sway, settling in about two seconds
        const u = Math.max(0, (t - S.bobAt) / 1000), k = Math.exp(-u * 2.2);
        const done = u > 2.4;
        for (const b of BOBS) bob(b, done ? 0 : 0.38 * k * Math.sin(u * 15), done ? 0 : 0.24 * k * Math.sin(u * 10 + 1));
        if (done) S.bobAt = 0;
        S.needTrace = true; busy = true;
      }
      if (S.steam && t - lastSteam > 110) { S.t = t / 1000; S.needDraw = true; lastSteam = t; }
      if (S.cursor && t - lastBlink > 530) { S.blink = !S.blink; S.needDraw = true; lastBlink = t; }
    } else if (S.intro || S.vel) { S.intro = 0; S.vel = 0; S.needTrace = true; }
    const turning = (moving && S.intro !== 0) || S.vel !== 0 || (down !== null && down.moved) || !!S.bobAt;
    if (S.needTrace) { trace(turning && (S.cost ?? 99) > 12); S.needDraw = true; }
    else if (S.rough && !turning) { trace(); S.needDraw = true; }
    if (S.needDraw) draw();
    markReady();
    // while turning, every frame; at rest, only wake for the next wisp of steam or blink of the cursor (a desk with
    // neither sleeps until it's touched), so an idle page leaves the processor alone
    const turningNow = busy || (down !== null && down.moved);
    if (turningNow) raf = requestAnimationFrame(tick);
    else if (moving && (S.steam || S.cursor)) {
      const due = Math.min(S.steam ? lastSteam + 111 - t : Infinity, S.cursor ? lastBlink + 531 - t : Infinity);
      nap = setTimeout(wake, Math.max(16, due));
    }
  }
  function wake() { if (!raf) raf = requestAnimationFrame(tick); }
  function markReady() {
    // the page below is held back until the desk and its heading are both on screen (see desk.css)
    if (!document.body.classList.contains("desk-ready") && S.shown && (!hello || hello.classList.contains("drawn"))) document.body.classList.add("desk-ready");
  }
  // the first picture shouldn't wait on an animation frame: a tab opened in the background (or a page being
  // captured for a preview) may not get one for a while
  function firstDraw() {
    if (!S.buf || !S.needTrace) return;
    trace(); S.needTrace = false; draw(); markReady();
  }
  let lastW = 0;
  new ResizeObserver(() => {
    if (stage.clientWidth === lastW) return;
    lastW = stage.clientWidth; layout(); S.needTrace = true; reserveHello(); redrawHello(); wake(); setTimeout(firstDraw, 120);
  }).observe(stage);
  // the home desk sizes itself to the window's height too; ignore a phone's address bar coming and going
  let lastH = window.innerHeight;
  window.addEventListener("resize", () => {
    if (Math.abs(window.innerHeight - lastH) < 120) return;
    lastH = window.innerHeight; layout(); S.needTrace = true; redrawHello(); wake();
  });
  new IntersectionObserver(([e]) => { S.visible = e.isIntersecting; if (S.visible) wake(); }).observe(stage);
  document.addEventListener("visibilitychange", wake);
  reduceMotion.addEventListener("change", wake);
})();
