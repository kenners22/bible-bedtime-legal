// Build-time ISO/IEC 18004 QR code generator (Byte mode, ECC Level M, Versions 1–12).
// Produces crisp inline SVG path data with zero runtime JavaScript and zero remote requests.

interface VersionSpec {
  version: number;
  ecPerBlock: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  align: readonly number[];
}

// ISO/IEC 18004 Table 9 (Error correction level M) and Annex E (alignment centres).
const VERSIONS: readonly VersionSpec[] = [
  { version: 1, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, align: [] },
  { version: 2, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, align: [6, 18] },
  { version: 3, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, align: [6, 22] },
  { version: 4, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, align: [6, 26] },
  { version: 5, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, align: [6, 30] },
  { version: 6, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, align: [6, 34] },
  { version: 7, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, align: [6, 22, 38] },
  { version: 8, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, align: [6, 24, 42] },
  { version: 9, ecPerBlock: 22, g1Blocks: 3, g1Data: 36, g2Blocks: 2, g2Data: 37, align: [6, 26, 46] },
  { version: 10, ecPerBlock: 26, g1Blocks: 4, g1Data: 43, g2Blocks: 1, g2Data: 44, align: [6, 28, 50] },
  { version: 11, ecPerBlock: 30, g1Blocks: 1, g1Data: 50, g2Blocks: 4, g2Data: 51, align: [6, 30, 54] },
  { version: 12, ecPerBlock: 22, g1Blocks: 6, g1Data: 36, g2Blocks: 2, g2Data: 37, align: [6, 32, 58] },
];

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
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): Uint8Array {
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

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGenerator(ecCount);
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

function bchFormatBits(mask: number): number {
  // ECC Level M indicator is 0b00.
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if (rem & (1 << (i + 10))) rem ^= 0x537 << i;
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function bchVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 5; i >= 0; i--) {
    if (rem & (1 << (i + 12))) rem ^= 0x1f25 << i;
  }
  return (version << 12) | rem;
}

function encodeCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataCapacity = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
  const countBits = spec.version <= 9 ? 8 : 16;
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  push(0b0100, 4); // Byte mode
  push(bytes.length, countBits);
  for (const b of bytes) push(b, 8);

  const capBits = dataCapacity * 8;
  const term = Math.min(4, capBits - bits.length);
  push(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(dataCapacity);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data[byteIdx++] = b;
  }
  for (let pad = 0; byteIdx < dataCapacity; pad++) {
    data[byteIdx++] = pad % 2 === 0 ? 0xec : 0x11;
  }

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < spec.g1Blocks; i++) {
    const block = data.subarray(offset, offset + spec.g1Data);
    offset += spec.g1Data;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, spec.ecPerBlock));
  }
  for (let i = 0; i < spec.g2Blocks; i++) {
    const block = data.subarray(offset, offset + spec.g2Data);
    offset += spec.g2Data;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, spec.ecPerBlock));
  }

  const totalBlocks = spec.g1Blocks + spec.g2Blocks;
  const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
  const out = new Uint8Array(dataCapacity + totalBlocks * spec.ecPerBlock);
  let outIdx = 0;
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) out[outIdx++] = block[i];
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const block of ecBlocks) {
      out[outIdx++] = block[i];
    }
  }
  return out;
}

