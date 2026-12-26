'use strict';

// Minimalist translucent glass optical renderer for BRIM.
// Zero external images, pure Canvas 2D geometry, caustics, and rainbow meniscus dispersion.

const BrimRenderer = (() => {
  function buildVesselPath(ctx, vessel, cx, bottomY, scale, steps = 40) {
    ctx.beginPath();
    // Left wall bottom -> top
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const hw = vessel.profile(u) * scale;
      const x = cx - hw;
      const y = bottomY - u * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    // Right wall top -> bottom
    for (let i = steps; i >= 0; i--) {
      const u = i / steps;
      const hw = vessel.profile(u) * scale;
      const x = cx + hw;
      const y = bottomY - u * scale;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function render(ctx, width, height, state, labels) {
    const vessel = state.vessel;
    const isDome = state.fillPct >= BrimPhysics.BRIM_DOME_THRESHOLD;
    const isGold = state.fillPct >= BrimPhysics.BRIM_GOLD_TARGET - 0.04;
    const domeProgress = isDome
      ? Math.min(1, (state.fillPct - BrimPhysics.BRIM_DOME_THRESHOLD) /
          (BrimPhysics.BRIM_GOLD_TARGET - BrimPhysics.BRIM_DOME_THRESHOLD))
      : 0;

    ctx.clearRect(0, 0, width, height);

    // Coordinate layout scaled gracefully to both desktop (1280x800) and mobile (390x844)
    const maxScaleH = height * 0.56;
    const maxScaleW = width * 0.86;
    const scale = Math.max(150, Math.min(maxScaleH, maxScaleW, 380));
    const cx = width * 0.5;
    const extraStem = vessel.id === 'wine' ? scale * 0.22 : 0;
    const bottomY = height * 0.77 - extraStem * 0.52;
    const tilt = vessel.tiltRad || 0;
    const pivotY = bottomY - scale * 0.48;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const toWorldX = (lx, ly) => cx + (lx - cx) * cosT - (ly - pivotY) * sinT;
    const toWorldY = (lx, ly) => pivotY + (lx - cx) * sinT + (ly - pivotY) * cosT;

    // Subtle tabletop ground glow & contact shadow
    const tableY = bottomY + extraStem + scale * 0.055;
    const shadow = ctx.createRadialGradient(cx, tableY, 4, cx, tableY, scale * 0.48);
    if (isDome) {
      shadow.addColorStop(0, isGold ? 'rgba(218, 176, 68, 0.24)' : 'rgba(86, 198, 224, 0.18)');
      shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      shadow.addColorStop(0, 'rgba(22, 46, 52, 0.16)');
      shadow.addColorStop(1, 'rgba(22, 46, 52, 0)');
    }
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(cx, tableY, scale * 0.46, scale * 0.068, 0, 0, Math.PI * 2);
    ctx.fill();

    // Puddle on spill game over
    if (state.phase === 'gameover') {
      const pProg = Math.min(1, state.spillTimer * 1.6);
      const puddleR = scale * (0.28 + pProg * 0.34);
      const pg = ctx.createRadialGradient(cx, tableY, 2, cx, tableY, puddleR);
      pg.addColorStop(0, 'rgba(56, 168, 192, 0.42)');
      pg.addColorStop(0.75, 'rgba(42, 138, 166, 0.20)');
      pg.addColorStop(1, 'rgba(42, 138, 166, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(cx, tableY + 2, puddleR, puddleR * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Minimalist wineglass stem or tilted tube wire stand
    ctx.save();
    if (vessel.id === 'wine') {
      const stemTop = bottomY - scale * 0.03;
      const footY = bottomY + extraStem;
      ctx.strokeStyle = isDome ? 'rgba(218, 238, 245, 0.58)' : 'rgba(52, 78, 86, 0.36)';
      ctx.lineWidth = Math.max(2.5, scale * 0.018);
      ctx.beginPath();
      ctx.moveTo(cx, stemTop);
      ctx.lineTo(cx, footY);
      ctx.stroke();
      ctx.lineWidth = Math.max(2, scale * 0.012);
      ctx.beginPath();
      ctx.ellipse(cx, footY, scale * 0.22, scale * 0.032, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (Math.abs(tilt) > 0.01) {
      // Minimalist wire cradle supporting tilted test tube
      ctx.strokeStyle = isDome ? 'rgba(210, 226, 232, 0.32)' : 'rgba(46, 68, 72, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - scale * 0.26, tableY);
      ctx.lineTo(cx - scale * 0.14, pivotY + scale * 0.06);
      ctx.moveTo(cx + scale * 0.24, tableY);
      ctx.lineTo(cx + scale * 0.12, pivotY - scale * 0.12);
      ctx.moveTo(cx - scale * 0.30, tableY);
      ctx.lineTo(cx + scale * 0.28, tableY);
      ctx.stroke();
    }
    ctx.restore();

    // Rotate canvas cleanly around pivot for tilted vessel walls & water clipping
    ctx.save();
    ctx.translate(cx, pivotY);
    ctx.rotate(tilt);
    ctx.translate(-cx, -pivotY);

    // 1. Subtle glass rear wall fill
    buildVesselPath(ctx, vessel, cx, bottomY, scale);
    const backGrad = ctx.createLinearGradient(cx - scale * 0.35, bottomY, cx + scale * 0.35, bottomY - scale);
    if (isDome) {
      backGrad.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
      backGrad.addColorStop(0.5, 'rgba(180, 225, 240, 0.03)');
      backGrad.addColorStop(1, 'rgba(255, 255, 255, 0.11)');
    } else {
      backGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      backGrad.addColorStop(0.55, 'rgba(235, 246, 248, 0.22)');
      backGrad.addColorStop(1, 'rgba(255, 255, 255, 0.56)');
    }
    ctx.fillStyle = backGrad;
    ctx.fill();

    // 2. Clipped interior liquid body (counter-rotated to stay true gravity-horizontal!)
    const levelU = BrimPhysics.fillPctToHeightU(vessel, state.table, state.displayFillPct);
    const surfY = bottomY - levelU * scale;
    const hwAtSurf = vessel.profile(Math.min(1, levelU)) * scale;
    const nodes = BrimPhysics.BRIM_NODES;
    const surfWorldX = toWorldX(cx, surfY);
    const surfWorldY = toWorldY(cx, surfY);
    const hwWorld = hwAtSurf / Math.max(0.75, Math.abs(cosT));
    const waveAmp = BrimPhysics.brimSurfaceWaveEnergy(state);
    const centerH = (state.h[BrimPhysics.BRIM_CENTER - 1] +
      state.h[BrimPhysics.BRIM_CENTER] * 2 +
      state.h[BrimPhysics.BRIM_CENTER + 1]) * 0.25;
    const inTroughWindow = state.phase === 'play' && waveAmp >= 0.0075 && centerH <= -waveAmp * 0.20;

    ctx.save();
    buildVesselPath(ctx, vessel, cx, bottomY, scale);
    ctx.clip();

    // Un-rotate inside the glass clip so the water surface stays horizontal under gravity
    if (Math.abs(tilt) > 0.0001) {
      ctx.translate(cx, pivotY);
      ctx.rotate(-tilt);
      ctx.translate(-cx, -pivotY);
    }

    // Water fill polygon tracing exact spring wave nodes in gravity-horizontal space
    ctx.beginPath();
    const spanL = surfWorldX - hwWorld - scale * 0.55;
    const spanR = surfWorldX + hwWorld + scale * 0.55;
    const fillBottomY = bottomY + scale * 0.45;
    ctx.moveTo(spanL, fillBottomY);
    ctx.lineTo(spanL, surfWorldY);
    for (let i = 0; i < nodes; i++) {
      const f = i / (nodes - 1);
      const nx = surfWorldX - hwWorld * 1.12 + f * hwWorld * 2.24;
      const ny = surfWorldY - state.h[i] * scale;
      ctx.lineTo(nx, ny);
    }
    ctx.lineTo(spanR, surfWorldY);
    ctx.lineTo(spanR, fillBottomY);
    ctx.closePath();

    const waterGrad = ctx.createLinearGradient(surfWorldX, surfWorldY, surfWorldX, bottomY);
    if (isDome) {
      waterGrad.addColorStop(0, isGold ? 'rgba(92, 212, 232, 0.88)' : 'rgba(64, 188, 212, 0.86)');
      waterGrad.addColorStop(0.45, 'rgba(28, 128, 158, 0.90)');
      waterGrad.addColorStop(1, 'rgba(12, 62, 84, 0.94)');
    } else {
      waterGrad.addColorStop(0, 'rgba(62, 174, 194, 0.72)');
      waterGrad.addColorStop(0.55, 'rgba(30, 128, 152, 0.82)');
      waterGrad.addColorStop(1, 'rgba(18, 86, 108, 0.90)');
    }
    ctx.fillStyle = waterGrad;
    ctx.fill();

    // Subtle internal optical caustics
    ctx.globalAlpha = isDome ? 0.24 : 0.16;
    ctx.strokeStyle = '#dff8ff';
    ctx.lineWidth = Math.max(1.5, scale * 0.008);
    for (let c = 0; c < 2; c++) {
      ctx.beginPath();
      const baseCY = surfWorldY + (bottomY - surfWorldY) * (0.28 + c * 0.34);
      for (let s = 0; s <= 18; s++) {
        const px = surfWorldX - scale * 0.44 + (s / 18) * scale * 0.88;
        const py = baseCY + Math.sin(s * 0.55 + state.ambientPhase * (1.1 + c * 0.4) + c * 2) * scale * 0.018;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Bright surface meniscus ribbon tracing spring nodes inside the glass
    if (!isDome) {
      ctx.beginPath();
      for (let i = 0; i < nodes; i++) {
        const f = i / (nodes - 1);
        const nx = surfWorldX - hwWorld * 1.12 + f * hwWorld * 2.24;
        const ny = surfWorldY - state.h[i] * scale;
        if (i === 0) ctx.moveTo(nx, ny);
        else ctx.lineTo(nx, ny);
      }
      ctx.strokeStyle = state.cancelFlash > 0.1
        ? `rgba(255, 250, 215, ${0.75 + state.cancelFlash * 0.25})`
        : 'rgba(224, 249, 255, 0.88)';
      ctx.lineWidth = Math.max(2, scale * 0.010);
      ctx.stroke();

      // Equilibrium hairline showing wave trough vs peak cleanly on both light & dark themes
      if (waveAmp > 0.006) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(16, 74, 90, 0.42)';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(surfWorldX - hwWorld * 1.2, surfWorldY);
        ctx.lineTo(surfWorldX + hwWorld * 1.2, surfWorldY);
        ctx.stroke();
        ctx.restore();
      }

      // Subtle breathing crystal glint in the center when the wave is in a cancellable trough
      if (inTroughWindow) {
        const pulse = 0.55 + Math.sin(state.ambientPhase * 10) * 0.25;
        const gx = surfWorldX;
        const gy = surfWorldY - state.h[BrimPhysics.BRIM_CENTER] * scale;
        const glint = ctx.createRadialGradient(gx, gy, 1, gx, gy, Math.max(8, scale * 0.045));
        glint.addColorStop(0, `rgba(255, 252, 224, ${0.85 * pulse})`);
        glint.addColorStop(1, 'rgba(255, 252, 224, 0)');
        ctx.fillStyle = glint;
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(8, scale * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore(); // end interior liquid clip

    // 3. SURFACE TENSION DOME (ABOVE THE RIM when fillPct >= 95%!)
    const rimY = bottomY - scale;
    const rimW = vessel.rimHalfW * scale;
    const domeH = BrimPhysics.computeDomeHeight(vessel, state.displayFillPct) * scale;

    if (domeH > 0.5) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - rimW, rimY + 2);
      for (let i = 0; i < nodes; i++) {
        const f = i / (nodes - 1);
        const nx = cx - rimW + f * rimW * 2;
        // Sessile parabolic-sinusoidal cap pinned to rim edges + live spring waves on top!
        const arch = Math.pow(Math.sin(f * Math.PI), 0.72) * domeH;
        const ny = rimY - arch - state.h[i] * scale * 0.85;
        ctx.lineTo(nx, ny);
      }
      ctx.lineTo(cx + rimW, rimY + 2);
      ctx.closePath();

      const dg = ctx.createRadialGradient(cx - rimW * 0.2, rimY - domeH * 0.72, 2, cx, rimY, Math.max(rimW, domeH) * 1.15);
      dg.addColorStop(0, isGold ? 'rgba(255, 250, 214, 0.94)' : 'rgba(204, 248, 255, 0.90)');
      dg.addColorStop(0.55, 'rgba(66, 194, 218, 0.88)');
      dg.addColorStop(1, 'rgba(24, 118, 146, 0.94)');
      ctx.fillStyle = dg;
      ctx.fill();

      // Rainbow chromatic dispersion prism edge arcs!
      const prismBands = [
        { dy: -3.2, color: `rgba(255, 112, 112, ${0.28 + domeProgress * 0.42})`, lw: 2.2 },
        { dy: -1.8, color: `rgba(255, 216, 102, ${0.32 + domeProgress * 0.45})`, lw: 2.0 },
        { dy: -0.4, color: `rgba(104, 242, 218, ${0.35 + domeProgress * 0.45})`, lw: 2.0 },
        { dy: 1.0,  color: `rgba(154, 134, 255, ${0.26 + domeProgress * 0.42})`, lw: 1.9 }
      ];
      for (const band of prismBands) {
        ctx.beginPath();
        for (let i = 0; i < nodes; i++) {
          const f = i / (nodes - 1);
          const nx = cx - rimW + f * rimW * 2;
          const arch = Math.pow(Math.sin(f * Math.PI), 0.72) * domeH;
          const ny = rimY - arch - state.h[i] * scale * 0.85 + band.dy;
          if (i === 0) ctx.moveTo(nx, ny);
          else ctx.lineTo(nx, ny);
        }
        ctx.strokeStyle = band.color;
        ctx.lineWidth = band.lw;
        ctx.stroke();
      }

      // Crisp specular highlight crescent
      ctx.beginPath();
      ctx.arc(cx - rimW * 0.28, rimY - domeH * 0.34, Math.max(4, domeH * 0.55), Math.PI * 1.15, Math.PI * 1.62);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(1.8, scale * 0.008);
      ctx.stroke();

      // Golden crown aura at 99.8%
      if (isGold || state.goldFlash > 0.05) {
        const pulse = 0.55 + Math.sin(state.ambientPhase * 4) * 0.25 + state.goldFlash * 0.3;
        const aura = ctx.createRadialGradient(cx, rimY - domeH * 0.75, 4, cx, rimY - domeH * 0.5, rimW * 1.55);
        aura.addColorStop(0, `rgba(255, 224, 128, ${Math.min(0.65, pulse * 0.5)})`);
        aura.addColorStop(1, 'rgba(255, 224, 128, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.ellipse(cx, rimY - domeH * 0.55, rimW * 1.55, Math.max(18, domeH * 1.6), 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Delicate laboratory graduation ticks (80% relay mark, 95% dome mark)
    const marks = [
      { pct: BrimPhysics.BRIM_RELAY_MIN, strong: false },
      { pct: BrimPhysics.BRIM_DOME_THRESHOLD, strong: true }
    ];
    for (const m of marks) {
      const mu = BrimPhysics.fillPctToHeightU(vessel, state.table, m.pct);
      const my = bottomY - mu * scale;
      const mhw = vessel.profile(mu) * scale;
      ctx.strokeStyle = isDome
        ? (m.strong ? 'rgba(255, 226, 130, 0.65)' : 'rgba(218, 238, 245, 0.30)')
        : (m.strong ? 'rgba(184, 134, 27, 0.58)' : 'rgba(30, 62, 68, 0.24)');
      ctx.lineWidth = m.strong ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + mhw - 12, my);
      ctx.lineTo(cx + mhw - 1, my);
      ctx.stroke();
    }

    // 5. Glass shell strokes & crisp optical reflections
    buildVesselPath(ctx, vessel, cx, bottomY, scale);
    ctx.strokeStyle = isDome ? 'rgba(220, 242, 248, 0.72)' : 'rgba(34, 62, 68, 0.44)';
    ctx.lineWidth = Math.max(2, scale * 0.009);
    ctx.stroke();

    // Left frosted specular ribbon
    ctx.save();
    ctx.beginPath();
    for (let i = 3; i <= 36; i++) {
      const u = i / 40;
      const hw = vessel.profile(u) * scale;
      const x = cx - hw + Math.max(5, hw * 0.14);
      const y = bottomY - u * scale;
      if (i === 3) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = isDome ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.74)';
    ctx.lineWidth = Math.max(2.5, scale * 0.015);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Crisp glass rim lip ellipse
    ctx.beginPath();
    ctx.ellipse(cx, rimY, rimW, Math.max(4, rimW * 0.13), 0, 0, Math.PI * 2);
    ctx.strokeStyle = isGold ? 'rgba(255, 224, 126, 0.92)'
      : isDome ? 'rgba(224, 246, 255, 0.85)'
      : 'rgba(34, 62, 68, 0.56)';
    ctx.lineWidth = Math.max(2, scale * 0.010);
    ctx.stroke();

    // 6. Splash & overflow droplets (world space aligned with vessel rim)
    ctx.restore(); // end vessel tilt transform

    const rimWorldX = toWorldX(cx, rimY);
    const rimWorldY = toWorldY(cx, rimY);

    // Cancel mirror ring feedback (horizontal in world space)
    if (state.cancelFlash > 0.02) {
      const prog = 1 - state.cancelFlash;
      ctx.beginPath();
      ctx.ellipse(surfWorldX, surfWorldY, hwWorld * (0.25 + prog * 0.85), Math.max(3, hwWorld * 0.12 * (0.4 + prog)), 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 246, 198, ${state.cancelFlash * 0.9})`;
      ctx.lineWidth = 2.5 * state.cancelFlash + 0.8;
      ctx.stroke();
    }

    for (const p of state.particles) {
      const alpha = Math.max(0, 1 - p.life / p.maxLife);
      const px = rimWorldX + p.x * scale;
      const py = bottomY - p.y * scale;
      ctx.fillStyle = isDome
        ? `rgba(168, 242, 255, ${alpha * 0.9})`
        : `rgba(42, 158, 182, ${alpha * 0.86})`;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(1.5, p.r * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Pipette tip & growing pendant drop (always vertical world gravity, aligned to rim center!)
    const tipY = Math.min(bottomY - scale * 1.29, rimWorldY - scale * 0.24);
    const tipX = rimWorldX;

    // Minimalist glass pipette nozzle
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tipX - 8, 0);
    ctx.lineTo(tipX - 4, tipY - 12);
    ctx.lineTo(tipX - 2, tipY);
    ctx.lineTo(tipX + 2, tipY);
    ctx.lineTo(tipX + 4, tipY - 12);
    ctx.lineTo(tipX + 8, 0);
    ctx.strokeStyle = isDome ? 'rgba(218, 240, 246, 0.56)' : 'rgba(34, 62, 68, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = isDome ? 'rgba(130, 224, 244, 0.16)' : 'rgba(255, 255, 255, 0.45)';
    ctx.fill();

    // Growing pendant drop while player holds down
    if (state.charging && state.phase === 'play') {
      const metrics = BrimPhysics.dropMetricsFromCharge(state.charge, vessel);
      const dr = metrics.radius * scale;
      const stretch = 1.0 + state.charge * 0.38;
      const dropCY = tipY + dr * stretch * 0.92;

      // Subtle precision charge ring around pipette tip
      ctx.beginPath();
      const danger = state.fillPct >= 86 && state.charge > 0.45;
      ctx.arc(tipX, tipY + 2, Math.max(18, dr + 10), -Math.PI * 0.5, -Math.PI * 0.5 + state.charge * Math.PI * 2);
      ctx.strokeStyle = danger ? 'rgba(224, 96, 84, 0.72)'
        : isDome ? 'rgba(255, 226, 134, 0.72)'
        : 'rgba(29, 93, 107, 0.48)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Organic teardrop path
      ctx.beginPath();
      ctx.moveTo(tipX, tipY - 1);
      ctx.bezierCurveTo(
        tipX + dr * 0.35, tipY + dr * 0.3,
        tipX + dr, dropCY - dr * 0.35,
        tipX, dropCY + dr
      );
      ctx.bezierCurveTo(
        tipX - dr, dropCY - dr * 0.35,
        tipX - dr * 0.35, tipY + dr * 0.3,
        tipX, tipY - 1
      );
      ctx.closePath();
      const dropG = ctx.createRadialGradient(tipX - dr * 0.25, dropCY - dr * 0.1, 1, tipX, dropCY, dr * 1.3);
      dropG.addColorStop(0, '#e8fcff');
      dropG.addColorStop(0.45, danger ? '#4ea6c0' : '#40b6ce');
      dropG.addColorStop(1, '#1a6882');
      ctx.fillStyle = dropG;
      ctx.fill();
    }

    // Falling droplet in flight
    if (state.fallingDrop && state.phase === 'play') {
      const d = state.fallingDrop;
      const dr = d.radius * scale;
      const dy = bottomY - d.y * scale;
      ctx.beginPath();
      ctx.ellipse(tipX, dy, dr * 0.88, dr * (1.1 + Math.min(0.45, d.vy * 0.16)), 0, 0, Math.PI * 2);
      const fg = ctx.createRadialGradient(tipX - dr * 0.25, dy - dr * 0.2, 1, tipX, dy, dr * 1.2);
      fg.addColorStop(0, '#edfdff');
      fg.addColorStop(0.55, '#46bad2');
      fg.addColorStop(1, '#1b6f8a');
      ctx.fillStyle = fg;
      ctx.fill();
    }

    // Subtle floating feedback (trough cancel / dome / gold)
    if (state.floatingText) {
      const ft = state.floatingText;
      const p = ft.age / ft.dur;
      const alpha = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
      const y = bottomY - scale * (1.08 + p * 0.14);
      const label = (labels && labels[ft.key] ? labels[ft.key] : '') +
        (ft.mult >= 2 ? ' ×' + ft.mult : '');
      ctx.font = '600 ' + Math.round(Math.max(14, scale * 0.068)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.key === 'floatGold'
        ? `rgba(255, 224, 118, ${alpha})`
        : isDome
          ? `rgba(218, 248, 255, ${alpha})`
          : `rgba(22, 86, 102, ${alpha})`;
      ctx.fillText(label, cx, y);
    }

    // First-run whisper hint below base (vanishes permanently once player drops!)
    if (state.drops === 0 && state.phase === 'play' && !state.charging && !state.fallingDrop && labels?.hint) {
      ctx.font = '500 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isDome ? 'rgba(214, 232, 238, 0.72)' : 'rgba(54, 78, 82, 0.65)';
      ctx.fillText(labels.hint, cx, Math.min(height - 10, tableY + 26));
    }

    ctx.restore();
  }

  return { render };
})();
