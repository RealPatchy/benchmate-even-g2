// Pure electronics helpers (no SDK dependency) — unit-testable.

export const E12 = [1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
export const E24 = [
  1.0, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2.0, 2.2, 2.4, 2.7, 3.0,
  3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1,
];

export const COLORS = [
  'black', 'brown', 'red', 'orange', 'yellow',
  'green', 'blue', 'violet', 'grey', 'white',
];

/** Decades offered for each E-series base value: 0.1 Ω … 1 MΩ range. */
export const DECADES = [-1, 0, 1, 2, 3, 4, 5, 6];

/** Round away floating point noise. */
function clean(n: number): number {
  return Number(n.toPrecision(6));
}

export function ohms(base: number, decade: number): number {
  return clean(base * Math.pow(10, decade));
}

/** 4700 -> "4.7 kΩ", 0.47 -> "0.47 Ω", 1e6 -> "1 MΩ" */
export function formatOhms(r: number): string {
  const units: [number, string][] = [[1e6, 'MΩ'], [1e3, 'kΩ'], [1, 'Ω']];
  for (const [f, u] of units) {
    if (r >= f) return `${clean(r / f)} ${u}`;
  }
  return `${clean(r)} Ω`;
}

/** Multiplier band colour for 10^exp. */
function multColor(exp: number): string | null {
  if (exp === -1) return 'gold';
  if (exp === -2) return 'silver';
  if (exp >= 0 && exp <= 9) return COLORS[exp];
  return null;
}

/**
 * Express r as digits × 10^exp with `n` significant digits.
 * Returns null when r has more significant digits than n.
 */
function sig(r: number, n: number): { digits: number[]; exp: number } | null {
  if (r <= 0) return null;
  let exp = Math.floor(Math.log10(r)) - (n - 1);
  let mant = Math.round(r / Math.pow(10, exp));
  if (mant >= Math.pow(10, n)) { mant = Math.round(mant / 10); exp += 1; }
  if (Math.abs(mant * Math.pow(10, exp) - r) > r * 1e-9) return null;
  const digits = String(mant).padStart(n, '0').split('').map(Number);
  return { digits, exp };
}

/** 4-band code (2 digits + multiplier + gold 5 %). */
export function bands4(r: number): string[] | null {
  const s = sig(r, 2);
  if (!s) return null;
  const m = multColor(s.exp);
  if (!m) return null;
  return [COLORS[s.digits[0]], COLORS[s.digits[1]], m, 'gold'];
}

/** 5-band code (3 digits + multiplier + brown 1 %). */
export function bands5(r: number): string[] | null {
  const s = sig(r, 3);
  if (!s) return null;
  const m = multColor(s.exp);
  if (!m) return null;
  return [COLORS[s.digits[0]], COLORS[s.digits[1]], COLORS[s.digits[2]], m, 'brown'];
}

/** Insert an R as decimal point: "4.7" -> "4R7", "0.47" -> "R47". */
function rNotation(r: number, width: number): string {
  let s = String(clean(r));
  if (!s.includes('.')) s += '.';
  s = s.replace(/^0\./, '.');
  let out = s.replace('.', 'R');
  // pad with zeros to the code width
  while (out.length < width) out += '0';
  return out.slice(0, width);
}

/** 3-digit SMD code (E24 parts, 2–5 %). */
export function smd3(r: number): string | null {
  if (r < 10) return rNotation(r, 3);
  const s = sig(r, 2);
  if (!s || s.exp < 0 || s.exp > 9) return null;
  return `${s.digits.join('')}${s.exp}`;
}

/** 4-digit SMD code (E96 parts, 1 %). */
export function smd4(r: number): string | null {
  if (r < 100) return rNotation(r, 4);
  const s = sig(r, 3);
  if (!s || s.exp < 0 || s.exp > 9) return null;
  return `${s.digits.join('')}${s.exp}`;
}

/** Next E-series value >= r (searching across decades). */
export function nextESeries(r: number, series: number[] = E24): number {
  const dec = Math.floor(Math.log10(r));
  for (const d of [dec, dec + 1]) {
    for (const b of series) {
      const v = ohms(b, d);
      if (v >= r - 1e-9) return v;
    }
  }
  return ohms(series[0], dec + 1);
}

export interface LedResult {
  currentmA: number;
  exact: number;
  chosen: number;
  realmA: number;
  powermW: number;
}

/** Series resistor for an LED. Returns null when Vsupply <= Vf. */
export function ledResistor(vSupply: number, vf: number, currentmA: number): LedResult | null {
  const drop = vSupply - vf;
  if (drop <= 0) return null;
  const exact = drop / (currentmA / 1000);
  const chosen = nextESeries(exact);
  const real = drop / chosen;
  return {
    currentmA,
    exact: clean(exact),
    chosen,
    realmA: clean(real * 1000),
    powermW: clean(drop * real * 1000),
  };
}

/** Recommend a resistor power rating with 2× margin. */
export function powerRating(mW: number): string {
  const ratings: [number, string][] = [[62.5, '1/16 W'], [125, '1/8 W'], [250, '1/4 W'], [500, '1/2 W'], [1000, '1 W'], [2000, '2 W']];
  for (const [max, label] of ratings) if (mW * 2 <= max) return label;
  return '>2 W';
}
