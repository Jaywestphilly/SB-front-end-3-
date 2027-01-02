/**
 * Compact, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode, EC Level M, Versions 1-10)
 * Produces genuinely scannable SVG QR codes for Stock Bloc phone pairing URLs
 * without adding heavy external dependencies.
 */

// Version 1..10 EC Level M parameters: [totalCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataCodewordsGroup1, numBlocksGroup2, dataCodewordsGroup2]
const VERSION_M_SPECS: Record<
  number,
  [number, number, number, number, number, number]
> = {
  1: [26, 10, 1, 16, 0, 0],
  2: [44, 16, 1, 28, 0, 0],
  3: [70, 26, 1, 44, 0, 0],
  4: [100, 18, 2, 32, 0, 0],
  5: [134, 24, 2, 43, 0, 0],
  6: [172, 16, 4, 27, 0, 0],
  7: [196, 18, 4, 31, 0, 0],
  8: [242, 22, 2, 38, 2, 39],
  9: [292, 22, 3, 36, 2, 37],
  10: [346, 26, 4, 43, 1, 44],
};

const ALIGNMENT_CENTERS: Record<number, number[]> = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

// Precomputed GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function chooseVersion(byteLen: number): number {
  for (let v = 1; v <= 10; v++) {
    const [, , b1, d1, b2, d2] = VERSION_M_SPECS[v];
    const totalDataCodewords = b1 * d1 + b2 * d2;
    const countBits = v <= 9 ? 8 : 16;
    const capacityBytes = Math.floor((totalDataCodewords * 8 - 4 - countBits) / 8);
    if (byteLen <= capacityBytes) return v;
  }
  throw new Error("QR payload exceeds version 10 capacity");
}

function encodeDataCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const [, , b1, d1, b2, d2] = VERSION_M_SPECS[version];
  const totalData = b1 * d1 + b2 * d2;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  // Terminator up to 4 zeros
  const totalBits = totalData * 8;
  const termLen = Math.min(4, totalBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const out = new Uint8Array(totalData);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) {
      val = (val << 1) | bits[i * 8 + b];
    }
    out[i] = val;
  }
  const padBytes = [0xec, 0x11];
  for (let i = byteCount; i < totalData; i++) {
    out[i] = padBytes[(i - byteCount) % 2];
  }
  return out;
}

function interleaveBlocks(data: Uint8Array, version: number): Uint8Array {
  const [totalCodewords, ecLen, b1, d1, b2, d2] = VERSION_M_SPECS[version];
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < b1; i++) {
    const slice = data.slice(offset, offset + d1);
    offset += d1;
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, ecLen));
  }
  for (let i = 0; i < b2; i++) {
    const slice = data.slice(offset, offset + d2);
    offset += d2;
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, ecLen));
  }

  const out = new Uint8Array(totalCodewords);
  let pos = 0;
  const maxDataLen = Math.max(d1, d2);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out[pos++] = blk[i];
    }
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of ecBlocks) {
      out[pos++] = blk[i];
    }
  }
  return out;
}

function computeFormatBits(mask: number): number {
  // EC Level M = 00
  const data = (0b00 << 3) | (mask & 7);
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

export interface QrMatrixResult {
  size: number;
  modules: boolean[][];
  version: number;
}

export function generateQrMatrix(text: string): QrMatrixResult {
  const bytes = new TextEncoder().encode(text);
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;
  const dataCodewords = encodeDataCodewords(bytes, version);
  const allCodewords = interleaveBlocks(dataCodewords, version);

  const isFunction = Array.from({ length: size }, () => new Uint8Array(size));
  const baseModules = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    isFunction[r][c] = 1;
    baseModules[r][c] = dark ? 1 : 0;
  };

  // Finder patterns + separators
  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = inOuter && (dist === 0 || dist === 1 || dist === 3);
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version] || [];
  for (const cr of centers) {
    for (const cc of centers) {
      if (isFunction[cr][cc]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Reserve format info areas & dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Version info for v >= 7
  if (version >= 7) {
    const vBits = computeVersionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits in upward/downward 2-column zigzag
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunction[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (allCodewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        baseModules[r][c] = bit;
      }
    }
  }

  // Evaluate masks 0..7 and choose lowest penalty
  let bestMask = 0;
  let bestPenalty = Infinity;
  let bestGrid: Uint8Array[] = [];

  for (let mask = 0; mask < 8; mask++) {
    const grid = baseModules.map((row) => new Uint8Array(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunction[r][c] && maskCondition(mask, r, c)) {
          grid[r][c] ^= 1;
        }
      }
    }

    // Write format info
    const fBits = computeFormatBits(mask);
    for (let i = 0; i <= 5; i++) grid[8][i] = (fBits >>> (14 - i)) & 1;
    grid[8][7] = (fBits >>> 8) & 1;
    grid[8][8] = (fBits >>> 7) & 1;
    grid[7][8] = (fBits >>> 6) & 1;
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = (fBits >>> (5 - i)) & 1;

    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = (fBits >>> i) & 1;
    // ISO/IEC 18004 Fig. 25: bottom-left copy places bit 14 (MSB) at (size - 1, 8) upward to bit 8 at (size - 7, 8)
    for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = (fBits >>> (14 - i)) & 1;

    // Penalty calculation (N1 runs + N2 2x2 blocks + N4 balance)
    let penalty = 0;
    let darkCount = 0;
    for (let r = 0; r < size; r++) {
      let runLen = 1;
      darkCount += grid[r][0];
      for (let c = 1; c < size; c++) {
        darkCount += grid[r][c];
        if (grid[r][c] === grid[r][c - 1]) {
          runLen++;
          if (runLen === 5) penalty += 3;
          else if (runLen > 5) penalty += 1;
        } else {
          runLen = 1;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (grid[r][c] === grid[r - 1][c]) {
          runLen++;
          if (runLen === 5) penalty += 3;
          else if (runLen > 5) penalty += 1;
        } else {
          runLen = 1;
        }
      }
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }
    const pct = Math.abs((darkCount * 100) / (size * size) - 50);
    penalty += Math.floor(pct / 5) * 10;

    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestGrid = grid;
    }
  }

  void bestMask;
  const modules: boolean[][] = bestGrid.map((row) =>
    Array.from(row, (v) => v === 1)
  );
  return { size, modules, version };
}

/**
 * Generates an SVG path string (with 4-module quiet zone) for crisp rendering inside React.
 */
export function buildQrSvgPath(text: string, quietZone = 4): {
  viewBoxSize: number;
  pathD: string;
  version: number;
  moduleCount: number;
} {
  const { size, modules, version } = generateQrMatrix(text);
  const parts: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (modules[r][c]) {
        parts.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
      }
    }
  }
  return {
    viewBoxSize: size + quietZone * 2,
    pathD: parts.join(""),
    version,
    moduleCount: size,
  };
}
