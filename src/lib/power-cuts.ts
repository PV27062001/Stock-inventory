/**
 * Planned power cuts from the official TNPDCL outage page (see docs/specs/04-rates-and-news.md).
 * Shared by the server route (/api/power-cuts) and the panel: types, the Coimbatore circles, the
 * 6-digit code reader and area matching.
 */

export type PowerCut = {
  date: string; // yyyy-mm-dd
  town: string;
  substation: string;
  feeder: string;
  location: string;
  work: string;
  from: string; // HH:MM
  to: string;
};

/** TNPDCL circle codes for Coimbatore (from the official page's circle list). */
export const COIMBATORE_CIRCLES = [
  { code: '0435', name: 'CBE/METRO' },
  { code: '0430', name: 'CBE/NORTH' },
  { code: '0432', name: 'CBE/SOUTH' },
] as const;

export const CIRCLE_CODES: readonly string[] = COIMBATORE_CIRCLES.map((c) => c.code);

export const DEFAULT_AREA = 'Thondamuthur';
export const AREA_KEY = 'power-area';

/**
 * 12×20 bitmaps of the digits in the TNPDCL code image (white digits on a plain background),
 * built from labelled samples. Reading by nearest bitmap got 8 of 8 unseen samples right.
 */
const GW = 12;
const GH = 20;
const DIGITS: Record<string, string> = {
  '0': '000011110000000011110000001111111110001111011110111100001111111100001111111100001111111100001111111100001111111100001111111100001111111100001111111100001111111100001111111100001111111100001111001111011110001111011110001111011110000011110000',
  '1': '000000011111000000011111000000011111000000111111001111111111001111111111111111111111111111011111000000011111000000011111000000011111000000011111000000011111000000011111000000011111000000011111000000011111000000011111000000011111000000011111',
  '2': '000111111100000111111100001111111110111100001111111100001111111100001111000000001111000000001111000000011110000000011110000000111110000011111100000011110000000011110000000111100000001111100000001111000000001111000000111111111111111111111110',
  '3': '000111111100000111111100001111111110111100001111111100001111111100001111000000001111000000011111000011111110000011111110000011111110000000011111000000001111000000001111000000001111111100001111111100001111111100001111001111111110000111111100',
  '4': '000000011100000000011100000000111100000000111100000001111100000001111100000001111100000011011100000110011100000110011100000110011100001100011100111000011100111000011100111111111111111111111111000000011100000000011100000000011100000000011100',
  '5': '000111111110000111111110000111111110001111000000001111000000001111000000001111000000001111111100111111111110111111111110111100011111000000001111000000001111000000001111000000001111111100001111111111011110111111011110001111111110000011111100',
  '6': '000011111100000011111100001111111110001111011111111100001110111100001110111100000000111100111100111111111110111111111110111111011111111100001111111100001111111100001111111100001111111100001111001111011110001111011110001111111110000000110000',
  '7': '111111111111111111111111111111111111000000001111000000011110000000011110000000111100000000111100000011110000000011110000000011110000000111100000000111100000000111100000000111100000001111000000001111000000001111000000001111000000001100000000',
  '8': '000111111100000111111100001111111110111100001111111100001111111100001111111100001111001111011110000111111100000111111100000111111100001111011110111100001111111100001111111100001111111100001111111111011111111111011111001111111110000111111100',
  '9': '000011110000000011110000001111111100001111011110111100001111111100001111111100001111111100001111111100001111111100001111111111011111001111111111000111101111000111101111000000001111001100001111111111011110111111011110001111111110000111110000',
};

/**
 * Reads the 6 digits from the code image's pixels (RGBA, as from canvas getImageData).
 * Returns null when the image doesn't split into exactly 6 digits; the caller then asks for a
 * new image.
 */
export function readCode(rgba: Uint8ClampedArray, width: number, height: number): string | null {
  const on = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) > 200;
  };
  const cols = Array.from({ length: width }, (_, x) => {
    let n = 0;
    for (let y = 0; y < height; y++) if (on(x, y)) n++;
    return n;
  });
  const segments: [number, number][] = [];
  for (let x = 0; x < width; ) {
    if (cols[x] > 0) {
      const start = x;
      while (x < width && cols[x] > 0) x++;
      segments.push([start, x]);
    } else x++;
  }
  if (segments.length !== 6) return null;

  let code = '';
  for (const [s, e] of segments) {
    let y0 = -1;
    let y1 = -1;
    for (let y = 0; y < height; y++) {
      for (let x = s; x < e; x++) {
        if (on(x, y)) {
          if (y0 < 0) y0 = y;
          y1 = y + 1;
          break;
        }
      }
    }
    let bits = '';
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const sx = s + Math.floor((gx * (e - s)) / GW);
        const sy = y0 + Math.floor((gy * (y1 - y0)) / GH);
        bits += on(sx, sy) ? '1' : '0';
      }
    }
    let best = '';
    let bestDist = Infinity;
    for (const [digit, tmpl] of Object.entries(DIGITS)) {
      let d = 0;
      for (let i = 0; i < tmpl.length; i++) if (tmpl[i] !== bits[i]) d++;
      if (d < bestDist) {
        bestDist = d;
        best = digit;
      }
    }
    code += best;
  }
  return code;
}

/** Area words, e.g. "Thondamuthur, Lawley Road" → ['thondamuthur', 'lawley road']. */
export function areaWords(area: string): string[] {
  return area
    .split(',')
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length >= 3);
}

/** Loose match: spaces, dots and case don't matter ("R.S.Puram" matches "RS Puram"). */
export function matchesArea(cut: PowerCut, words: string[]): boolean {
  const squash = (s: string) => s.toLowerCase().replace(/[\s.]/g, '');
  const text = squash(`${cut.location} ${cut.substation} ${cut.feeder} ${cut.town}`);
  return words.some((w) => text.includes(squash(w)));
}
