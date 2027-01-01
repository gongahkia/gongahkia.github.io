"use strict";
// v11's waving hand, pixel by pixel: black and white until you point at it
(() => {
  const SPRITE = ["......oo........", "...ooossooo.....", "..ossossosso....", "..ossossossooo..", "..osdosdosdosdo.", "..osdosdosdosdo.", "..osdosdosdosdo.", "ooosdosdosdosdo.", "ossssssssssssdo.", "ossssssssssssdo.", ".osssssssssssdo.", ".osssssssssssdo.", "..ossssssssssdo.", "...ossssssssdo..", "...ossssssssdo..", "...ooooooooooo.."];
  const cv = document.querySelector("#hand"), c = cv.getContext("2d"), root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)"), N = cv.width = cv.height = 22, KEYS = [0, 14, -8, 12, -6, 0].map(d => d * Math.PI / 180), at = (x, y) => SPRITE[y]?.[x] || ".";
  let phase = 0, last = 0, raf = 0, hot = false, tap = 0, drawn = "";
  const angle = p => { const f = p * 5, i = Math.min(4, Math.floor(f)), t = f - i; return KEYS[i] + (KEYS[i + 1] - KEYS[i]) * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2); };
  function draw(a) {
    const night = root.dataset.palette === "dark", lit = hot || tap, key = [a.toFixed(2), night, !!lit].join(); if (key === drawn) return; drawn = key; c.clearRect(0, 0, N, N); const cs = Math.cos(a), sn = Math.sin(a), ink = "#242a24", moon = "#e9ebe2", black = "#0e100e";
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i - 11, v = j - 18, x = Math.round(cs * u + sn * v + 8), y = Math.round(-sn * u + cs * v + 13), ch = at(x, y); if (ch === ".") continue; const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => at(x + p, y + q) === "."), odd = (i + j) & 1;
      c.fillStyle = lit ? {o: night && rim ? moon : ink, s: "#f2c14e", d: "#d4962c"}[ch] : night ? ch === "s" || ch === "o" && rim || ch === "d" && odd ? moon : black : ch === "o" || ch === "d" && odd ? ink : "#faf9f6"; c.fillRect(i, j, 1, 1); }
  }
  function tick(t) { raf = 0; if (document.hidden || calm.matches || document.body.classList.contains("in")) { last = 0; return draw(0); } phase = (phase + (last ? Math.min(100, t - last) : 0) * (hot || tap ? 4.5 : 1) / 3600) % 1; last = t; draw(angle(phase)); raf = requestAnimationFrame(tick); }
  const wake = () => { raf ||= requestAnimationFrame(tick); }, h = cv.closest("h1");
  h.addEventListener("pointerenter", e => { hot = e.pointerType !== "touch"; wake(); }); h.addEventListener("pointerleave", () => { hot = false; wake(); }); h.addEventListener("click", () => { clearTimeout(tap); tap = setTimeout(() => { tap = 0; wake(); }, 1800); wake(); });
  document.addEventListener("visibilitychange", wake); calm.addEventListener("change", wake); new MutationObserver(wake).observe(root, {attributeFilter: ["data-palette"]}); new MutationObserver(wake).observe(document.body, {attributeFilter: ["class"]}); wake();
})();
