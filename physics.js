'use strict';

// Pure deterministic physics, geometry, daily seed, and relay codec for BRIM.
// Runs identically in browsers and Node.js unit tests.

const BRIM_VESSELS = {
  narrow: {
    id: 'narrow',
    labelKey: 'vesselNarrow',
    tiltRad: 0,
    baseFill: 46,
    neckResonance: 1.38,
    rimHalfW: 0.145,
    domeScale: 1.0,
    // halfWidth(u) for u in [0, 1] (0 = inner floor, 1 = glass rim)
    profile(u) {
      if (u < 0.14) return 0.28 + Math.sin((u / 0.14) * Math.PI * 0.5) * 0.11;
      if (u < 0.50) return 0.39 - Math.pow((u - 0.14) / 0.36, 1.35) * 0.245;
      return 0.145 + Math.sin((u - 0.50) * Math.PI * 2) * 0.004;
    }
  },
  wine: {
    id: 'wine',
    labelKey: 'vesselWine',
    tiltRad: 0,
    baseFill: 44,
    neckResonance: 0.92,
    rimHalfW: 0.295,
    domeScale: 1.15,
    profile(u) {
      // Wide tulip bowl resting atop a rendered slender stem
      const t = Math.max(0, Math.min(1, u));
      return 0.095 + Math.sin(Math.pow(t, 0.58) * Math.PI * 0.78) * 0.295
        - Math.pow(t, 2.6) * 0.085;
    }
  },
  tube: {
    id: 'tube',
    labelKey: 'vesselTube',
    tiltRad: 0.24,
    baseFill: 48,
    neckResonance: 1.56,
    rimHalfW: 0.165,
    domeScale: 0.94,
    profile(u) {
      if (u < 0.15) return Math.sqrt(Math.max(0.02, 1 - Math.pow(1 - u / 0.15, 2))) * 0.165;
      return 0.165;
    }
  },
  beaker: {
    id: 'beaker',
    labelKey: 'vesselBeaker',
    tiltRad: 0,
    baseFill: 50,
    neckResonance: 1.0,
    rimHalfW: 0.30,
    domeScale: 1.05,
    profile(u) {
      if (u < 0.06) return 0.275 + (u / 0.06) * 0.025;
      if (u > 0.94) return 0.30 + ((u - 0.94) / 0.06) * 0.018;
      return 0.30;
    }
  }
};

const BRIM_ORDER = ['narrow', 'wine', 'tube', 'beaker'];
const BRIM_NODES = 25;
const BRIM_CENTER = 12;
const BRIM_DOME_THRESHOLD = 95.0;
const BRIM_GOLD_TARGET = 99.8;
const BRIM_MAX_FILL = 99.85;
const BRIM_RELAY_MIN = 80.0;

function brimClamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function brimHashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function brimMulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function brimTodayISO(dateObj) {
  const d = dateObj || new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

function buildDailyVessel(dateISO) {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateISO || '') ? dateISO : brimTodayISO();
  const rng = brimMulberry32(brimHashString('brim-daily:' + safeDate));
  const style = Math.floor(rng() * 3); // 0: amphora, 1: hourglass, 2: tilted flask
  const tilt = style === 2 ? (rng() < 0.5 ? -1 : 1) * (0.14 + rng() * 0.14) : 0;
  const bulge = 0.24 + rng() * 0.14;
  const waist = 0.11 + rng() * 0.09;
  const waistAt = 0.56 + rng() * 0.18;
  const rim = style === 0 ? 0.14 + rng() * 0.10 : style === 1 ? 0.22 + rng() * 0.09 : 0.15 + rng() * 0.08;
  const base = 0.18 + rng() * 0.10;
  const baseFill = Math.round(44 + rng() * 10);

  return {
    id: 'daily',
    date: safeDate,
    labelKey: 'vesselDaily',
    tiltRad: tilt,
    baseFill,
    neckResonance: brimClamp(0.29 / rim, 0.85, 1.65),
    rimHalfW: rim,
    domeScale: brimClamp(0.95 + (rim - 0.16) * 0.9, 0.9, 1.2),
    profile(u) {
      const t = brimClamp(u, 0, 1);
      if (style === 0) {
        // Sculpted amphora: wide belly tapering into curved lip
        const belly = Math.sin(t * Math.PI) * (bulge - base * 0.45);
        return brimClamp(base * (1 - t) + rim * t + belly * Math.sin(t * Math.PI * 0.9), 0.11, 0.40);
      }
      if (style === 1) {
        // Pinched laboratory hourglass
        const pinch = Math.exp(-Math.pow((t - waistAt) / 0.22, 2));
        const body = base * (1 - t) + rim * t + 0.09 * Math.sin(t * Math.PI * 0.85);
        return brimClamp(body * (1 - pinch) + waist * pinch, 0.10, 0.39);
      }
      // Asymmetric conical reagent flask
      const cone = t < 0.15 ? 0.24 + (t / 0.15) * 0.07 : 0.31 - ((t - 0.15) / 0.85) * (0.31 - rim);
      const flare = t > 0.88 ? ((t - 0.88) / 0.12) * 0.03 : 0;
      return brimClamp(cone + flare, 0.12, 0.38);
    }
  };
}

