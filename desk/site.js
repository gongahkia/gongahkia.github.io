"use strict";

(() => {
  document.addEventListener("DOMContentLoaded", () => {
    const clickContainer = document.querySelector("#click-container");
    const clickWords = ["click", "clack", "thock", "thonk", "thup", "pop", "whump", "thud", "plip", "clonk", "snap", "tck", "tak", "bonk", "klak", "tik", "tock", "plink", "clunk", "thwack", "bop", "klik", "plonk", "tunk", "pok", "ping", "thwick", "blip", "clop", "klock", "thwump", "tnk"];
    let audioContext;
    let buffers = null;
    let lastClickSound = -Infinity;

    function audio() {
      const AudioConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioConstructor) return null;
      audioContext ||= new AudioConstructor();
      if (audioContext.state === "suspended" || audioContext.state === "interrupted") audioContext.resume().catch(() => {});
      return audioContext;
    }

    // Synthesized sounds, so no audio file needs loading: fill(t, i, n) gives the sample at t seconds.
    function render(ctx, seconds, fill) {
      const n = Math.max(1, Math.floor(ctx.sampleRate * seconds));
      const buffer = ctx.createBuffer(1, n, ctx.sampleRate), channel = buffer.getChannelData(0);
      for (let i = 0; i < n; i += 1) channel[i] = fill(i / ctx.sampleRate, i, n);
      return buffer;
    }
    const noise = () => Math.random() * 2 - 1;
    // Noise smoothed by a one-pole filter: k near 0 is dull, near 1 is bright.
    const filteredNoise = k => { let y = 0; return () => (y += k * (noise() - y)); };
    function normalise(buffer) {
      const channel = buffer.getChannelData(0);
      let peak = 0;
      for (const v of channel) peak = Math.max(peak, Math.abs(v));
      if (peak > 0) for (let i = 0; i < channel.length; i += 1) channel[i] /= peak;
      return buffer;
    }
    // The light switch is a recording of a real pull switch (see loadSwitchSounds). This synthesised
    // "tchk" stands in until it loads, or if it can't. A muted
    // snap and its contact bounce, a short low-mid click from the switch body, and a deep knock
    // from the mechanism. Off is a touch lower than on.
    function makeSwitch(ctx, on) {
      const snap = filteredNoise(0.22), bounceSnap = filteredNoise(0.22), knock = filteredNoise(0.06);
      const scale = on ? 1 : 0.87, body = 480 * scale, low0 = 105 * scale, low1 = 62 * scale, bounce = 0.006;
      let phase = 0;
      return normalise(render(ctx, 0.11, t => {
        let v = snap() * 0.55 * Math.exp(-t * 1800);
        if (t >= bounce) v += bounceSnap() * 0.3 * Math.exp(-(t - bounce) * 2200);
        v += Math.sin(2 * Math.PI * body * t) * 0.55 * Math.exp(-t * 105);
        const f = low1 + (low0 - low1) * Math.exp(-t * 70);
        phase += 2 * Math.PI * f / ctx.sampleRate;
        v += (Math.sin(phase) + knock() * 0.5) * 1.15 * Math.min(1, t * 1500) * Math.exp(-t * 55);
        return v;
      }));
    }
    // Recorded on and off clicks: fetched on the first hover, focus or touch, never with the page.
    const SWITCH_SOUNDS = {switchOn: "/assets/sounds/switch-on.wav", switchOff: "/assets/sounds/switch-off.wav"};
    let recorded = null, recordedLoading = null;
    function loadSwitchSounds() {
      if (recordedLoading) return recordedLoading;
      const ctx = audio();
      if (!ctx || !window.fetch) return Promise.resolve();
      recordedLoading = Promise.all(Object.entries(SWITCH_SOUNDS).map(([kind, url]) =>
        fetch(url)
          .then(response => { if (!response.ok) throw new Error(url); return response.arrayBuffer(); })
          .then(data => new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject)))
          .then(buffer => [kind, buffer])))
        .then(pairs => { recorded = Object.fromEntries(pairs); })
        .catch(() => { /* the synthesised switch stays in use. */ });
      return recordedLoading;
    }
    // Each gain makes the switch exactly as loud as the page click (measured as A-weighted
    // energy, how loud the ear finds a sound this short), so it never startles.
    const SWITCH_GAIN = {switchOn: 0.038, switchOff: 0.028}, STAND_IN_GAIN = 0.049;
    // On a first tap the recording may still be on its way: wait for it briefly, so one pull
    // never plays the stand-in and the next the real thing.
    function playSwitch(on) {
      const kind = on ? "switchOn" : "switchOff";
      if (recorded) return play(kind, SWITCH_GAIN[kind]);
      const fallback = window.setTimeout(() => { if (!recorded) play(kind, STAND_IN_GAIN); }, 160);
      loadSwitchSounds().then(() => {
        if (!recorded) return;
        window.clearTimeout(fallback);
        play(kind, SWITCH_GAIN[kind]);
      });
    }

    function play(kind, gainValue) {
      try {
        const ctx = audio();
        if (!ctx) return;
        if (!buffers || buffers.rate !== ctx.sampleRate) {
          buffers = {
            rate: ctx.sampleRate,
            // v10's short, quiet click.
            click: render(ctx, 0.006, (t, i, n) => (Math.sin(2 * Math.PI * 3400 * (i / n)) * 0.6 + noise() * 0.4) * (1 - i / n) ** 3),
            switchOn: makeSwitch(ctx, true),
            switchOff: makeSwitch(ctx, false),
          };
        }
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = (recorded && recorded[kind]) || buffers[kind];
        gain.gain.value = gainValue;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => { source.disconnect(); gain.disconnect(); };
        source.start();
      } catch (_) { /* everything still works when audio is unavailable. */ }
    }

    function playClickSound() {
      const now = performance.now();
      if (now - lastClickSound < 80) return;
      lastClickSound = now;
      play("click", 0.08);
    }

    // Browsers only start sound inside a press, release, tap or key press, and Safari on phones
    // not on the press itself, so each of those tries to wake the audio until it is awake. This
    // lets a cord pulled by dragging (where no click happens) still be heard.
    const WAKE_ON = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
    const wakeAudio = () => {
      try {
        const ctx = audio();
        if (!ctx) return;
        // An empty sound started inside the gesture is what wakes it on older iPhones.
        const blank = ctx.createBufferSource();
        blank.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        blank.connect(ctx.destination);
        blank.start();
        if (ctx.state === "running") for (const type of WAKE_ON) document.removeEventListener(type, wakeAudio, true);
      } catch (_) { /* no audio on this device. */ }
    };
    for (const type of WAKE_ON) document.addEventListener(type, wakeAudio, true);

    // A single click listener covers mouse clicks and completed touch taps,
    // without triggering on touch scrolling or playing twice for one tap.
    document.addEventListener("click", event => {
      if (!clickContainer || event.button !== 0 || event.detail === 0) return;
      // The pull cord makes its own sound.
      if (event.target.closest?.(".pull,#bell")) return;
      playClickSound();
      const word = document.createElement("span");
      word.className = "click-animation";
      word.textContent = clickWords[Math.floor(Math.random() * clickWords.length)];
      word.style.left = `${event.clientX}px`;
      word.style.top = `${event.clientY}px`;
      word.style.setProperty("--click-drift", `${Math.round((Math.random() - 0.5) * 20)}px`);
      word.style.setProperty("--click-tilt", `${((Math.random() - 0.5) * 10).toFixed(2)}deg`);
      clickContainer.append(word);
      window.setTimeout(() => word.remove(), 1000);
    });

    for (const hand of document.querySelectorAll(".wave-hand")) {
      const glyph = hand.querySelector(".wave-hand-glyph");
      let hovered = false;
      let tapped = false;
      let waveTimer;
      const updateWaveSpeed = () => {
        const excited = hovered || tapped || hand.matches(":focus-visible");
        // Change speed in place so the hand never jumps back to the first frame.
        for (const animation of glyph.getAnimations()) {
          animation.updatePlaybackRate(excited ? 4.5 : 1);
        }
      };
      hand.addEventListener("pointerenter", event => {
        hovered = event.pointerType !== "touch";
        updateWaveSpeed();
      });
      hand.addEventListener("pointerleave", () => { hovered = false; updateWaveSpeed(); });
      hand.addEventListener("focus", updateWaveSpeed);
      hand.addEventListener("blur", updateWaveSpeed);
      hand.addEventListener("click", () => {
        window.clearTimeout(waveTimer);
        tapped = true;
        updateWaveSpeed();
        waveTimer = window.setTimeout(() => { tapped = false; updateWaveSpeed(); }, 1800);
      });
      window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", updateWaveSpeed);
    }

    if (document.body.hasAttribute("data-heading-anchors")) {
      // IDs are generated during the build; settle deep links after fonts load.
      let target;
      try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); }
      catch (_) { /* malformed fragments do not affect the article. */ }
      if (target) document.fonts.ready.then(() => target.scrollIntoView());
    }

    // The pull cord: a rope of point masses hanging from the top right. Pulling it far enough, or
    // tapping, clicking or pressing the pull, switches the lights. The page's look doesn't depend on
    // it: it's added here, over the page, so a page without JavaScript is unchanged.
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const LIGHTS_KEY = "lights";
    const storedLights = () => { try { return localStorage.getItem(LIGHTS_KEY); } catch (_) { return null; } };
    const root = document.documentElement;
    // The script in the page's head has already applied the stored choice, or the system's.
    let lightsOn = root.dataset.lights !== "off";
    const themeColor = document.querySelector('meta[name="theme-color"]');
    const showLights = () => {
      root.dataset.lights = lightsOn ? "on" : "off";
      root.dataset.palette = lightsOn ? "paper" : "dark";
      root.dataset.theme = lightsOn ? "light" : "dark";
      if (themeColor) themeColor.content = lightsOn ? "#faf9f6" : "#171c19";
    };
    showLights();

    const pull = document.createElement("div");
    pull.className = "pull";
    const art = document.createElement("canvas"), pen = art.getContext("2d"), CELL = 2; // v11's pixel cord
    art.className = "pull-art";
    const knob = document.createElement("button");
    knob.className = "pull-knob";
    knob.type = "button";
    knob.setAttribute("aria-label", "Lights");
    const sign = document.createElement("span"); sign.className = "sign"; sign.setAttribute("aria-hidden", "true"); knob.append(sign);
    const say = () => { sign.textContent = lightsOn ? "Turn lights off" : "Turn lights on"; }; say(); // what a pull will do
    pull.append(art, knob);
    document.body.append(pull);

    const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
    const C = {pts: [], n: 14, seg: 0, ext: 0, extV: 0, held: null, dragged: false, clicked: false,
               raf: 0, last: 0, acc: 0, calm: 0, w: 0, h: 0, mx: 0, my: 0, phone: false, grav: 0};
    const PULL_AT = 26, MAX_EXT = 40, GRAV = 1500, STEP = 1 / 120;

    function toggleLights() {
      lightsOn = !lightsOn;
      showLights();
      try { localStorage.setItem(LIGHTS_KEY, lightsOn ? "on" : "off"); } catch (_) { /* private mode. */ }
      knob.setAttribute("aria-pressed", String(lightsOn));
      playSwitch(lightsOn); drawCord(); say();
      document.dispatchEvent(new CustomEvent("lightswitch", {detail: {on: lightsOn}}));
    }

    function layoutCord(swingIn) {
      const phone = window.innerWidth < 640, length = phone ? 44 : 92;
      C.phone = phone;
      // A pendulum's pace depends on its length over gravity: scaling gravity with the length
      // gives the short phone cord the same unhurried swing as the desktop one.
      C.grav = GRAV * length / 92;
      // Wide enough that the cord, stretched as far as it goes, can't swing past the left edge.
      C.w = phone ? 140 : 240;
      C.h = length + MAX_EXT + 60;
      pull.style.width = `${C.w}px`;
      pull.style.height = `${C.h}px`;
      art.width = C.w / CELL; art.height = C.h / CELL;
      // In from the corner, clear of the page edge.
      C.mx = C.w - (phone ? 30 : 72);
      C.my = 8;
      C.seg = length / C.n;
      C.ext = 0;
      C.extV = 0;
      // Arriving, the cord starts out flat to the right and falls in like a pendulum.
      C.pts = Array.from({length: C.n + 1}, (_, i) => {
        const x = swingIn ? C.mx + i * C.seg : C.mx, y = swingIn ? C.my : C.my + i * C.seg;
        return {x, y, px: x, py: y, w: i === 0 ? 0 : i === C.n ? 0.35 : 1};
      });
    }

    function stepCord() {
      const pts = C.pts;
      // The switch's spring: held, the cord is drawn out as far as the pull; let go, it snaps back.
      if (C.held) {
        C.ext = clamp(Math.hypot(C.held.x - C.mx, C.held.y - C.my) - C.n * C.seg, 0, MAX_EXT);
        C.extV = 0;
      } else {
        C.extV += (-900 * C.ext - 16 * C.extV) * STEP;
        C.ext += C.extV * STEP;
      }
      if (C.ext > PULL_AT && !C.clicked) { C.clicked = true; toggleLights(); }
      if (C.ext < 6 && !C.held) C.clicked = false;
      let moved = 0;
      for (let i = 1; i <= C.n; i += 1) {
        const p = pts[i];
        if (i === C.n && C.held) { p.px = p.x; p.py = p.y; p.x = C.held.x; p.y = C.held.y; continue; }
        const vx = (p.x - p.px) * 0.992, vy = (p.y - p.py) * 0.992;
        p.px = p.x; p.py = p.y;
        p.x += vx; p.y += vy + C.grav * STEP * STEP;
        moved = Math.max(moved, Math.abs(vx) + Math.abs(vy));
      }
      const seg = C.seg + C.ext / C.n;
      for (let iteration = 0; iteration < 14; iteration += 1) {
        pts[0].x = C.mx; pts[0].y = C.my;
        for (let i = 0; i < C.n; i += 1) {
          const a = pts[i], b = pts[i + 1], wa = a.w, wb = i + 1 === C.n && C.held ? 0 : b.w, ws = wa + wb;
          if (!ws) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - seg) / d;
          a.x += dx * diff * wa / ws; a.y += dy * diff * wa / ws;
          b.x -= dx * diff * wb / ws; b.y -= dy * diff * wb / ws;
        }
      }
      return moved + Math.abs(C.extV) * STEP + Math.abs(C.ext) * 0.05;
    }

    // alpha blends the last two physics steps by how far the clock is between them, so motion is
    // even whatever the screen's refresh rate, instead of stepping 1 or 2 physics steps a frame.
    function drawCord(alpha = 1) {
      const pts = C.pts.map(p => [(p.px + (p.x - p.px) * alpha) / CELL, (p.py + (p.y - p.py) * alpha) / CELL]), ink = lightsOn ? "#242a24" : "#e9ebe2", fill = lightsOn ? "#faf9f6" : "#0e100e", hot = C.held || pull.classList.contains("lit"), put = (x, y, c) => { pen.fillStyle = c; pen.fillRect(Math.round(x), Math.round(y), 1, 1); };
      pen.clearRect(0, 0, art.width, art.height);
      for (let i = 0; i < C.n; i += 1) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let q = 0; q <= n; q += 1) put(x0 + (x1 - x0) * q / n, y0 + (y1 - y0) * q / n, ink); }
      const rx = Math.round(C.mx / CELL); for (let y = 0; y < 4; y += 1) for (let x = -9; x <= 9; x += 1) put(rx + x, y, y === 3 || Math.abs(x) === 9 || y & 1 && x & 1 ? ink : fill); // the ceiling rose
      const [mx, my] = pts[C.n >> 1]; for (let y = -1; y <= 1; y += 1) for (let x = -1; x <= 1; x += 1) put(mx + x, my + y, ink); // the bead
      const [ex, ey] = pts[C.n], kx = Math.round(ex) - 3, ky = Math.round(ey); // the bobbin, in colour when you reach for it
      for (let y = 0; y < 10; y += 1) for (let x = 0; x < 6; x += 1) { const rim = x === 0 || x === 5 || y === 0 || y === 9; if ((x === 0 || x === 5) && (y === 0 || y === 9)) continue; put(kx + x, ky + y, rim ? ink : hot ? ["", "#caae7e", "#9a7419", "#9a7419", "#5f4d1f"][x] : x === 1 || x < 4 && (x + y) & 1 ? fill : ink); }
      knob.style.transform = `translate(${Math.round(ex * CELL - 22)}px,${Math.round(ey * CELL - 8)}px)`;
    }

    function cordTick(time) {
      C.raf = 0;
      if (document.hidden) { C.last = 0; return; }
      const dt = C.last ? Math.min(0.05, (time - C.last) / 1000) : STEP;
      C.last = time;
      C.acc += dt;
      let motion = 0;
      while (C.acc >= STEP) { motion = Math.max(motion, stepCord()); C.acc -= STEP; }
      drawCord(C.acc / STEP);
      // Sleep once the cord has settled.
      C.calm = motion < 0.02 && !C.held ? C.calm + 1 : 0;
      if (C.calm < 30) C.raf = requestAnimationFrame(cordTick); else C.last = 0;
    }
    const wakeCord = () => { C.calm = 0; if (!C.raf) C.raf = requestAnimationFrame(cordTick); };

    // The swing carries across pages and reloads: leaving saves the cord's motion for this tab, and
    // the next page picks it up and plays on the time it spent loading, as if it never stopped.
    const CORD_KEY = "cord";
    function saveCord() {
      if (reduceMotion.matches || !C.pts.length) return;
      const r = v => Math.round(v * 100) / 100;
      try {
        sessionStorage.setItem(CORD_KEY, JSON.stringify({
          t: Date.now(), phone: C.phone, ext: r(C.ext), extV: r(C.extV), clicked: C.clicked,
          pts: C.pts.map(p => [r(p.x - C.mx), r(p.y - C.my), r(p.px - C.mx), r(p.py - C.my)]),
        }));
      } catch (_) { /* storage off: each page starts the cord afresh. */ }
    }
    function restoreCord() {
      if (reduceMotion.matches) return false;
      let saved = null;
      try { saved = JSON.parse(sessionStorage.getItem(CORD_KEY)); } catch (_) { return false; }
      // The phone and desktop cords differ in length, so only the same kind carries over.
      if (!saved || saved.phone !== C.phone || !Array.isArray(saved.pts) || saved.pts.length !== C.n + 1) return false;
      saved.pts.forEach(([x, y, px, py], i) => Object.assign(C.pts[i], {x: x + C.mx, y: y + C.my, px: px + C.mx, py: py + C.my}));
      C.ext = saved.ext || 0; C.extV = saved.extV || 0; C.clicked = Boolean(saved.clicked);
      C.held = null; C.last = 0; C.acc = 0;
      // Play on through the time between pages (up to a few seconds, by when it has all but settled).
      const steps = Math.round(clamp((Date.now() - saved.t) / 1000, 0, 4) / STEP);
      for (let i = 0; i < steps; i += 1) stepCord();
      return true;
    }
    window.addEventListener("pageswap", saveCord);
    window.addEventListener("pagehide", saveCord);
    document.addEventListener("visibilitychange", () => { if (document.hidden) saveCord(); });

    // Dragging the pull moves the end of the cord; a tap, a click or the keyboard gives it a short tug.
    let suppressClick = false;
    // Fetch the recorded clicks as soon as someone reaches for the cord.
    for (const type of ["pointerenter", "focus", "pointerdown"]) knob.addEventListener(type, loadSwitchSounds);
    knob.addEventListener("pointerdown", event => {
      if (event.button !== 0 || event.ctrlKey) return;
      knob.setPointerCapture(event.pointerId);
      const end = C.pts[C.n], box = pull.getBoundingClientRect();
      C.held = {id: event.pointerId, x: end.x, y: end.y, ox: event.clientX - box.left - end.x,
                oy: event.clientY - box.top - end.y, sx: event.clientX, sy: event.clientY};
      C.dragged = suppressClick = false;
      pull.classList.add("held");
      wakeCord();
    });
    knob.addEventListener("pointermove", event => {
      if (event.pointerType === "mouse" && !pull.classList.contains("lit")) { pull.classList.add("lit"); drawCord(); }
      if (!C.held || event.pointerId !== C.held.id) return;
      const box = pull.getBoundingClientRect();
      let hx = event.clientX - box.left - C.held.ox, hy = event.clientY - box.top - C.held.oy;
      const dx = hx - C.mx, dy = hy - C.my, d = Math.hypot(dx, dy), reach = C.n * C.seg + MAX_EXT;
      if (d > reach) { hx = C.mx + dx * reach / d; hy = C.my + dy * reach / d; }
      C.held.x = clamp(hx, 8, C.w - 8);
      C.held.y = clamp(hy, C.my, C.h - 20);
      if (Math.hypot(event.clientX - C.held.sx, event.clientY - C.held.sy) > 4) C.dragged = true;
      wakeCord();
    });
    const letGo = event => {
      if (!C.held || event.pointerId !== C.held.id) return;
      const end = C.pts[C.n];
      end.px = end.x; end.py = end.y;
      C.held = null;
      pull.classList.remove("held");
      if (C.dragged) suppressClick = true;
      wakeCord();
    };
    knob.addEventListener("pointerleave", () => { pull.classList.remove("lit"); drawCord(); });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) knob.addEventListener(type, letGo);
    for (const type of ["blur", "contextmenu"]) window.addEventListener(type, () => { if (C.held) letGo({pointerId: C.held.id}); pull.classList.remove("lit"); drawCord(); }); // a release we never hear of
    knob.addEventListener("click", event => {
      if (suppressClick && event.detail) { suppressClick = false; return; }
      C.clicked = true;
      toggleLights();
      if (!reduceMotion.matches) { C.extV = 520; C.pts[C.n].py -= 5; wakeCord(); return; }
      // Without the tug's motion, the switch resets straight away.
      C.clicked = false;
    });
    document.addEventListener("visibilitychange", wakeCord);
    let cordWidth = window.innerWidth;
    window.addEventListener("resize", () => {
      if (Math.abs(window.innerWidth - cordWidth) < 1) return;
      cordWidth = window.innerWidth;
      layoutCord(false);
      drawCord();
      wakeCord();
    });
    // A page brought back from the browser's memory shows the lights as they were last left.
    window.addEventListener("pageshow", event => {
      if (!event.persisted) return;
      const stored = storedLights();
      if (stored) { lightsOn = stored !== "off"; showLights(); say(); }
      knob.setAttribute("aria-pressed", String(lightsOn));
      // Back to this page: pick the swing up from the page just left.
      if (restoreCord()) { drawCord(); wakeCord(); }
    });
    knob.setAttribute("aria-pressed", String(lightsOn));
    // The first page of a visit drops the cord in; every page after carries on its swing.
    layoutCord(!reduceMotion.matches);
    if (restoreCord()) { drawCord(); wakeCord(); } else { drawCord(); window.setTimeout(wakeCord, 250); }

    const year = document.querySelector("#current-year");
    if (year) year.textContent = new Date().getFullYear();
  });
})();
