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

    // one synthesized sound (no audio files): fill(t, i, n) gives the sample at time t seconds
    function render(ctx, seconds, fill) {
      const n = Math.max(1, Math.floor(ctx.sampleRate * seconds)), buffer = ctx.createBuffer(1, n, ctx.sampleRate), ch = buffer.getChannelData(0);
      for (let i = 0; i < n; i += 1) ch[i] = fill(i / ctx.sampleRate, i, n);
      return buffer;
    }
    const noise = () => Math.random() * 2 - 1;
    const tone = (t, f) => Math.sin(2 * Math.PI * f * t);
    // noise smoothed by a one-pole filter: k near 0 is dull, near 1 is bright
    function filteredNoise(k) { let y = 0; return () => (y += k * (noise() - y)); }

    function makeBuffers(ctx) {
      return {
        // v10's short, quiet click
        click: render(ctx, 0.006, (t, i, n) => (Math.sin(2 * Math.PI * 3400 * (i / n)) * 0.6 + noise() * 0.4) * (1 - i / n) ** 3),
        // the light switch: the chain's rattle, then the switch's two-part snap
        switchOn: normalise(makeSwitch(ctx, 1)),
        switchOff: normalise(makeSwitch(ctx, 0)),
      };
    }
    function normalise(buffer) {
      const ch = buffer.getChannelData(0); let peak = 0;
      for (const v of ch) peak = Math.max(peak, Math.abs(v));
      if (peak > 0) for (let i = 0; i < ch.length; i += 1) ch[i] /= peak;
      return buffer;
    }
    function makeSwitch(ctx, on) {
      const rattle = filteredNoise(0.85), body = filteredNoise(0.3), latch = on ? 0.05 : 0.06;
      const links = [0.004, 0.011, 0.017, 0.022];
      return render(ctx, 0.16, t => {
        let v = 0;
        for (const at of links) if (t >= at) v += rattle() * 0.18 * Math.exp(-(t - at) * 1400);
        if (t >= latch) { const u = t - latch; v += (body() * 0.7 + tone(u, on ? 260 : 200) * 0.6) * Math.exp(-u * 70); }
        if (t >= latch + 0.012) { const u = t - latch - 0.012; v += (tone(u, on ? 2600 : 2100) * 0.5 + rattle() * 0.5) * Math.exp(-u * 380) * 0.8; }
        return v;
      });
    }

    function play(kind, gainValue) {
      try {
        const ctx = audio();
        if (!ctx) return;
        if (!buffers || buffers.rate !== ctx.sampleRate) { buffers = makeBuffers(ctx); buffers.rate = ctx.sampleRate; }
        const source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = buffers[kind];
        gain.gain.value = gainValue;
        source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => { source.disconnect(); gain.disconnect(); };
        source.start();
      } catch (_) { /* floating words still work when audio is unavailable. */ }
    }

    function playClickSound() {
      const now = performance.now();
      if (now - lastClickSound < 80) return;
      lastClickSound = now;
      play("click", 0.08);
    }

    // the pull cord has its own sound, a little different for on and off
    document.addEventListener("lightswitch", event => play(event.detail?.on ? "switchOn" : "switchOff", 0.22));
    // wake the audio on the first touch, so a switch pulled by dragging can still be heard
    document.addEventListener("pointerdown", () => { try { audio(); } catch (_) {} }, {once: true, capture: true});

    // A single click listener covers mouse clicks and completed touch taps,
    // without triggering on touch scrolling or playing twice for one tap.
    document.addEventListener("click", event => {
      if (!clickContainer || event.button !== 0 || event.detail === 0) return;
      // the pull cord plays the switch instead
      if (event.target instanceof Element && event.target.closest(".pull")) return;
      const word = document.createElement("span");
      word.className = "click-animation";
      playClickSound();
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

    const year = document.querySelector("#current-year");
    if (year) year.textContent = new Date().getFullYear();
  });
})();