function getVessel(id, dailyDate) {
  if (id === 'daily') return buildDailyVessel(dailyDate || brimTodayISO());
  return BRIM_VESSELS[id] || BRIM_VESSELS.narrow;
}

// Compute exact volume lookup table (proportional to cross-sectional width)
// Fill 0% -> 95% maps linearly to total interior area [0, totalArea].
function buildVolumeTable(vessel, samples = 200) {
  const cum = new Float64Array(samples + 1);
  let total = 0;
  for (let i = 1; i <= samples; i++) {
    const u0 = (i - 1) / samples;
    const u1 = i / samples;
    const w0 = vessel.profile(u0) * 2;
    const w1 = vessel.profile(u1) * 2;
    // Slight cylindrical weighting blends 2D cross-section and 3D rotational intuition
    total += 0.5 * (w0 + w1) * (u1 - u0);
    cum[i] = total;
  }
  return { cum, total, samples };
}

function fillPctToHeightU(vessel, table, fillPct) {
  if (fillPct <= 0) return 0;
  if (fillPct >= BRIM_DOME_THRESHOLD) return 1.0;
  const frac = fillPct / BRIM_DOME_THRESHOLD;
  const target = frac * table.total;
  let lo = 0;
  let hi = table.samples;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (table.cum[mid] < target) lo = mid;
    else hi = mid;
  }
  const v0 = table.cum[lo];
  const v1 = table.cum[hi];
  const t = v1 > v0 ? (target - v0) / (v1 - v0) : 0;
  return (lo + t) / table.samples;
}

function heightUToFillPct(table, u) {
  const clamped = brimClamp(u, 0, 1);
  const pos = clamped * table.samples;
  const lo = Math.min(table.samples - 1, Math.floor(pos));
  const frac = pos - lo;
  const vol = table.cum[lo] + (table.cum[lo + 1] - table.cum[lo]) * frac;
  return (vol / table.total) * BRIM_DOME_THRESHOLD;
}

// Compute dome bulge height in normalized vessel-height units when fillPct > 95%
function computeDomeHeight(vessel, fillPct) {
  if (fillPct <= BRIM_DOME_THRESHOLD) return 0;
  const over = brimClamp((fillPct - BRIM_DOME_THRESHOLD) / (BRIM_GOLD_TARGET - BRIM_DOME_THRESHOLD), 0, 1.08);
  // Subtle non-linear meniscus swelling: rises prominently so the rainbow arch pops visually
  return Math.pow(over, 0.85) * 0.095 * (vessel.domeScale || 1.0);
}

// Charge fraction [0..1] -> droplet radius & fill volume delta (in fill percentage units!)
function dropMetricsFromCharge(charge, vessel) {
  const c = brimClamp(charge, 0, 1);
  const eased = Math.pow(c, 1.55);
  // Narrow vessels respond slightly more per drop volume to keep tension crisp
  const neckScale = vessel ? brimClamp(0.22 / vessel.rimHalfW, 0.85, 1.25) : 1.0;
  const fillDelta = (0.24 + eased * 11.9) * neckScale;
  const radius = 0.015 + Math.pow(c, 1.1) * 0.048;
  return { fillDelta, radius, charge: c };
}

