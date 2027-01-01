"use strict";
// the way back: a brass bell hung from the ceiling, opposite the light cord. pull its rope, or press it, and it rings you home
(() => {
  const CELL = 2, SPRITE = ["......ooo......", "......o.o......", ".....ooooo.....", "....osssddo....", "...osssssddo...", "...osssssddo...", "...osssssddo...", "...osssssddo...", "..osssssssddo..", "..osssssssddo..", ".ossssssssdddo.", "osssssssssddddo", "ooooooooooooooo"], PX = 7, CLAP = 14, N = 9, GRAV = 1300, STEP = 1 / 120, FAR = 24, MOST = 38;
  const root = document.documentElement, still = matchMedia("(prefers-reduced-motion: reduce)"), body = document.body, bell = document.createElement("div"), art = document.createElement("canvas"), pen = art.getContext("2d"), knob = document.createElement("button"), sign = document.createElement("span"), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  bell.id = "bell"; knob.type = "button"; sign.className = "sign"; bell.append(art, knob); knob.append(sign); document.querySelector("#panel").before(bell);
  const B = {hot: false, a: 0, v: 0, pts: [], held: null, rang: false, dragged: false, raf: 0, last: 0, acc: 0, calm: 0, mx: 0, seg: 0};
  // ---------- the ring: a struck bell's partials, each dying away at its own pace ----------
  let ac; const waken = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== "running") ac.resume().catch(() => {}); } catch { /* no audio here */ } };
  function ding() { waken(); if (!ac) return; const t = ac.currentTime + 0.01, out = ac.createGain(); out.gain.value = 0.07; out.connect(ac.destination); for (const [f, g, d] of [[1046, 0.6, 1.5], [2093, 1, 1.1], [2510, 0.5, 0.8], [3140, 0.35, 0.5], [4190, 0.3, 0.3], [5650, 0.2, 0.14]]) { const o = ac.createOscillator(), e = ac.createGain(); o.frequency.value = f; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(e).connect(out); o.start(t); o.stop(t + d); } setTimeout(() => out.disconnect(), 1800); }
  const home = () => page() ? location.hash = open : Desk.close();
  function ring() { ding(); if (!still.matches) { B.v += 15; wake(); } home(); }
  // ---------- the bell swings from its bracket, and the rope swings from its clapper ----------
  const top_ = () => [B.mx - Math.sin(B.a) * CLAP * CELL, 8 + Math.cos(B.a) * CLAP * CELL];
  function layout() { const phone = innerWidth < 760, len = phone ? 22 : 50; B.mx = phone ? 36 : 72; B.seg = len / N; art.width = (B.mx * 2 + 40) / CELL; art.height = (len + CLAP * CELL + MOST + 40) / CELL; bell.style.width = art.width * CELL + "px"; bell.style.height = art.height * CELL + "px"; knob.style.left = B.mx - 24 + "px"; knob.style.height = CLAP * CELL + len + 38 + "px"; const [x, y] = top_(); B.pts = Array.from({length: N + 1}, (_, i) => ({x, y: y + i * B.seg, px: x, py: y + i * B.seg})); }
  function step() {
    const lean = B.held ? clamp((B.mx - B.held.x) / 90, -0.35, 0.35) : 0; B.v += (-70 * (B.a - lean) - 2.6 * B.v) * STEP; B.a = clamp(B.a + B.v * STEP, -0.9, 0.9); const [tx, ty] = top_(), p = B.pts; let moved = Math.abs(B.v) * 0.1;
    for (let i = 1; i <= N; i++) { const q = p[i], vx = (q.x - q.px) * 0.988, vy = (q.y - q.py) * 0.988; q.px = q.x; q.py = q.y; if (i === N && B.held) { q.x = B.held.x; q.y = B.held.y; } else { q.x += vx; q.y += vy + GRAV * STEP * STEP; moved = Math.max(moved, Math.abs(vx) + Math.abs(vy)); } }
    const far = B.held ? Math.hypot(B.held.x - tx, B.held.y - ty) - N * B.seg : 0, seg = B.seg + Math.max(0, far) / N;
    for (let n = 0; n < 12; n++) { p[0].x = tx; p[0].y = ty; for (let i = 0; i < N; i++) { const a = p[i], b = p[i + 1], wa = i ? 1 : 0, wb = i + 1 === N && B.held ? 0 : 1, w = wa + wb; if (!w) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, k = (d - seg) / d / w; a.x += dx * k * wa; a.y += dy * k * wa; b.x -= dx * k * wb; b.y -= dy * k * wb; } }
    if (far > FAR && !B.rang) { B.rang = true; ring(); } return moved;
  }
  function draw() {
    const night = root.dataset.palette === "dark", ink = night ? "#e9ebe2" : "#242a24", fill = night ? "#0e100e" : "#faf9f6", hot = B.held || B.hot || knob.matches(":focus-visible"), put = (x, y, c) => { pen.fillStyle = c; pen.fillRect(Math.round(x), Math.round(y), 1, 1); }; pen.clearRect(0, 0, art.width, art.height);
    const p = B.pts.map(q => [q.x / CELL, q.y / CELL]); for (let i = 0; i < N; i++) { const [x0, y0] = p[i], [x1, y1] = p[i + 1], n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let q = 0; q <= n; q++) put(x0 + (x1 - x0) * q / n, y0 + (y1 - y0) * q / n, ink); }
    const [ex, ey] = p[N], kx = Math.round(ex) - 2, ky = Math.round(ey); for (let y = 0; y < 13; y++) for (let x = 0; x < 7; x++) { const end = y === 0 || y === 12, side = x === 0 || x === 6; if (end && (side || x === 1 || x === 5) || side && (y === 1 || y === 11)) continue; const rim = end || side || (y === 1 || y === 11) && (x === 1 || x === 5), red = (x + y + 1) % 6 < 3; put(kx + x - 1, ky + y, rim ? ink : hot ? red ? x > 3 ? "#7a2733" : "#a33b2b" : x > 3 ? "#d8cfb8" : "#f6f2e6" : red ? ink : fill); }   // the grip, striped like a bell ringer's rope
    const cx = Math.round(B.mx / CELL), cs = Math.cos(B.a), sn = Math.sin(B.a); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) put(p[0][0] + x, p[0][1] + y, ink);   // the clapper
    for (let j = -2; j < 18; j++) for (let i = -16; i <= 16; i++) { const c = SPRITE[Math.round(-sn * i + cs * j)]?.[Math.round(cs * i + sn * j) + PX]; if (!c || c === ".") continue; put(cx + i, 4 + j, c === "o" ? ink : hot ? c === "s" ? "#caae7e" : "#9a7419" : c === "s" || (i + j) & 1 ? fill : ink); }
    for (let y = 0; y < 4; y++) for (let x = -7; x <= 7; x++) put(cx + x, y, y === 3 || Math.abs(x) === 7 || y & 1 && x & 1 ? ink : fill);   // its bracket
  }
  function tick(t) { B.raf = 0; if (document.hidden) { B.last = 0; return; } B.acc += B.last ? Math.min(0.05, (t - B.last) / 1000) : STEP; B.last = t; let m = 0; while (B.acc >= STEP) { m = Math.max(m, step()); B.acc -= STEP; } draw(); B.calm = m < 0.02 && !B.held ? B.calm + 1 : 0; if (B.calm < 30) B.raf = requestAnimationFrame(tick); else B.last = 0; }
  const wake = () => { B.calm = 0; B.raf ||= requestAnimationFrame(tick); };
  // ---------- hands ----------
  let skip = false; const spot = e => { const r = bell.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  knob.addEventListener("pointerdown", e => { if (e.button || e.ctrlKey) return; waken(); knob.setPointerCapture(e.pointerId); const [x, y] = spot(e), q = B.pts[N]; B.held = {id: e.pointerId, x: q.x, y: q.y, ox: x - q.x, oy: y - q.y, sx: x, sy: y}; B.rang = B.dragged = skip = false; bell.classList.add("held"); wake(); });
  knob.addEventListener("pointermove", e => { const h = B.held; if (!B.hot && open && e.pointerType === "mouse" && (e.movementX || e.movementY)) glow(true); if (!h && !still.matches && e.pointerType === "mouse") { B.pts[N].px -= clamp(e.movementX, -12, 12) * 0.12; wake(); }   // brushing past sets it swinging
    if (h?.id !== e.pointerId) return; const [x, y] = spot(e), [tx, ty] = top_(); if (Math.hypot(x - h.sx, y - h.sy) > 4) B.dragged = true; const dx = x - h.ox - tx, dy = y - h.oy - ty, d = Math.hypot(dx, dy) || 1, k = Math.min(1, (N * B.seg + MOST) / d); h.x = tx + dx * k; h.y = Math.max(ty, ty + dy * k); wake(); });
  const drop = () => { if (!B.held) return; B.held = null; bell.classList.remove("held"); skip = B.dragged; wake(); }; knob.addEventListener("pointerup", e => { if (B.held?.id === e.pointerId) { waken(); drop(); } });
  const glow = on => { B.hot = on; bell.classList.toggle("lit", on); draw(); }, rest = () => { drop(); glow(false); };   // lit only by a pointer that moves over it: :hover can outlive the visit
  for (const type of ["pointercancel", "lostpointercapture", "contextmenu"]) knob.addEventListener(type, drop); knob.addEventListener("pointerleave", () => glow(false)); for (const type of ["deskgo", "hashchange", "blur", "pagehide"]) addEventListener(type, rest);
  knob.addEventListener("click", e => { if (skip && e.detail) { skip = false; return; } ring(); });
  for (const type of ["focus", "blur"]) knob.addEventListener(type, () => draw());
  // ---------- it comes down when you leave the desk, and goes back up once you are home ----------
  function update() { if (!open) return; const text = page() ? `Back to ${PANELS[open][0].toLowerCase()}` : "Back to the desk"; sign.textContent = text; }
  addEventListener("deskgo", e => { if (!e.detail) knob.blur(); update(); if (e.detail && !still.matches) { B.v += 3; wake(); } }); addEventListener("hashchange", update); let wide = innerWidth; addEventListener("resize", () => { if (innerWidth === wide) return; wide = innerWidth; layout(); draw(); }); new MutationObserver(draw).observe(root, {attributeFilter: ["data-palette"]}); document.addEventListener("visibilitychange", wake);
  layout(); update(); draw();
})();
