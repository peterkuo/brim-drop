'use strict';

const el = id => document.getElementById(id);
const langStorageKey = 'brim-drop.language';
const statsStorageKey = 'brim-drop.stats.v1';
const muteStorageKey = 'brim-drop.muted';

const language = el('language');
const dialog = document.querySelector('dialog');
const canvas = el('stage');
const ctx = canvas.getContext('2d');

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(langStorageKey)); } catch {}

function safeLoadStats() {
  try {
    const raw = localStorage.getItem(statsStorageKey);
    if (!raw) return { bestFill: 0, bestScore: 0, daily: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw Error('bad');
    return {
      bestFill: Number.isFinite(parsed.bestFill) ? parsed.bestFill : 0,
      bestScore: Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
      daily: parsed.daily && typeof parsed.daily === 'object' ? parsed.daily : {}
    };
  } catch {
    return { bestFill: 0, bestScore: 0, daily: {} };
  }
}

function safeSaveStats() {
  try {
    localStorage.setItem(statsStorageKey, JSON.stringify(stats));
  } catch {}
}

let stats = safeLoadStats();
try {
  if (localStorage.getItem(muteStorageKey) === '1') BrimAudio.setMuted(true);
} catch {}

el('version').textContent = RELEASE + ' · Beta';
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function msg() {
  return messages[currentLang()] || messages.en;
}

// Parse optional incoming #b=... relay link cleanly
const incomingRelay = BrimPhysics.parseRelayHash(location.hash);
let state = incomingRelay
  ? BrimPhysics.createBrimState({
      mode: incomingRelay.vesselId === 'daily' ? 'daily' : 'endless',
      vesselId: incomingRelay.vesselId,
      dailyDate: incomingRelay.dailyDate,
      relay: incomingRelay
    })
  : BrimPhysics.createBrimState({ mode: 'endless', vesselId: 'narrow' });

let activeShareUrl = '';
let resultMode = ''; // '' | 'spill' | 'share' | 'cleared'
let toastTimer = null;
let confirmResetTimer = null;
let confirmResetPending = false;
let clearCardTimer = null;

function clearResetConfirm() {
  if (!confirmResetPending) return;
  confirmResetPending = false;
  clearTimeout(confirmResetTimer);
  confirmResetTimer = null;
  const btn = el('newCup');
  btn.classList.remove('btn-confirm');
  el('newCupLabel').textContent = msg().newCup;
}

function focusStage() {
  if (document.activeElement && document.activeElement !== canvas &&
      document.activeElement.tagName === 'BUTTON') {
    document.activeElement.blur();
  }
  canvas.focus({ preventScroll: true });
}

function showToast(text) {
  const toast = el('toast');
  toast.textContent = text;
  toast.hidden = false;
  try {
    if (typeof toast.showPopover === 'function' && !toast.matches(':popover-open')) {
      toast.showPopover();
    }
  } catch {}
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    try {
      if (typeof toast.hidePopover === 'function' && toast.matches(':popover-open')) {
        toast.hidePopover();
      }
    } catch {}
    toast.hidden = true;
  }, 1900);
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function buildShareBaseUrl() {
  if (location.protocol === 'file:') return 'https://peterkuo.github.io/brim-drop/';
  return location.origin + location.pathname;
}

function makeRelayUrl() {
  const token = BrimPhysics.encodeRelayPayload({
    vesselId: state.vessel.id,
    dailyDate: state.dailyDate,
    fillPct: Math.min(99.6, state.fillPct),
    chain: state.incomingChain + 1,
    score: state.score
  });
  return buildShareBaseUrl() + '#b=' + token;
}

function syncSoundIcon() {
  const muted = BrimAudio.isMuted();
  el('sound').setAttribute('aria-pressed', String(muted));
  el('soundOnIcon').hidden = muted;
  el('soundOffIcon').hidden = !muted;
}