// Score calculation for a single successfully landed drop
function computeDropScore(prevFill, newFill, dropDelta, waveType, combo) {
  const base = Math.max(10, Math.round(dropDelta * 14));
  let tensionMult = 1.0;
  if (newFill >= BRIM_DOME_THRESHOLD) {
    tensionMult = Math.pow(2.4, newFill - 94.0);
  } else if (newFill >= BRIM_RELAY_MIN) {
    tensionMult = 1.0 + ((newFill - BRIM_RELAY_MIN) / 15.0) * 2.5;
  }
  let waveMult = 1.0;
  if (waveType === 'cancel') waveMult = 1.6 + Math.min(combo, 6) * 0.45;
  else if (waveType === 'gold') waveMult = 4.0;
  else if (waveType === 'calm' && prevFill >= 90) waveMult = 1.35;
  return Math.round(base * tensionMult * waveMult);
}

// URL Relay Codec: compact, strict, privacy-safe (no personal info)
function encodeRelayPayload(data) {
  const vesselId = BRIM_VESSELS[data.vesselId] || data.vesselId === 'daily' ? data.vesselId : 'narrow';
  const fillTenths = Math.round(brimClamp(data.fillPct, BRIM_RELAY_MIN, 99.6) * 10);
  const chain = Math.max(1, Math.min(9999, Math.round(data.chain || 1)));
  const score = Math.max(0, Math.min(99999999, Math.round(data.score || 0)));
  const datePart = vesselId === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(data.dailyDate || '') ? data.dailyDate : '';
  const raw = ['1', vesselId, fillTenths, chain, score, datePart].join('|');
  // URL-safe base64 without padding
  if (typeof btoa === 'function') {
    return btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }
  return Buffer.from(raw, 'utf8').toString('base64url');
}

function decodeRelayPayload(token) {
  if (typeof token !== 'string' || !token || token.length > 160) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    let raw;
    if (typeof atob === 'function') {
      const padded = token.replaceAll('-', '+').replaceAll('_', '/') + '==='.slice((token.length + 3) % 4);
      raw = atob(padded);
    } else {
      raw = Buffer.from(token, 'base64url').toString('utf8');
    }
    const parts = raw.split('|');
    if (parts.length < 5 || parts[0] !== '1') return null;
    const vesselId = parts[1];
    if (!BRIM_VESSELS[vesselId] && vesselId !== 'daily') return null;
    const fillTenths = Number(parts[2]);
    const chain = Number(parts[3]);
    const score = Number(parts[4]);
    const dailyDate = parts[5] || '';
    if (!Number.isInteger(fillTenths) || fillTenths < 800 || fillTenths > 996) return null;
    if (!Number.isInteger(chain) || chain < 1 || chain > 9999) return null;
    if (!Number.isInteger(score) || score < 0 || score > 99999999) return null;
    if (vesselId === 'daily' && !/^\d{4}-\d{2}-\d{2}$/.test(dailyDate)) return null;
    return {
      vesselId,
      fillPct: fillTenths / 10,
      chain,
      score,
      dailyDate: vesselId === 'daily' ? dailyDate : ''
    };
  } catch {
    return null;
  }
}

function parseRelayHash(hashStr) {
  if (typeof hashStr !== 'string') return null;
  const match = /^#?b=([A-Za-z0-9_-]+)$/.exec(hashStr.trim());
  if (!match) return null;
  return decodeRelayPayload(match[1]);
}

