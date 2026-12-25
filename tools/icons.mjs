// Original procedural PNG icon generator for BRIM (brim-drop).
// Renders a crisp anti-aliased glass vessel filled to the rim with a rainbow surface-tension dome.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mix(a, b, t) {
  return a + (b - a) * clamp(t);
}

function mixRGB(c1, c2, t) {
  return [mix(c1[0], c2[0], t), mix(c1[1], c2[1], t), mix(c1[2], c2[2], t)];
}

function samplePixel(nx, ny) {
  // nx, ny in [-1, 1]
  // Soft deep-slate laboratory tile gradient
  const bgDist = Math.hypot(nx * 0.9, ny * 0.9 + 0.15);
  let col = mixRGB([26, 46, 54], [14, 24, 30], clamp(bgDist * 0.95));

  // Vessel geometry: tapered minimal flask centered slightly low so the dome crowns heroically
  const yNorm = (0.58 - ny) / 1.02; // 0 = base, 1 = rim
  const inY = yNorm >= -0.02 && yNorm <= 1.02;
  const hw = yNorm < 0.12
    ? 0.34 + Math.sin(clamp(yNorm / 0.12) * Math.PI * 0.5) * 0.10
    : yNorm < 0.56
      ? 0.44 - Math.pow((yNorm - 0.12) / 0.44, 1.35) * 0.19
      : 0.25;
  const ax = Math.abs(nx);
  const rimY = 1.0;

  // Sessile surface-tension dome above the rim
  const domeX = clamp(ax / 0.25);
  const domeArch = ax <= 0.255 ? Math.pow(Math.max(0, Math.sin((1 - domeX) * Math.PI * 0.5)), 0.72) * 0.19 : 0;
  const domeTop = rimY + domeArch;

  // Subtle golden halo behind dome
  if (yNorm > 0.85) {
    const hd = Math.hypot(nx / 0.42, (yNorm - 1.12) / 0.26);
    if (hd < 1.2) {
      const hAlpha = Math.pow(clamp(1 - hd / 1.2), 2.2) * 0.34;
      col = mixRGB(col, [242, 206, 120], hAlpha);
    }
  }

  // Water fill inside vessel and dome
  const inWaterBody = yNorm >= 0.01 && yNorm <= 1.0 && ax < hw - 0.018;
  const inDome = yNorm >= 0.98 && yNorm <= domeTop && ax < 0.245;

  if (inWaterBody || inDome) {
    const t = clamp(yNorm / 1.15);
    const wCol = mixRGB([16, 78, 102], [74, 208, 228], Math.pow(t, 0.85));
    col = mixRGB(col, wCol, 0.94);

    // Bright surface highlight near dome top
    if (inDome) {
      const edgeD = domeTop - yNorm;
      if (edgeD < 0.032) col = mixRGB(col, [255, 226, 122], clamp(1 - edgeD / 0.032) * 0.85);
      if (edgeD < 0.018) col = mixRGB(col, [255, 134, 134], clamp(1 - edgeD / 0.018) * 0.65);
      // Specular crescent on left crown
      const sd = Math.hypot((nx + 0.08) / 0.08, (yNorm - 1.10) / 0.045);
      if (sd < 1.0) col = mixRGB(col, [255, 255, 255], Math.pow(1 - sd, 2) * 0.8);
    }
  }

  // Crisp translucent glass wall stroke
  if (inY) {
    const wallDist = Math.abs(ax - hw);
    const isBottom = yNorm >= -0.01 && yNorm <= 0.03 && ax <= hw + 0.015;
    if (wallDist < 0.03 || isBottom) {
      const alpha = isBottom ? 0.72 : clamp(1 - wallDist / 0.03) * 0.78;
      col = mixRGB(col, [224, 246, 252], alpha);
    }
    // Left inner frosted highlight ribbon
    if (nx < -hw + 0.09 && nx > -hw + 0.05 && yNorm > 0.14 && yNorm < 0.92) {
      col = mixRGB(col, [255, 255, 255], 0.36);
    }
  }

  // Crisp rim ellipse stroke
  const rimDy = Math.abs(yNorm - rimY);
  if (ax <= 0.27 && rimDy < 0.025) {
    col = mixRGB(col, [244, 234, 198], clamp(1 - rimDy / 0.025) * 0.8);
  }

  // Hanging drop above dome
  const dropDist = Math.hypot(nx / 0.058, (yNorm - 1.44 + Math.max(0, yNorm - 1.44) * 0.38) / 0.085);
  if (dropDist < 1.0) {
    const dCol = mixRGB([48, 178, 206], [234, 252, 255], clamp((1 - dropDist) * 1.4 - nx * 4));
    col = mixRGB(col, dCol, clamp((1 - dropDist) * 3.5));
  }

  return [
    Math.round(clamp(col[0], 0, 255)),
    Math.round(clamp(col[1], 0, 255)),
    Math.round(clamp(col[2], 0, 255))
  ];
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const rowStride = n * 3 + 1;
  const data = Buffer.alloc(rowStride * n);
  for (let y = 0; y < n; y++) {
    const offset = y * rowStride;
    data[offset] = 0;
    for (let x = 0; x < n; x++) {
      // 2x2 supersampling for silky anti-aliased glass contours
      let r = 0, g = 0, b = 0;
      for (const oy of [0.25, 0.75]) {
        for (const ox of [0.25, 0.75]) {
          const nx = ((x + ox) / n) * 2 - 1;
          const ny = ((y + oy) / n) * 2 - 1;
          const p = samplePixel(nx, ny);
          r += p[0]; g += p[1]; b += p[2];
        }
      }
      const px = offset + 1 + x * 3;
      data[px] = r >> 2;
      data[px + 1] = g >> 2;
      data[px + 2] = b >> 2;
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated BRIM icons: 180, 192, 512');