function syncHUD() {
  const t = msg();
  const isDome = state.fillPct >= BrimPhysics.BRIM_DOME_THRESHOLD;
  document.documentElement.dataset.dome = String(isDome);

  el('modeEndless').classList.toggle('active', state.mode === 'endless');
  el('modeDaily').classList.toggle('active', state.mode === 'daily');
  el('vesselName').textContent = state.mode === 'daily'
    ? t.vesselDaily + ' · ' + state.dailyDate.slice(5)
    : t[state.vessel.labelKey] || state.vessel.id;

  const badge = el('relayBadge');
  if (state.isRelay) {
    badge.hidden = false;
    badge.textContent = t.relayTag + ' #' + (state.incomingChain + 1);
  } else {
    badge.hidden = true;
  }

  el('fillReadout').textContent = state.displayFillPct.toFixed(1) + '%';
  el('scoreReadout').textContent = state.score.toLocaleString('en-US');

  const comboBadge = el('comboBadge');
  if (state.goldReached && (state.phase === 'play' || state.phase === 'cleared')) {
    comboBadge.hidden = false;
    comboBadge.textContent = t.floatGold;
  } else if (state.combo >= 1) {
    comboBadge.hidden = false;
    comboBadge.textContent = t.floatCancel + ' ×' + state.combo;
  } else if (isDome) {
    comboBadge.hidden = false;
    comboBadge.textContent = t.floatDome;
  } else {
    comboBadge.hidden = true;
  }

  const dailyBest = stats.daily[state.dailyDate]?.bestFill || 0;
  const bestShow = state.mode === 'daily' ? dailyBest : stats.bestFill;
  el('bestReadout').textContent = bestShow > 0 ? t.bestLabel + ' ' + bestShow.toFixed(1) + '%' : '';

  // Pass cup button logic (stays secondary until 80% unlocked, then highlights primary)
  const passBtn = el('passCup');
  const passLabel = el('passCupLabel');
  const canPass = BrimPhysics.canPassCup(state);
  passBtn.classList.toggle('btn-primary', canPass);
  passBtn.classList.toggle('btn-secondary', !canPass);
  if (state.phase === 'gameover') {
    passBtn.disabled = true;
    passLabel.textContent = t.spilled;
  } else if (canPass) {
    passBtn.disabled = false;
    passLabel.textContent = t.passCup;
  } else if (state.isRelay && state.dropsSinceRelay < 1) {
    passBtn.disabled = true;
    passLabel.textContent = t.dropFirst;
  } else {
    passBtn.disabled = true;
    passLabel.textContent = t.passAt80;
  }

  if (!confirmResetPending) {
    el('newCupLabel').textContent = t.newCup;
  }
}

function updateStatsRecord() {
  let dirty = false;
  if (state.peakFillPct > stats.bestFill) {
    stats.bestFill = Number(state.peakFillPct.toFixed(1));
    dirty = true;
  }
  if (state.score > stats.bestScore) {
    stats.bestScore = state.score;
    dirty = true;
  }
  if (state.mode === 'daily') {
    const prev = stats.daily[state.dailyDate] || { bestFill: 0, bestScore: 0 };
    if (state.peakFillPct > prev.bestFill || state.score > prev.bestScore) {
      stats.daily[state.dailyDate] = {
        bestFill: Number(Math.max(prev.bestFill, state.peakFillPct).toFixed(1)),
        bestScore: Math.max(prev.bestScore, state.score)
      };
      dirty = true;
    }
  }
  if (dirty) safeSaveStats();
}

function hideResultCard() {
  resultMode = '';
  el('resultCard').hidden = true;
  el('actionBar').hidden = false;
}

function shareOrCopyRelay(url) {
  const t = msg();
  const vesselLabel = t[state.vessel.labelKey] || state.vessel.id;
  const shareData = {
    title: 'BRIM',
    text: vesselLabel + ' · ' + state.fillPct.toFixed(1) + '%',
    url
  };
  if (navigator.share && typeof navigator.share === 'function') {
    return navigator.share(shareData)
      .then(() => { showToast(t.shared); })
      .catch(err => {
        if (err && err.name === 'AbortError') return;
        return copyText(url).then(ok => showToast(ok ? t.copied : t.copyFailed));
      });
  }
  return copyText(url).then(ok => {
    showToast(ok ? t.copied : t.copyFailed);
  });
}

function openResultCard(mode) {
  const t = msg();
  clearResetConfirm();
  resultMode = mode;
  const card = el('resultCard');
  const title = el('resultTitle');
  const line = el('resultStats');
  const shareBtn = el('shareRelayBtn');
  const contBtn = el('continueBtn');
  const retryBtn = el('retryBtn');

  const vesselLabel = t[state.vessel.labelKey] || state.vessel.id;
  if (mode === 'cleared') {
    activeShareUrl = BrimPhysics.canPassCup(state) ? makeRelayUrl() : '';
    title.textContent = t.clearedTitle;
    line.textContent = vesselLabel + ' · ' + state.fillPct.toFixed(1) + '% · ' +
      t.dropsLabel + ' ' + state.drops + ' · ' +
      t.cancelsLabel + ' ' + state.cancels + ' · ' +
      t.scoreLabel + ' ' + state.score.toLocaleString('en-US');
    shareBtn.hidden = !activeShareUrl;
    contBtn.hidden = true;
    retryBtn.textContent = state.mode === 'endless' ? t.nextCupCarry : t.newCup;
  } else if (mode === 'share') {
    activeShareUrl = makeRelayUrl();
    title.textContent = t.relayReady + ' · #' + (state.incomingChain + 1);
    line.textContent = vesselLabel + ' · ' + state.fillPct.toFixed(1) + '% · ' +
      t.scoreLabel + ' ' + state.score.toLocaleString('en-US');
    shareBtn.hidden = false;
    contBtn.hidden = state.phase !== 'play';
    retryBtn.textContent = t.newCup;
  } else {
    activeShareUrl = '';
    const reasonKey = state.spillReason === 'volume' ? 'spillVolume'
      : state.spillReason === 'peak' ? 'spillPeak' : 'spillRim';
    title.textContent = t.spilled + ' — ' + (t[reasonKey] || '');
    line.textContent = vesselLabel + ' · ' + state.peakFillPct.toFixed(1) + '% · ' +
      t.dropsLabel + ' ' + state.drops + ' · ' +
      t.cancelsLabel + ' ' + state.cancels + ' · ' +
      t.scoreLabel + ' ' + state.score.toLocaleString('en-US');
    shareBtn.hidden = true;
    contBtn.hidden = true;
    retryBtn.textContent = t.newCup;
  }
  el('actionBar').hidden = true;
  card.hidden = false;
}