function createBrimState(opts = {}) {
  const mode = opts.mode === 'daily' ? 'daily' : 'endless';
  const dailyDate = opts.dailyDate || brimTodayISO();
  const vesselId = mode === 'daily' ? 'daily' : (opts.vesselId || 'narrow');
  const vessel = getVessel(vesselId, dailyDate);
  const table = buildVolumeTable(vessel);
  const isRelay = Boolean(opts.relay);
  const startFill = isRelay ? brimClamp(opts.relay.fillPct, BRIM_RELAY_MIN, 99.6) : vessel.baseFill;

  const h = new Float64Array(BRIM_NODES);
  const v = new Float64Array(BRIM_NODES);
  // Subtle opening calm wave so the liquid feels alive right away
  if (!isRelay) {
    for (let i = 1; i < BRIM_NODES - 1; i++) {
      h[i] = Math.sin((i / (BRIM_NODES - 1)) * Math.PI) * 0.004;
    }
  } else {
    // Incoming relay cup carries gentle lingering tension sway
    for (let i = 1; i < BRIM_NODES - 1; i++) {
      h[i] = Math.sin((i / (BRIM_NODES - 1)) * Math.PI * 2) * 0.007;
    }
  }

  return {
    mode,
    dailyDate,
    vesselIndex: Math.max(0, BRIM_ORDER.indexOf(vesselId)),
    vessel,
    table,
    phase: 'play', // 'play' | 'gameover' | 'cleared'
    fillPct: startFill,
    displayFillPct: startFill,
    peakFillPct: startFill,
    goldReached: startFill >= BRIM_GOLD_TARGET - 0.05,
    score: isRelay ? opts.relay.score : 0,
    cupScore: 0,
    drops: 0,
    cancels: 0,
    combo: 0,
    waveEvents: [],
    isRelay,
    incomingChain: isRelay ? opts.relay.chain : 0,
    dropsSinceRelay: 0,
    // Active drop state
    charging: false,
    chargeTime: 0,
    charge: 0,
    fallingDrop: null, // { y: normalized height above bottom (1.26 -> surface), vy, fillDelta, radius }
    // Surface simulation arrays (normalized height units)
    h,
    v,
    ambientPhase: 0,
    heartbeatPhase: 0,
    // Visual cues & timers
    cancelFlash: 0,
    goldFlash: 0,
    peakFlash: 0,
    spillTimer: 0,
    spillReason: '', // 'volume' | 'peak' | 'rim'
    floatingText: null, // { key, mult, age, dur }
    particles: [],
    // Fixed timestep accumulator
    accum: 0,
    totalTime: 0,
    cupsCleared: opts.cupsCleared || 0
  };
}

function brimSurfaceWaveEnergy(state) {
  let maxAbs = 0;
  for (let i = 1; i < BRIM_NODES - 1; i++) {
    const a = Math.abs(state.h[i]);
    if (a > maxAbs) maxAbs = a;
  }
  return maxAbs;
}

function brimCriticalMargin(fillPct) {
  if (fillPct < BRIM_DOME_THRESHOLD) {
    return 0.095;
  }
  // Margin shrinks smoothly from 0.062 at 95% down to 0.017 at 99.8%
  const t = brimClamp((fillPct - BRIM_DOME_THRESHOLD) / (BRIM_GOLD_TARGET - BRIM_DOME_THRESHOLD), 0, 1);
  return 0.062 - t * 0.045;
}

function startDropCharge(state) {
  if (state.phase !== 'play' || state.fallingDrop || state.charging) return false;
  state.charging = true;
  state.chargeTime = 0;
  state.charge = 0.02;
  return true;
}

function releaseDropCharge(state) {
  if (!state.charging || state.phase !== 'play' || state.fallingDrop) return null;
  state.charging = false;
  const metrics = dropMetricsFromCharge(state.charge, state.vessel);
  // Start right beneath pipette tip above the vessel rim
  const startY = 1.27;
  state.fallingDrop = {
    y: startY,
    vy: 0.25,
    fillDelta: metrics.fillDelta,
    radius: metrics.radius,
    charge: metrics.charge
  };
  return state.fallingDrop;
}

function cancelDropCharge(state) {
  state.charging = false;
  state.chargeTime = 0;
  state.charge = 0;
}

