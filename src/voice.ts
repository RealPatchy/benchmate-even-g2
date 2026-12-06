// Turns a speech transcript (English or German) into a BenchMate command.
// Pure functions, no SDK dependency, unit-tested in test/voice.test.mjs.

import { LEDS, PINOUTS, SUPPLIES } from './content';

export type Command =
  | { type: 'resistor'; ohms: number }
  | { type: 'led'; volts?: number; led?: number }
  | { type: 'pinout'; index: number }
  | { type: 'formula'; index: number }
  | { type: 'checklist' }
  | { type: 'home' }
  | { type: 'unknown'; text: string };

// ---------------------------------------------------------------------------
// Number words → digits
// ---------------------------------------------------------------------------

const EN_SMALL: Record<string, number> = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const EN_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const DE_SMALL: Record<string, number> = {
  null: 0, ein: 1, eins: 1, eine: 1, einen: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6,
  sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14,
  fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19,
};
const DE_TENS: Record<string, number> = {
  zwanzig: 20, dreissig: 30, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60,
  siebzig: 70, achtzig: 80, neunzig: 90,
};

/** German compound number word, e.g. "vierhundertsiebzig" → 470. */
function deNumber(w: string): number | null {
  if (w in DE_SMALL) return DE_SMALL[w];
  if (w in DE_TENS) return DE_TENS[w];
  if (w === 'hundert') return 100;
  if (w === 'tausend') return 1000;
  const t = w.indexOf('tausend');
  if (t >= 0) {
    const a = w.slice(0, t), b = w.slice(t + 7);
    const av = a ? deNumber(a) : 1, bv = b ? deNumber(b) : 0;
    return av !== null && bv !== null ? av * 1000 + bv : null;
  }
  const h = w.indexOf('hundert');
  if (h >= 0) {
    const a = w.slice(0, h), b = w.slice(h + 7);
    const av = a ? deNumber(a) : 1, bv = b ? deNumber(b) : 0;
    return av !== null && bv !== null ? av * 100 + bv : null;
  }
  const u = w.indexOf('und');
  if (u > 0) {
    const a = deNumber(w.slice(0, u)), b = deNumber(w.slice(u + 3));
    return a !== null && b !== null && a < 10 && b >= 20 ? a + b : null;
  }
  return null;
}

function enWord(w: string): number | null {
  if (w in EN_SMALL) return EN_SMALL[w];
  if (w in EN_TENS) return EN_TENS[w];
  return null;
}

/** Replace runs of number words with digits ("four point seven" → "4.7"). */
function wordsToDigits(text: string): string {
  const tokens = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const w = tokens[i];
    // English run: "four hundred seventy", "twenty two"
    if (enWord(w) !== null || (w === 'hundred' && out.length)) {
      let total = 0, cur = 0, used = 0;
      while (i < tokens.length) {
        const t = tokens[i];
        const v = enWord(t);
        if (v !== null) {
          // "four seven" (digit by digit) → keep as separate numbers
          if (cur % 10 !== 0 && v < 10 && cur !== 0) break;
          cur += v;
        } else if (t === 'hundred') cur = (cur || 1) * 100;
        else if (t === 'thousand') { total += (cur || 1) * 1000; cur = 0; }
        else if (t === 'and' && used > 0) { /* "four hundred and seventy" */ }
        else break;
        used++; i++;
      }
      out.push(String(total + cur));
      continue;
    }
    const de = deNumber(w);
    if (de !== null) { out.push(String(de)); i++; continue; }
    out.push(w);
    i++;
  }
  // "4 point 7" / "4 komma 7" / "4 punkt 7" → "4.7"
  return out.join(' ').replace(/(\d)\s+(?:point|dot|komma|punkt|comma)\s+(\d+)/g, '$1.$2');
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