function startCup(mode, advanceVessel) {
  clearTimeout(clearCardTimer);
  clearCardTimer = null;
  clearResetConfirm();
  BrimAudio.stopCharge();
  BrimAudio.updateDomeTension(false, 0);
  hideResultCard();
  if (location.protocol !== 'file:' && location.hash.startsWith('#b=')) {
    history.replaceState(null, '', location.pathname + location.search);
  }
  const nextMode = mode || state.mode;
  let nextVesselId = state.vessel.id;
  let carryScore = 0;
  let nextCleared = 0;
  if (nextMode === 'endless') {
    if (advanceVessel) {
      const idx = (state.vesselIndex + 1) % BrimPhysics.BRIM_ORDER.length;
      nextVesselId = BrimPhysics.BRIM_ORDER[idx];
      // Only a cleared 99.8% Golden Dome carries score into the next vessel
      if (state.phase === 'cleared') {
        carryScore = state.score;
        nextCleared = state.cupsCleared || 0;
      }
    } else if (state.vessel.id === 'daily') {
      nextVesselId = BrimPhysics.BRIM_ORDER[0];
    }
  }
  state = BrimPhysics.createBrimState({
    mode: nextMode,
    vesselId: nextVesselId,
    dailyDate: BrimPhysics.brimTodayISO(),
    cupsCleared: nextCleared
  });
  if (carryScore > 0) state.score = carryScore;
  syncHUD();
}

function translate() {
  const code = currentLang();
  const t = messages[code] || messages.en;
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  el('sound').setAttribute('aria-label', t.soundToggle);
  el('stage').setAttribute('aria-label', t.stageAria);
  for (const node of document.querySelectorAll('[data-text]')) {
    if (t[node.dataset.text]) node.textContent = t[node.dataset.text];
  }
  syncHUD();
  if (resultMode && !el('resultCard').hidden) openResultCard(resultMode);
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(langStorageKey, choice);
    else localStorage.removeItem(langStorageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => { if (!choice) translate(); });

el('help').onclick = () => dialog.showModal();

el('sound').onclick = () => {
  BrimAudio.unlock();
  const next = !BrimAudio.isMuted();
  BrimAudio.setMuted(next);
  try { localStorage.setItem(muteStorageKey, next ? '1' : '0'); } catch {}
  syncSoundIcon();
  focusStage();
};

el('modeEndless').onclick = () => {
  BrimAudio.unlock();
  if (state.mode !== 'endless') startCup('endless', false);
  focusStage();
};

el('modeDaily').onclick = () => {
  BrimAudio.unlock();
  if (state.mode !== 'daily') startCup('daily', false);
  focusStage();
};

el('newCup').onclick = () => {
  BrimAudio.unlock();
  if (state.phase === 'play' && state.drops > 0 && !confirmResetPending) {
    confirmResetPending = true;
    el('newCup').classList.add('btn-confirm');
    el('newCupLabel').textContent = msg().confirmNewCup;
    showToast(msg().confirmNewCupToast);
    clearTimeout(confirmResetTimer);
    confirmResetTimer = setTimeout(clearResetConfirm, 3000);
    focusStage();
    return;
  }
  const advance = state.mode === 'endless' && (state.phase === 'cleared' || state.phase === 'gameover');
  startCup(state.mode, advance);
  focusStage();
};

el('passCup').onclick = () => {
  if (!BrimPhysics.canPassCup(state)) return;
  BrimAudio.unlock();
  openResultCard('share');
  shareOrCopyRelay(activeShareUrl);
};

el('shareRelayBtn').onclick = () => {
  if (!activeShareUrl) activeShareUrl = makeRelayUrl();
  shareOrCopyRelay(activeShareUrl);
};

el('copyReportBtn').onclick = () => {
  const t = msg();
  const vesselLabel = t[state.vessel.labelKey] || state.vessel.id;
  const shareUrl = BrimPhysics.canPassCup(state) ? makeRelayUrl() : buildShareBaseUrl();
  const report = BrimPhysics.buildEmojiReport(state, vesselLabel, shareUrl, RELEASE + ' · Beta');
  copyText(report).then(ok => {
    showToast(ok ? t.reportCopied : t.copyFailed);
  });
};

el('continueBtn').onclick = () => {
  hideResultCard();
  focusStage();
};

el('retryBtn').onclick = () => {
  BrimAudio.unlock();
  const advance = state.mode === 'endless' && (state.phase === 'cleared' || state.peakFillPct >= 95);
  startCup(state.mode, advance);
  focusStage();
};

// Pointer & keyboard hold-to-charge controls
function beginHold() {
  if (dialog.open || !el('resultCard').hidden || state.phase !== 'play') return;
  clearResetConfirm();
  BrimAudio.unlock();
  if (BrimPhysics.startDropCharge(state)) {
    BrimAudio.startCharge();
  }
}

function endHold() {
  if (!state.charging) return;
  BrimAudio.stopCharge();
  BrimPhysics.releaseDropCharge(state);
}

canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  beginHold();
});
window.addEventListener('pointerup', endHold);
window.addEventListener('pointercancel', () => {
  BrimAudio.stopCharge();
  BrimPhysics.cancelDropCharge(state);
});