function spawnSplashParticles(state, count, power, spillMode) {
  const levelU = fillPctToHeightU(state.vessel, state.table, state.fillPct);
  const rimW = state.vessel.rimHalfW;
  const domeH = computeDomeHeight(state.vessel, state.fillPct);
  const baseY = levelU + domeH;

  for (let i = 0; i < count; i++) {
    if (state.particles.length >= 90) state.particles.shift();
    if (spillMode) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = 0.72 + ((i * 37) % 100) / 260;
      state.particles.push({
        x: side * rimW * (0.85 + ((i * 17) % 10) * 0.025),
        y: 1.0 + domeH * 0.35,
        vx: side * (0.14 + spread * 0.28 * power),
        vy: (0.04 + ((i * 23) % 100) / 250) * power,
        r: 0.008 + ((i * 13) % 10) * 0.0014,
        life: 0,
        maxLife: 1.15 + ((i * 11) % 10) * 0.07,
        spill: true
      });
    } else {
      const dir = (i / Math.max(1, count - 1) - 0.5) * 2;
      state.particles.push({
        x: dir * rimW * 0.14,
        y: baseY,
        vx: dir * (0.09 + power * 0.16),
        vy: 0.16 + power * 0.36 + (Math.abs(dir) * 0.05),
        r: 0.006 + (power * 0.006),
        life: 0,
        maxLife: 0.42 + power * 0.26,
        spill: false
      });
    }
  }
}

function triggerSpill(state, reason) {
  state.phase = 'gameover';
  state.spillReason = reason;
  state.spillTimer = 0.01;
  state.charging = false;
  state.fallingDrop = null;
  state.combo = 0;
  state.waveEvents.push('spill');
  // Dramatic crest impulse then cascade
  for (let i = 1; i < BRIM_NODES - 1; i++) {
    const s = Math.sin((i / (BRIM_NODES - 1)) * Math.PI);
    state.v[i] += s * 0.52;
  }
  spawnSplashParticles(state, 36, 1.35, true);
}

