// Static reference content shown on the glasses.

export interface Pinout {
  name: string;          // list label (max ~30 chars)
  title: string;         // header on detail screen
  left: string[];        // left column lines
  right: string[];       // right column lines
  note?: string;
}

export const PINOUTS: Pinout[] = [
  {
    name: 'NE555 timer (DIP-8)',
    title: 'NE555  DIP-8  (notch up)',
    left: ['1  GND', '2  TRIG', '3  OUT', '4  RESET'],
    right: ['8  VCC', '7  DISCH', '6  THRES', '5  CTRL'],
  },
  {
    name: 'LM358 / TL072 dual op-amp',
    title: 'LM358 / TL072 / NE5532  DIP-8',
    left: ['1  OUT A', '2  IN- A', '3  IN+ A', '4  V- / GND'],
    right: ['8  V+', '7  OUT B', '6  IN- B', '5  IN+ B'],
  },
  {
    name: '74HC595 shift reg (DIP-16)',
    title: '74HC595  DIP-16',
    left: ['1  QB', '2  QC', '3  QD', '4  QE', '5  QF', '6  QG', '7  QH', '8  GND'],
    right: ['16  VCC', '15  QA', '14  SER (data)', '13  /OE', '12  RCLK (latch)', '11  SRCLK (clock)', '10  /SRCLR', '9  QH\''],
  },
  {
    name: 'ULN2003 driver (DIP-16)',
    title: 'ULN2003  DIP-16',
    left: ['1  IN1', '2  IN2', '3  IN3', '4  IN4', '5  IN5', '6  IN6', '7  IN7', '8  GND'],
    right: ['16  OUT1', '15  OUT2', '14  OUT3', '13  OUT4', '12  OUT5', '11  OUT6', '10  OUT7', '9  COM (diodes)'],
  },
  {
    name: '7805 regulator (TO-220)',
    title: '78xx  TO-220  (front, pins down)',
    left: ['1  IN', '2  GND', '3  OUT'],
    right: ['Tab = GND', '', 'Caps: 330 nF in,', '100 nF out'],
  },
  {
    name: 'LM317 adj. reg (TO-220)',
    title: 'LM317  TO-220  (front, pins down)',
    left: ['1  ADJ', '2  OUT', '3  IN'],
    right: ['Tab = OUT', '', 'Vout = 1.25 V', 'x (1 + R2/R1)'],
  },
  {
    name: 'AMS1117 LDO (SOT-223)',
    title: 'AMS1117  SOT-223  (front)',
    left: ['1  GND / ADJ', '2  OUT', '3  IN'],
    right: ['Tab = OUT', '', 'Needs 10 uF', 'on output'],
  },
  {
    name: 'BC547 NPN (TO-92)',
    title: 'BC547 / BC557  TO-92',
    left: ['Flat side facing you,', 'pins down, left to right:'],
    right: ['C   B   E'],
  },
  {
    name: '2N3904 / 2N2222 NPN (TO-92)',
    title: '2N3904 / 2N3906 / PN2222  TO-92',
    left: ['Flat side facing you,', 'pins down, left to right:'],
    right: ['E   B   C'],
  },
  {
    name: 'IRLZ44N MOSFET (TO-220)',
    title: 'IRLZ44N / IRF540  TO-220',
    left: ['1  GATE', '2  DRAIN', '3  SOURCE'],
    right: ['Tab = DRAIN', '', 'Logic level:', 'IRLZ44N only'],
  },
];

export interface Card { name: string; title: string; body: string; }

export const FORMULAS: Card[] = [
  {
    name: "Ohm's law & power",
    title: "Ohm's law & power",
    body: 'U = R x I\nI = U / R\nR = U / I\n\nP = U x I = I^2 x R = U^2 / R',
  },
  {
    name: 'Voltage divider',
    title: 'Voltage divider',
    body: 'Uout = Uin x R2 / (R1 + R2)\n\nR2 is the resistor to GND.\nLoad current must be << divider current.',
  },
  {
    name: 'Series & parallel R',
    title: 'Series & parallel',
    body: 'Series:   R = R1 + R2 + ...\nParallel: R = R1 x R2 / (R1 + R2)\n\nCapacitors: the other way round.',
  },
  {
    name: 'RC time constant',
    title: 'RC circuit',
    body: 't = R x C\n1 t = 63 %,  5 t = ~99 % charged\n\nCut-off frequency:\nfc = 1 / (2 x pi x R x C)',
  },
  {
    name: 'Ceramic cap codes',
    title: 'Capacitor codes (pF)',
    body: '220 = 22 pF      101 = 100 pF\n102 = 1 nF       103 = 10 nF\n104 = 100 nF     474 = 470 nF\n105 = 1 uF       106 = 10 uF',
  },
];

export const DEFAULT_CHECKLIST = [
  'Visual check: burnt parts, cracks, bulging caps, cold joints',
  'Check supply: polarity and voltage at the input connector',
  'Measure resistance VCC to GND (power off) - short?',
  'Power up with current limit on the lab supply',
  'Measure all rails (e.g. 5 V, 3.3 V) at the regulators',
  'Thermal check: finger / thermal camera on ICs',
  'Check clock / crystal and reset line',
  'Replace faulty part, clean flux with IPA',
  'Final test and fill in the repair report',
];

export interface LedType { name: string; vf: number; }
export const LEDS: LedType[] = [
  { name: 'Red (Vf 2.0 V)', vf: 2.0 },
  { name: 'Yellow / orange (2.1 V)', vf: 2.1 },
  { name: 'Green, old (2.2 V)', vf: 2.2 },
  { name: 'Green, bright (3.0 V)', vf: 3.0 },
  { name: 'Blue (3.1 V)', vf: 3.1 },
  { name: 'White (3.1 V)', vf: 3.1 },
  { name: 'IR (1.3 V)', vf: 1.3 },
];

export const SUPPLIES = [3.3, 5, 9, 12, 24];