export function normalise(raw: string): string {
  let s = raw.toLowerCase();
  s = s.replace(/ß/g, 'ss').replace(/ω|Ω/g, ' ohm ');
  s = s.replace(/(\d),(\d)/g, '$1.$2');           // German decimal comma
  s = s.replace(/[!?;:"“”„'`]/g, ' ').replace(/(\D)[.,]/g, '$1 ').replace(/[.,](\D|$)/g, ' $1');
  s = s.replace(/-/g, ' ');
  s = wordsToDigits(s.replace(/\s+/g, ' ').trim());
  return s.replace(/\s+/g, ' ').trim();
}

// ---------------------------------------------------------------------------
// Resistor values
// ---------------------------------------------------------------------------

const MULT: Record<string, number> = {
  k: 1e3, kilo: 1e3, kiloohm: 1e3, kiloohms: 1e3, kohm: 1e3, kohms: 1e3,
  m: 1e6, meg: 1e6, mega: 1e6, megaohm: 1e6, megaohms: 1e6, megohm: 1e6, mohm: 1e6, million: 1e6,
  r: 1, ohm: 1, ohms: 1,
};

function clean(n: number): number { return Number(n.toPrecision(6)); }

/** Find a resistance in normalised text, or null. */
export function findOhms(s: string): number | null {
  // RKM code: 4k7, 2m2, 4r7, r47
  let m = s.match(/\b(\d+)([krm])(\d+)\b/);
  if (m) return clean(parseFloat(`${m[1]}.${m[3]}`) * MULT[m[2]]);
  m = s.match(/\br(\d+)\b/);
  if (m) return clean(parseFloat(`0.${m[1]}`));
  // number + optional multiplier word
  m = s.match(/\b(\d+(?:\.\d+)?)\s*(kiloohms?|kilo|kohms?|k|megaohms?|megohm|mohm|mega|meg|million|m|ohms?|r)?\b/);
  if (!m) return null;
  let v = parseFloat(m[1]);
  if (m[2]) v *= MULT[m[2]];
  return v > 0 ? clean(v) : null;
}

// ---------------------------------------------------------------------------
// Command matching
// ---------------------------------------------------------------------------

const CHIP_KEYS: [number, string[]][] = [
  [0, ['ne555', '555']],
  [1, ['lm358', '358', 'tl072', '072', '5532', 'opamp', 'operationsverstarker', 'operationsverstärker']],
  [2, ['74hc595', '595', 'shiftregister', 'schieberegister']],
  [3, ['uln2003', '2003', 'uln']],
  [4, ['7805', '7812', '7809', '78xx', 'l78']],
  [5, ['lm317', '317']],
  [6, ['ams1117', '1117', 'ams']],
  [7, ['bc547', '547', 'bc557', '557']],
  [8, ['2n3904', '3904', '3906', '2222', '2n2222']],
  [9, ['irlz44', '44n', 'irlz', 'irf540', 'mosfet']],
];

const LED_COLOURS: [number, string[]][] = [
  [0, ['red', 'rot', 'rote', 'roten']],
  [1, ['yellow', 'gelb', 'gelbe', 'orange']],
  [3, ['bright green', 'hellgrün', 'hellgrun']],
  [2, ['green', 'grün', 'grun', 'grüne']],
  [4, ['blue', 'blau', 'blaue', 'blauen']],
  [5, ['white', 'weiss', 'weisse', 'weissen']],
  [6, ['infrared', 'infrarot', ' ir ']],
];

const FORMULA_KEYS: [number, string[]][] = [
  [1, ['divider', 'spannungsteiler', 'teiler']],
  [2, ['parallel', 'series', 'serie', 'reihe']],
  [3, ['rc', 'time constant', 'zeitkonstante', 'tau', 'cut off', 'grenzfrequenz']],
  [4, ['capacitor', 'kondensator', 'cap code', 'keramik']],
  [0, ['ohm s law', 'ohms law', 'ohmsches', 'ohmsche', 'formula', 'formel', 'power', 'leistung']],
];

const has = (s: string, keys: string[]) => keys.some((k) => ` ${s} `.includes(k.startsWith(' ') ? k : k));

const FILLERS = /^(?:(?:thank you|thanks|okay|ok|so|uh|um|ähm|also|bitte|please|and|und)\s+)+/;

export function parseCommand(raw: string): Command {
  const s = normalise(raw).replace(FILLERS, '');
  const compact = s.replace(/\s+/g, '');
  const words = ` ${s} `;

  if (!s) return { type: 'unknown', text: raw };

  // Navigation words only count when said (almost) on their own, so that a
  // misheard value like "And key to home" never throws the user out.
  const wordCount = s.split(' ').length;
  if (/^(?:go\s+)?(?:back\s+)?(?:to\s+)?(?:the\s+)?(?:home|menu|menü|start|main menu|hauptmenu|hauptmenü|zurück zum start)$/.test(s)) return { type: 'home' };
  if (wordCount <= 4 && /\b(checklist|checkliste|repair|reparatur)\b/.test(s)) return { type: 'checklist' };

  // LED before resistor: "LED 5 volt blue" contains a number too
  if (/\bled\b|\bleds\b|leuchtdiode/.test(s)) {
    const vm = s.match(/(\d+(?:\.\d+)?)\s*(?:v|volt|volts)\b/);
    let volts = vm ? parseFloat(vm[1]) : undefined;
    if (volts !== undefined && !SUPPLIES.includes(volts)) {
      // snap to the closest offered supply
      volts = SUPPLIES.reduce((a, b) => (Math.abs(b - volts!) < Math.abs(a - volts!) ? b : a));
    }
    let led: number | undefined;
    for (const [idx, keys] of LED_COLOURS) {
      if (keys.some((k) => words.includes(k.trim().includes(' ') ? k : ` ${k.trim()} `))) { led = idx; break; }
    }
    return { type: 'led', volts, led };
  }

  for (const [idx, keys] of CHIP_KEYS) {
    const hit = keys.find((k) => compact.includes(k));
    if (hit) {
      // "555" could also be "555 ohm": a bare number with an ohm unit is a resistor
      if (/^\d+$/.test(hit) && /\d\s*(ohms?|k|kilo\w*|mega\w*|meg)\b/.test(s)) continue;
      return { type: 'pinout', index: idx };
    }
  }
  if (/\b(pinout|pin out|pinbelegung|anschlussbelegung)\b/.test(s)) return { type: 'pinout', index: -1 };

  for (const [idx, keys] of FORMULA_KEYS) {
    if (keys.some((k) => words.includes(` ${k} `) || (k.length > 4 && s.includes(k)))) {
      // "power" inside a resistor sentence is not a formula request
      if (findOhms(s) !== null && idx === 0 && !/ohm s law|ohms law|ohmsche/.test(s)) break;
      return { type: 'formula', index: idx };
    }
  }

  const r = findOhms(s);
  if (r !== null && r >= 0.01 && r <= 100e6) return { type: 'resistor', ohms: r };

  return { type: 'unknown', text: raw };
}

/** Text shown on the glasses for a command, used in the status line. */
export function describe(c: Command): string {
  switch (c.type) {
    case 'resistor': return 'resistor';
    case 'led': return `LED${c.volts ? ` ${c.volts} V` : ''}${c.led !== undefined ? ` ${LEDS[c.led].name.split(' (')[0]}` : ''}`;
    case 'pinout': return c.index >= 0 ? PINOUTS[c.index].name : 'pinouts';
    case 'formula': return 'formula';
    case 'checklist': return 'checklist';
    case 'home': return 'home';
    default: return 'unknown';
  }
}