function resolveDropImpact(state, drop) {
  const prevFill = state.fillPct;
  const centerH = (state.h[BRIM_CENTER - 1] + state.h[BRIM_CENTER] * 2 + state.h[BRIM_CENTER + 1]) * 0.25;
  const waveAmp = brimSurfaceWaveEnergy(state);

  const nextFill = prevFill + drop.fillDelta;
  const isTrough = waveAmp >= 0.0075 && centerH <= -waveAmp * 0.20;
  const isPeak = waveAmp >= 0.0085 && centerH >= waveAmp * 0.26;

  let outcome = 'calm';
  let cancelQuality = 0;

  // 1. Evaluate physical wave interaction BEFORE deciding spill
  if (isTrough) {
    outcome = 'cancel';
    // Better size match to trough depth gives stronger mirror-flat cancellation
    const idealDelta = brimClamp(waveAmp * 165, 1.5, 10.5);
    const mismatch = Math.abs(drop.fillDelta - idealDelta) / 10.0;
    cancelQuality = brimClamp(1.0 - mismatch * 0.55, 0.45, 1.0);
    const retain = 1.0 - 0.78 * cancelQuality;
    for (let i = 1; i < BRIM_NODES - 1; i++) {
      state.h[i] *= retain;
      state.v[i] *= retain * 0.6;
    }
    // Slight restorative upward push strictly filling the trough
    state.v[BRIM_CENTER] += -centerH * 1.4;
    state.combo += 1;
    state.cancels += 1;
    state.cancelFlash = 1.0;
    state.floatingText = { key: 'floatCancel', mult: state.combo, age: 0, dur: 1.05 };
    spawnSplashParticles(state, 6, 0.35, false);
  } else if (isPeak) {
    state.combo = 0;
    const impulse = (0.16 + drop.charge * 0.52) * (1 + waveAmp * 4);
    state.v[BRIM_CENTER] -= impulse * 0.75;
    // Outward crest amplification creates authentic peak splash!
    for (let i = 1; i < BRIM_NODES - 1; i++) {
      const dist = Math.abs(i - BRIM_CENTER);
      if (dist >= 2 && dist <= 7) {
        state.v[i] += impulse * (0.48 - dist * 0.04);
      }
    }
    state.peakFlash = 0.85;
    outcome = 'peak';
    spawnSplashParticles(state, Math.round(10 + drop.charge * 12), 0.7 + drop.charge * 0.6, false);
  } else {
    // Calm / neutral landing
    const impulse = 0.19 + drop.charge * 0.44;
    state.v[BRIM_CENTER] -= impulse;
    state.v[BRIM_CENTER - 1] -= impulse * 0.72;
    state.v[BRIM_CENTER + 1] -= impulse * 0.72;
    state.v[BRIM_CENTER - 2] -= impulse * 0.35;
    state.v[BRIM_CENTER + 2] -= impulse * 0.35;
    spawnSplashParticles(state, Math.round(6 + drop.charge * 8), 0.4 + drop.charge * 0.45, false);
  }

  state.drops += 1;
  state.dropsSinceRelay += 1;

  // 2. Check catastrophic surface-tension rupture conditions
  const rawExceedsMax = nextFill > BRIM_MAX_FILL;
  const peakSplashOverRim = isPeak && drop.charge >= 0.42 && nextFill >= 74 &&
    (nextFill + drop.charge * 19) > 99.6;
  const domeSurgeOver = nextFill >= BRIM_DOME_THRESHOLD && outcome !== 'cancel' &&
    (centerH > brimCriticalMargin(nextFill) || (isPeak && drop.charge > 0.36 && nextFill > 97.4));

  if (rawExceedsMax) {
    state.fillPct = Math.min(nextFill, 103);
    state.displayFillPct = 100.0;
    triggerSpill(state, 'volume');
    return { outcome: 'spill', reason: 'volume', fillPct: state.fillPct, scoreGain: 0, prevFill };
  }
  if (peakSplashOverRim) {
    state.fillPct = nextFill;
    triggerSpill(state, 'peak');
    return { outcome: 'spill', reason: 'peak', fillPct: state.fillPct, scoreGain: 0, prevFill };
  }
  if (domeSurgeOver) {
    state.fillPct = nextFill;
    triggerSpill(state, 'rim');
    return { outcome: 'spill', reason: 'rim', fillPct: state.fillPct, scoreGain: 0, prevFill };
  }

  // 3. Snap clean golden ceiling (99.74–99.85 -> 99.8% Golden Dome!)
  state.fillPct = nextFill >= 99.74 ? BRIM_GOLD_TARGET : nextFill;
  if (state.fillPct > state.peakFillPct) state.peakFillPct = state.fillPct;

  let hitGold = false;
  if (state.fillPct >= BRIM_GOLD_TARGET - 0.04 && !state.goldReached) {
    state.goldReached = true;
    hitGold = true;
    state.phase = 'cleared';
    state.cupsCleared = (state.cupsCleared || 0) + 1;
    state.charging = false;
    state.fallingDrop = null;
    state.goldFlash = 1.0;
    state.floatingText = { key: 'floatGold', mult: 0, age: 0, dur: 1.8 };
    // Calm lingering ripples smoothly into a mirror-still golden dome
    for (let i = 1; i < BRIM_NODES - 1; i++) {
      state.h[i] *= 0.25;
      state.v[i] *= 0.2;
    }
    outcome = 'gold';
  } else if (state.fillPct >= BRIM_DOME_THRESHOLD && prevFill < BRIM_DOME_THRESHOLD) {
    state.floatingText = { key: 'floatDome', mult: 0, age: 0, dur: 1.25 };
    state.waveEvents.push('dome');
  }

  if (outcome === 'gold') state.waveEvents.push('gold');
  else if (outcome === 'cancel') state.waveEvents.push('cancel');
  else if (outcome === 'peak') state.waveEvents.push('peak');
  else state.waveEvents.push('calm');

  const scoreGain = computeDropScore(prevFill, state.fillPct, drop.fillDelta, outcome, state.combo);
  state.score += scoreGain;
  state.cupScore += scoreGain;

  return {
    outcome,
    hitGold,
    cancelQuality,
    dropCharge: drop.charge,
    prevFill,
    fillPct: state.fillPct,
    scoreGain,
    combo: state.combo
  };
}