function isGameKeyTarget(target) {
  if (!target) return true;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'A') return false;
  return true;
}

window.addEventListener('keydown', e => {
  if (dialog.open || !el('resultCard').hidden) return;
  if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
  if (e.key === 'Enter' && document.activeElement && document.activeElement.tagName === 'BUTTON') return;
  if (!isGameKeyTarget(e.target)) return;
  e.preventDefault();
  if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
    document.activeElement.blur();
  }
  beginHold();
});
window.addEventListener('keyup', e => {
  if (e.key !== ' ' && e.key !== 'Enter') return;
  if (!state.charging) return;
  e.preventDefault();
  endHold();
});

// Used by site.js before reloading an installed app update
function brimCanUpdate() {
  return !state.charging && !state.fallingDrop &&
    (state.drops === 0 || state.phase === 'gameover' || state.phase === 'cleared');
}

// Responsive DPR canvas sizing
let viewW = 360;
let viewH = 360;
function resizeStage() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = rect.width;
  viewH = rect.height;
  const pw = Math.round(rect.width * dpr);
  const ph = Math.round(rect.height * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeStage);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(resizeStage).observe(canvas);
}

function handlePhysicsEvent(evt) {
  if (evt.type === 'heartbeat') {
    BrimAudio.playHeartbeat(evt.intensity);
    return;
  }
  if (evt.type === 'impact') {
    if (evt.outcome === 'spill') {
      BrimAudio.playSpill();
      updateStatsRecord();
      syncHUD();
      openResultCard('spill');
      return;
    }
    const isDome = evt.fillPct >= BrimPhysics.BRIM_DOME_THRESHOLD;
    BrimAudio.playDrop(evt.fillPct, state.vessel.neckResonance, evt.dropCharge ?? state.charge, isDome);
    if (evt.outcome === 'cancel') {
      BrimAudio.playCancelChime(evt.combo || 1);
    } else if (evt.hitGold) {
      BrimAudio.playGoldenChord();
      BrimAudio.stopCharge();
      BrimAudio.updateDomeTension(false, 0);
      clearTimeout(clearCardTimer);
      clearCardTimer = setTimeout(() => {
        if (state.phase === 'cleared') openResultCard('cleared');
      }, 480);
    }
    updateStatsRecord();
    syncHUD();
  }
}

let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  BrimPhysics.stepBrim(state, dt, handlePhysicsEvent);

  if (state.charging) {
    BrimAudio.updateCharge(state.charge, state.fillPct);
  }
  const inDome = state.phase === 'play' && state.fillPct >= BrimPhysics.BRIM_DOME_THRESHOLD;
  const domeIntensity = inDome
    ? Math.min(1, (state.fillPct - BrimPhysics.BRIM_DOME_THRESHOLD) /
        (BrimPhysics.BRIM_GOLD_TARGET - BrimPhysics.BRIM_DOME_THRESHOLD))
    : 0;
  BrimAudio.updateDomeTension(inDome, domeIntensity);

  // Keep live tabular percentage updating smoothly
  el('fillReadout').textContent = state.displayFillPct.toFixed(1) + '%';

  const t = msg();
  BrimRenderer.render(ctx, viewW, viewH, state, {
    floatCancel: t.floatCancel,
    floatDome: t.floatDome,
    floatGold: t.floatGold,
    hint: state.isRelay ? t.relayHint : t.holdHint
  });

  requestAnimationFrame(loop);
}

syncSoundIcon();
translate();
resizeStage();
requestAnimationFrame(loop);

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
