import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const SIZES = [16, 32, 48, 128];
const OUT_DIR = resolve(process.cwd(), 'public', 'icons');

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // None filter
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sdRoundedRect(px, py, cx, cy, halfW, halfH, r) {
  const dx = Math.abs(px - cx) - halfW + r;
  const dy = Math.abs(py - cy) - halfH + r;
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inside = Math.min(Math.max(dx, dy), 0);
  return outside + inside - r;
}

function blendPixel(dstR, dstG, dstB, dstA, srcR, srcG, srcB, srcA) {
  const sa = srcA / 255;
  const da = dstA / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return [0, 0, 0, 0];
  const r = (srcR * sa + dstR * da * (1 - sa)) / outA;
  const g = (srcG * sa + dstG * da * (1 - sa)) / outA;
  const b = (srcB * sa + dstB * da * (1 - sa)) / outA;
  return [Math.round(r), Math.round(g), Math.round(b), Math.round(outA * 255)];
}

function sampleIcon(u, v) {
  // Normalized coordinates [0, 1] x [0, 1]
  // Background squircle: charcoal #18181B with subtle warm border
  const bgDist = sdRoundedRect(u, v, 0.5, 0.5, 0.45, 0.45, 0.22);
  if (bgDist > 0.015) return [0, 0, 0, 0];

  let rgba = [24, 24, 27, 255]; // #18181B
  if (bgDist > -0.01) {
    const alpha = Math.max(0, Math.min(1, (0.015 - bgDist) / 0.025));
    rgba = [24, 24, 27, Math.round(alpha * 255)];
  }

  // Subtle gold ring accent inside edge
  if (bgDist <= -0.005 && bgDist >= -0.032) {
    rgba = blendPixel(...rgba, 234, 179, 8, 55);
  }

  // Floating warm ivory note sheet (#FFFEFA) with top-right folded corner
  const sheetDist = sdRoundedRect(u, v, 0.5, 0.51, 0.25, 0.3, 0.065);
  const foldCut = u + (1 - v) - 1.07; // cuts top-right triangle
  if (sheetDist < 0.015 && foldCut < 0.015) {
    const edgeAlpha = Math.max(
      0,
      Math.min(1, Math.min((0.015 - sheetDist) / 0.02, (0.015 - foldCut) / 0.02)),
    );
    rgba = blendPixel(...rgba, 255, 254, 250, Math.round(edgeAlpha * 255));
  }

  // Folded gold corner flap (#EAB308 -> #FACC15)
  const inFoldBox = u >= 0.57 && u <= 0.75 && v >= 0.21 && v <= 0.39;
  if (inFoldBox) {
    const foldFill = u + (1 - v) - 1.07;
    if (foldFill >= -0.008 && u <= 0.75 && v >= 0.21) {
      const a = Math.max(0, Math.min(1, (foldFill + 0.008) / 0.02));
      rgba = blendPixel(...rgba, 234, 179, 8, Math.round(a * 255));
    }
  }

  // Amber header accent bar on the note card
  const barDist = sdRoundedRect(u, v, 0.43, 0.34, 0.1, 0.028, 0.025);
  if (barDist < 0.012) {
    const a = Math.max(0, Math.min(1, (0.012 - barDist) / 0.02));
    rgba = blendPixel(...rgba, 234, 179, 8, Math.round(a * 255));
  }

  // Two clean slate lines representing note text
  const line1 = sdRoundedRect(u, v, 0.49, 0.48, 0.16, 0.022, 0.02);
  if (line1 < 0.012) {
    const a = Math.max(0, Math.min(1, (0.012 - line1) / 0.02));
    rgba = blendPixel(...rgba, 63, 63, 70, Math.round(a * 220));
  }

  const line2 = sdRoundedRect(u, v, 0.45, 0.59, 0.12, 0.022, 0.02);
  if (line2 < 0.012) {
    const a = Math.max(0, Math.min(1, (0.012 - line2) / 0.02));
    rgba = blendPixel(...rgba, 113, 113, 122, Math.round(a * 200));
  }

  // Recall memory spark dot in bottom-right of card
  const dotDist = Math.hypot(u - 0.64, v - 0.68) - 0.055;
  if (dotDist < 0.012) {
    const a = Math.max(0, Math.min(1, (0.012 - dotDist) / 0.02));
    rgba = blendPixel(...rgba, 234, 179, 8, Math.round(a * 255));
  }

  return rgba;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4; // 4x4 SSAA
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy += 1) {
        for (let sx = 0; sx < samples; sx += 1) {
          const u = (x + (sx + 0.5) / samples) / size;
          const v = (y + (sy + 0.5) / samples) / size;
          const [sr, sg, sb, sa] = sampleIcon(u, v);
          r += sr * sa;
          g += sg * sa;
          b += sb * sa;
          a += sa;
        }
      }
      const total = samples * samples;
      const outA = a / total;
      const idx = (y * size + x) * 4;
      if (outA > 0) {
        rgba[idx] = Math.round(r / a);
        rgba[idx + 1] = Math.round(g / a);
        rgba[idx + 2] = Math.round(b / a);
        rgba[idx + 3] = Math.round(outA);
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }
  return encodePng(size, size, rgba);
}

mkdirSync(OUT_DIR, { recursive: true });
for (const size of SIZES) {
  const png = renderIcon(size);
  const target = resolve(OUT_DIR, `icon${size}.png`);
  writeFileSync(target, png);
  console.log(`Generated ${target} (${png.length} bytes)`);
}