function stepPhysicsFixed(state, dt, onEvent) {
  state.totalTime += dt;
  state.ambientPhase += dt;

  // Smooth display fill interpolation
  const fillTarget = state.phase === 'gameover' ? Math.max(state.fillPct, 96) : state.fillPct;
  state.displayFillPct += (fillTarget - state.displayFillPct) * Math.min(1, dt * 14);

  // Decay visual flashes
  if (state.cancelFlash > 0) state.cancelFlash = Math.max(0, state.cancelFlash - dt * 1.45);
  if (state.goldFlash > 0) state.goldFlash = Math.max(0, state.goldFlash - dt * 0.8);
  if (state.peakFlash > 0) state.peakFlash = Math.max(0, state.peakFlash - dt * 1.9);
  if (state.spillTimer > 0) state.spillTimer += dt;
  if (state.floatingText) {
    state.floatingText.age += dt;
    if (state.floatingText.age >= state.floatingText.dur) state.floatingText = null;
  }

  // Heartbeat phase accelerates in golden dome zone (95% -> 99.8%)
  if (state.fillPct >= BRIM_DOME_THRESHOLD && state.phase === 'play') {
    const t = brimClamp((state.fillPct - BRIM_DOME_THRESHOLD) / (BRIM_GOLD_TARGET - BRIM_DOME_THRESHOLD), 0, 1);
    const freq = 0.98 + t * 0.48; // ~59 to ~88 bpm
    const prevBeat = Math.floor(state.heartbeatPhase);
    state.heartbeatPhase += dt * freq;
    if (Math.floor(state.heartbeatPhase) > prevBeat && onEvent) {
      onEvent({ type: 'heartbeat', intensity: t });
    }
  }

  // Charge timer (nonlinear ease over 1.45s)
  if (state.charging && state.phase === 'play') {
    state.chargeTime = Math.min(1.45, state.chargeTime + dt);
    state.charge = brimClamp(state.chargeTime / 1.45, 0.02, 1.0);
  }

  // Falling drop kinematics
  if (state.fallingDrop && state.phase === 'play') {
    const d = state.fallingDrop;
    d.vy += 3.15 * dt; // Gravity
    d.y -= d.vy * dt;
    const levelU = fillPctToHeightU(state.vessel, state.table, state.fillPct);
    const domeH = computeDomeHeight(state.vessel, state.fillPct);
    const surfaceY = levelU + domeH + state.h[BRIM_CENTER];
    if (d.y <= surfaceY) {
      state.fallingDrop = null;
      const result = resolveDropImpact(state, d);
      if (onEvent) onEvent({ type: 'impact', ...result });
    }
  }

  // 1D/2D coupled spring wave column simulation
  const inDome = state.fillPct >= BRIM_DOME_THRESHOLD;
  const k = inDome ? 24.0 : 18.0;
  const damping = inDome ? 0.34 : 0.22;
  const spread = 0.16;
  const h = state.h;
  const v = state.v;

  for (let i = 1; i < BRIM_NODES - 1; i++) {
    const force = -k * h[i] - damping * v[i];
    v[i] += force * dt;
    h[i] += v[i] * dt;
  }

  const leftD = new Float64Array(BRIM_NODES);
  const rightD = new Float64Array(BRIM_NODES);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < BRIM_NODES - 1; i++) {
      leftD[i] = spread * (h[i] - h[i - 1]);
      v[i - 1] += leftD[i];
      rightD[i] = spread * (h[i] - h[i + 1]);
      v[i + 1] += rightD[i];
    }
    for (let i = 1; i < BRIM_NODES - 1; i++) {
      h[i - 1] += leftD[i] * 0.04;
      h[i + 1] += rightD[i] * 0.04;
    }
  }

  // Boundary conditions: pinned meniscus on glass rim in dome zone; free wall reflection below
  if (inDome) {
    h[0] = 0; v[0] = 0;
    h[BRIM_NODES - 1] = 0; v[BRIM_NODES - 1] = 0;
  } else {
    h[0] = h[1] * 0.72; v[0] = v[1] * 0.5;
    h[BRIM_NODES - 1] = h[BRIM_NODES - 2] * 0.72; v[BRIM_NODES - 1] = v[BRIM_NODES - 2] * 0.5;
  }

  // Clamp numerical explosion safeguard
  for (let i = 0; i < BRIM_NODES; i++) {
    h[i] = brimClamp(h[i], -0.14, 0.14);
    v[i] = brimClamp(v[i], -1.8, 1.8);
  }

  // Ambient dome crest spill check after wave rebound (when high tension sloshes over!)
  if (state.phase === 'play' && state.fillPct >= 97.6) {
    const margin = brimCriticalMargin(state.fillPct);
    if (brimSurfaceWaveEnergy(state) > margin * 1.18) {
      triggerSpill(state, 'rim');
      if (onEvent) onEvent({ type: 'impact', outcome: 'spill', reason: 'rim', fillPct: state.fillPct, scoreGain: 0, prevFill: state.fillPct });
    }
  }

  // Update splash/overflow particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      state.particles.splice(i, 1);
      continue;
    }
    p.vy -= 1.85 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.spill && p.y < 0.02) {
      p.y = 0.02;
      p.vy *= -0.15;
      p.vx *= 0.65;
    }
  }
}