function buildMatrix(text: string): { size: number; modules: Uint8Array } {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((v) => {
    const capBytes = v.g1Blocks * v.g1Data + v.g2Blocks * v.g2Data;
    const headerBits = 4 + (v.version <= 9 ? 8 : 16);
    return headerBits + bytes.length * 8 <= capBytes * 8;
  });
  if (!spec) throw new Error(`QR payload too long (${bytes.length} bytes)`);

  const n = spec.version * 4 + 17;
  const base = new Uint8Array(n * n);
  const isFn = new Uint8Array(n * n);

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    base[r * n + c] = dark ? 1 : 0;
    isFn[r * n + c] = 1;
  };

  // Finder patterns and separators
  for (const [fr, fc] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inside &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(fr + dr, fc + dc, dark);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if ((ar <= 8 && ac <= 8) || (ar <= 8 && ac >= n - 9) || (ar >= n - 9 && ac <= 8)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Reserve format info strips + fixed dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFn(8, i, false);
      setFn(i, 8, false);
    }
  }
  for (let i = n - 8; i < n; i++) setFn(8, i, false);
  for (let i = n - 7; i < n; i++) setFn(i, 8, false);
  setFn(4 * spec.version + 9, 8, true);

  // Version information (versions >= 7)
  if (spec.version >= 7) {
    const vbits = bchVersionBits(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vbits >>> i) & 1) === 1;
      const r = Math.floor(i / 3);
      const c = n - 11 + (i % 3);
      setFn(r, c, bit);
      setFn(c, r, bit);
    }
  }

  // Place interleaved data + error correction bits
  const codewords = encodeCodewords(bytes, spec);
  let bitIdx = 0;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (isFn[r * n + c]) continue;
        const cwIdx = bitIdx >>> 3;
        const bit = cwIdx < codewords.length ? ((codewords[cwIdx] >>> (7 - (bitIdx & 7))) & 1) : 0;
        base[r * n + c] = bit;
        bitIdx++;
      }
    }
    upward = !upward;
  }

  const writeFormat = (grid: Uint8Array, mask: number) => {
    const fbits = bchFormatBits(mask);
    const coords1: [number, number][] = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (fbits >>> (14 - i)) & 1;
      const [r1, c1] = coords1[i];
      grid[r1 * n + c1] = bit;
      if (i < 7) grid[(n - 1 - i) * n + 8] = bit;
      else grid[8 * n + (n - 15 + i)] = bit;
    }
  };

  const maskFn = (mask: number, r: number, c: number): boolean => {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  };

  const penalty = (grid: Uint8Array): number => {
    let score = 0;
    // Rule 1: adjacent modules in same colour (rows and columns)
    for (let r = 0; r < n; r++) {
      let runLen = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r * n + c] === grid[r * n + c - 1]) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runLen = 1;
        }
      }
    }
    for (let c = 0; c < n; c++) {
      let runLen = 1;
      for (let r = 1; r < n; r++) {
        if (grid[r * n + c] === grid[(r - 1) * n + c]) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runLen = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = grid[r * n + c];
        if (v === grid[r * n + c + 1] && v === grid[(r + 1) * n + c] && v === grid[(r + 1) * n + c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 3: finder-like patterns 10111010000 or 00001011101
    const matchFinder = (arr: number[]) => {
      let hits = 0;
      for (let i = 0; i <= arr.length - 11; i++) {
        const a =
          arr[i] === 1 && arr[i + 1] === 0 && arr[i + 2] === 1 && arr[i + 3] === 1 && arr[i + 4] === 1 &&
          arr[i + 5] === 0 && arr[i + 6] === 1 && arr[i + 7] === 0 && arr[i + 8] === 0 && arr[i + 9] === 0 && arr[i + 10] === 0;
        const b =
          arr[i] === 0 && arr[i + 1] === 0 && arr[i + 2] === 0 && arr[i + 3] === 0 && arr[i + 4] === 1 &&
          arr[i + 5] === 0 && arr[i + 6] === 1 && arr[i + 7] === 1 && arr[i + 8] === 1 && arr[i + 9] === 0 && arr[i + 10] === 1;
        if (a || b) hits++;
      }
      return hits * 40;
    };
    const line = new Array<number>(n);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) line[c] = grid[r * n + c];
      score += matchFinder(line);
    }
    for (let c = 0; c < n; c++) {
      for (let r = 0; r < n; r++) line[r] = grid[r * n + c];
      score += matchFinder(line);
    }
    // Rule 4: dark/light balance
    let dark = 0;
    for (let i = 0; i < grid.length; i++) dark += grid[i];
    const pct = (dark * 100) / grid.length;
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  };

  let bestGrid = base;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const grid = new Uint8Array(base);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!isFn[r * n + c] && maskFn(mask, r, c)) grid[r * n + c] ^= 1;
      }
    }
    writeFormat(grid, mask);
    const sc = penalty(grid);
    if (sc < bestScore) {
      bestScore = sc;
      bestGrid = grid;
    }
  }

  return { size: n, modules: bestGrid };
}

export interface QrSvgData {
  /** Total viewBox width/height in modules, including quiet zone. */
  size: number;
  viewBox: string;
  /** Filled SVG path covering every dark module using horizontal runs. */
  path: string;
}

export function qrSvgData(text: string, margin = 4): QrSvgData {
  const { size: n, modules } = buildMatrix(text);
  const total = n + margin * 2;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!modules[r * n + c]) {
        c++;
        continue;
      }
      let run = 1;
      while (c + run < n && modules[r * n + c + run]) run++;
      parts.push(`M${c + margin},${r + margin}h${run}v1h-${run}z`);
      c += run;
    }
  }
  return { size: total, viewBox: `0 0 ${total} ${total}`, path: parts.join('') };
}
