'use strict';

// Pure WebAudio Helmholtz cavity resonance & surface tension sound engine.
// Zero external audio files. Starts strictly after the first user gesture.

const BrimAudio = (() => {
  let ctx = null;
  let master = null;
  let muted = false;
  let chargeOsc = null;
  let chargeGain = null;
  let tensionOscA = null;
  let tensionOscB = null;
  let tensionGain = null;
  let noiseBuf = null;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.85;
      master.connect(ctx.destination);

      // Reusable soft white noise buffer (0.6s) for delicate water micro-texture
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function setMuted(next) {
    muted = Boolean(next);
    if (master && ctx) {
      master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.03);
    }
    if (muted) stopCharge();
  }

  function isMuted() {
    return muted;
  }

  // Helmholtz cavity resonance frequency rises cleanly as air volume shrinks
  function helmholtzFreq(fillPct, neckResonance) {
    const airFrac = Math.max(0.038, 1 - Math.min(99.8, Math.max(0, fillPct)) / 102.5);
    const base = 225 * (neckResonance || 1.0);
    return Math.min(1820, base / Math.pow(airFrac, 0.48));
  }

  function startCharge() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    stopCharge();
    const now = ac.currentTime;
    chargeOsc = ac.createOscillator();
    chargeGain = ac.createGain();
    chargeOsc.type = 'sine';
    chargeOsc.frequency.setValueAtTime(340, now);
    chargeGain.gain.setValueAtTime(0.0001, now);
    chargeGain.gain.linearRampToValueAtTime(0.04, now + 0.08);
    chargeOsc.connect(chargeGain);
    chargeGain.connect(master);
    chargeOsc.start(now);
  }

  function updateCharge(frac, fillPct) {
    if (!chargeOsc || !ctx || muted) return;
    const now = ctx.currentTime;
    const pitch = 340 + frac * 390 + (fillPct / 100) * 140;
    chargeOsc.frequency.setTargetAtTime(pitch, now, 0.03);
    if (chargeGain) {
      chargeGain.gain.setTargetAtTime(0.025 + frac * 0.04, now, 0.04);
    }
  }

  function stopCharge() {
    if (chargeOsc && ctx) {
      const now = ctx.currentTime;
      const o = chargeOsc;
      const g = chargeGain;
      chargeOsc = null;
      chargeGain = null;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.02);
        o.stop(now + 0.08);
      } catch {}
    }
  }

  function playDrop(fillPct, neckResonance, charge, isDome) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const fH = helmholtzFreq(fillPct, neckResonance);

    // 1. Hollow Helmholtz cavity ping
    const cav = ac.createOscillator();
    const cavG = ac.createGain();
    cav.type = 'sine';
    cav.frequency.setValueAtTime(fH * 0.94, now);
    cav.frequency.exponentialRampToValueAtTime(fH, now + 0.055);
    const vol = isDome ? 0.14 : 0.22 + charge * 0.08;
    cavG.gain.setValueAtTime(0.0001, now);
    cavG.gain.linearRampToValueAtTime(vol, now + 0.012);
    cavG.gain.exponentialRampToValueAtTime(0.0001, now + 0.28 + (1 - fillPct / 120) * 0.22);
    cav.connect(cavG);
    cavG.connect(master);
    cav.start(now);
    cav.stop(now + 0.56);

    // 2. Minnaert bubble chirp ("bloop")
    const bub = ac.createOscillator();
    const bubG = ac.createGain();
    bub.type = 'sine';
    const bFreq = (isDome ? fH * 0.85 : 390 + (1 - charge) * 280);
    bub.frequency.setValueAtTime(bFreq, now);
    bub.frequency.exponentialRampToValueAtTime(bFreq * 1.62, now + 0.068);
    bubG.gain.setValueAtTime(0.0001, now);
    bubG.gain.linearRampToValueAtTime(isDome ? 0.08 : 0.16, now + 0.008);
    bubG.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    bub.connect(bubG);
    bubG.connect(master);
    bub.start(now);
    bub.stop(now + 0.12);

    // 3. Soft filtered water splash (silenced inside 95%+ dome zone for eerie tension!)
    if (!isDome && noiseBuf) {
      const noiseNode = ac.createBufferSource();
      noiseNode.buffer = noiseBuf;
      const filt = ac.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(1100 + fillPct * 12, now);
      filt.Q.value = 1.6;
      const nG = ac.createGain();
      nG.gain.setValueAtTime(0.0001, now);
      nG.gain.linearRampToValueAtTime(0.06 + charge * 0.11, now + 0.01);
      nG.gain.exponentialRampToValueAtTime(0.0001, now + 0.12 + charge * 0.12);
      noiseNode.connect(filt);
      filt.connect(nG);
      nG.connect(master);
      noiseNode.start(now);
      noiseNode.stop(now + 0.30);
    }
  }

  // Liuli glass chime for miraculous trough wave cancellation
  function playCancelChime(combo) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const semis = Math.min(combo, 6) * 2;
    const root = 1046.5 * Math.pow(2, semis / 12); // Bright C6 ascending
    const ratios = [1.0, 2.0, 2.756, 4.02];
    ratios.forEach((r, idx) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(root * r, now);
      const peak = (0.14 / (idx + 1));
      const dec = 1.05 - idx * 0.16;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dec);
      o.connect(g);
      g.connect(master);
      o.start(now);
      o.stop(now + dec + 0.05);
    });
  }

  function playGoldenChord() {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.0001, now + i * 0.055);
      g.gain.linearRampToValueAtTime(0.11 / (1 + i * 0.18), now + i * 0.055 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 1.9);
      o.connect(g);
      g.connect(master);
      o.start(now + i * 0.055);
      o.stop(now + i * 0.055 + 2.0);
    });
  }

  // Deep-water heartbeat + glass tension hum for the 95%+ dome silence zone
  function playHeartbeat(intensity) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const amp = 0.24 + intensity * 0.18;
    [0, 0.22].forEach((offset, idx) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      const base = idx === 0 ? 58 : 49;
      o.frequency.setValueAtTime(base * 1.15, now + offset);
      o.frequency.exponentialRampToValueAtTime(base * 0.72, now + offset + 0.16);
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(idx === 0 ? amp : amp * 0.68, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.22);
      o.connect(g);
      g.connect(master);
      o.start(now + offset);
      o.stop(now + offset + 0.25);
    });
  }

  function updateDomeTension(active, intensity) {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    if (active && !muted) {
      if (!tensionOscA) {
        tensionOscA = ctx.createOscillator();
        tensionOscB = ctx.createOscillator();
        tensionGain = ctx.createGain();
        tensionOscA.type = 'sine';
        tensionOscB.type = 'sine';
        tensionGain.gain.value = 0.0001;
        tensionOscA.connect(tensionGain);
        tensionOscB.connect(tensionGain);
        tensionGain.connect(master);
        tensionOscA.start(now);
        tensionOscB.start(now);
      }
      const f = 1040 + intensity * 220;
      tensionOscA.frequency.setTargetAtTime(f, now, 0.12);
      tensionOscB.frequency.setTargetAtTime(f + 2.8 + intensity * 2.2, now, 0.12);
      tensionGain.gain.setTargetAtTime(0.012 + intensity * 0.022, now, 0.15);
    } else if (tensionGain) {
      tensionGain.gain.setTargetAtTime(0.0001, now, 0.18);
    }
  }

  function playSpill() {
    updateDomeTension(false, 0);
    stopCharge();
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    if (noiseBuf) {
      const noiseNode = ac.createBufferSource();
      noiseNode.buffer = noiseBuf;
      const filt = ac.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(1600, now);
      filt.frequency.exponentialRampToValueAtTime(220, now + 0.58);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
      noiseNode.connect(filt);
      filt.connect(g);
      g.connect(master);
      noiseNode.start(now);
      noiseNode.stop(now + 0.60);
    }

    const thud = ac.createOscillator();
    const tG = ac.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(52, now + 0.34);
    tG.gain.setValueAtTime(0.24, now);
    tG.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    thud.connect(tG);
    tG.connect(master);
    thud.start(now);
    thud.stop(now + 0.42);
  }

  return {
    unlock: ensureContext,
    setMuted,
    isMuted,
    startCharge,
    updateCharge,
    stopCharge,
    playDrop,
    playCancelChime,
    playGoldenChord,
    playHeartbeat,
    updateDomeTension,
    playSpill
  };
})();