function stepBrim(state, rawDt, onEvent) {
  const dt = brimClamp(rawDt, 0, 0.05);
  const fixed = 1 / 120;
  state.accum += dt;
  let steps = 0;
  while (state.accum >= fixed && steps < 8) {
    stepPhysicsFixed(state, fixed, onEvent);
    state.accum -= fixed;
    steps++;
  }
}

function canPassCup(state) {
  if (!state || (state.phase !== 'play' && state.phase !== 'cleared')) return false;
  if (state.fillPct < BRIM_RELAY_MIN) return false;
  if (state.fallingDrop || state.charging) return false;
  if (state.isRelay && state.dropsSinceRelay < 1) return false;
  return true;
}

function buildEmojiReport(state, vesselName, shareUrl, releaseLabel) {
  const iconMap = {
    calm: '💧',
    cancel: '✨',
    peak: '〰️',
    dome: '🌈',
    gold: '👑',
    spill: '💥'
  };
  const ratioBlocks = Math.round(brimClamp(state.peakFillPct, 0, 100) / 20);
  const bar = (state.peakFillPct >= BRIM_DOME_THRESHOLD ? '🟦'.repeat(4) + '🟨' :
    '🟦'.repeat(ratioBlocks) + '⬜'.repeat(Math.max(0, 5 - ratioBlocks)));
  const trail = state.waveEvents.slice(-8).map(k => iconMap[k] || '💧').join('') || '💧';
  const header = state.mode === 'daily'
    ? 'BRIM Daily ' + state.dailyDate + ' · ' + releaseLabel
    : 'BRIM · ' + releaseLabel;
  const lines = [
    header,
    vesselName + ' · ' + state.peakFillPct.toFixed(1) + '% ' + bar,
    trail,
    'Drops ' + state.drops + ' · Cancels ' + state.cancels + ' · Score ' + state.score.toLocaleString('en-US')
  ];
  if (state.isRelay || state.incomingChain > 0) {
    lines.push('Relay #' + (state.incomingChain + (canPassCup(state) ? 1 : 0)));
  }
  if (shareUrl) lines.push(shareUrl);
  return lines.join('\n');
}

const BrimPhysics = {
  BRIM_VESSELS,
  BRIM_ORDER,
  BRIM_NODES,
  BRIM_CENTER,
  BRIM_DOME_THRESHOLD,
  BRIM_GOLD_TARGET,
  BRIM_MAX_FILL,
  BRIM_RELAY_MIN,
  brimTodayISO,
  buildDailyVessel,
  getVessel,
  buildVolumeTable,
  fillPctToHeightU,
  heightUToFillPct,
  computeDomeHeight,
  dropMetricsFromCharge,
  computeDropScore,
  encodeRelayPayload,
  decodeRelayPayload,
  parseRelayHash,
  createBrimState,
  brimSurfaceWaveEnergy,
  brimCriticalMargin,
  startDropCharge,
  releaseDropCharge,
  cancelDropCharge,
  stepBrim,
  canPassCup,
  buildEmojiReport
};

if (typeof module !== 'undefined') module.exports = BrimPhysics;
