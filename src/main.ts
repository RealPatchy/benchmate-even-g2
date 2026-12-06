import {
  AudioInputSource,
  EvenAppBridge,
  OsEventTypeList,
  StartUpPageCreateResult,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import {
  bands4, bands5, DECADES, E12, formatOhms, ledResistor, ohms, powerRating, smd3, smd4,
} from './electronics';
import { DEFAULT_CHECKLIST, FORMULAS, LEDS, PINOUTS, SUPPLIES } from './content';
import { parseCommand, Command } from './voice';
import { newVad, vadDone, vadStep } from './audio';

declare const __STT_URL__: string;

// ---------------------------------------------------------------------------
// Screen model
// ---------------------------------------------------------------------------

type Input = 'click' | 'up' | 'down' | 'double';

interface ListScreen {
  kind: 'list';
  title: string;
  items: string[];
  select: (index: number) => void;
}

interface TextScreen {
  kind: 'text';
  title: string;
  body: string;
  /** Optional handler for click / up / down. Return true if handled. */
  input?: (i: Input) => boolean;
}

interface ColumnsScreen {
  kind: 'columns';
  title: string;
  left: string;
  right: string;
}

type Screen = ListScreen | TextScreen | ColumnsScreen;

const W = 576;
const H = 288;
const TITLE_H = 40;
const HINT = 'double-tap = back';

let bridge: EvenAppBridge | null = null;
const stack: Screen[] = [];
let started = false;
let checklist: string[] = [...DEFAULT_CHECKLIST];

const log = (...a: unknown[]) => console.log('[BenchMate]', ...a);

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function titleText(title: string) {
  return {
    xPosition: 8, yPosition: 0, width: W - 16, height: TITLE_H,
    containerID: 1, containerName: 'title', zOrderIndex: 1,
    content: title, isEventCapture: 0,
  };
}

function containersFor(s: Screen) {
  if (s.kind === 'list') {
    return {
      containerTotalNum: 2,
      textObject: [titleText(s.title)],
      listObject: [{
        xPosition: 0, yPosition: TITLE_H, width: W, height: H - TITLE_H,
        containerID: 2, containerName: 'list', zOrderIndex: 2,
        borderWidth: 0, paddingLength: 4,
        itemContainer: {
          itemCount: s.items.length,
          itemWidth: W - 16,
          isItemSelectBorderEn: 1,
          itemName: s.items,
        },
        isEventCapture: 1,
      }],
    };
  }
  if (s.kind === 'text') {
    return {
      containerTotalNum: 2,
      textObject: [
        titleText(s.title),
        {
          xPosition: 8, yPosition: TITLE_H, width: W - 16, height: H - TITLE_H,
          containerID: 2, containerName: 'body', zOrderIndex: 2,
          borderWidth: 1, borderColor: 5, borderRadius: 6, paddingLength: 8,
          content: s.body, isEventCapture: 1,
        },
      ],
    };
  }
  const colW = (W - 24) / 2;
  return {
    containerTotalNum: 3,
    textObject: [
      titleText(s.title),
      {
        xPosition: 8, yPosition: TITLE_H, width: colW, height: H - TITLE_H,
        containerID: 2, containerName: 'left', zOrderIndex: 2,
        content: s.left, isEventCapture: 1,
      },
      {
        xPosition: 16 + colW, yPosition: TITLE_H, width: colW, height: H - TITLE_H,
        containerID: 3, containerName: 'right', zOrderIndex: 3,
        content: s.right, isEventCapture: 0,
      },
    ],
  };
}

async function render() {
  if (!bridge) return;
  const s = stack[stack.length - 1];
  const c = containersFor(s);
  if (!started) {
    const res = await bridge.createStartUpPageContainer(c as any);
    started = res === StartUpPageCreateResult.success;
    log('startup', res);
  } else {
    const ok = await bridge.rebuildPageContainer(c as any);
    if (!ok) log('rebuild failed for', s.title);
  }
  mirror(s);
}

/** Update only the body text of the current text screen (no flicker). */
async function updateBody(s: TextScreen) {
  mirror(s);
  if (!bridge) return;
  await bridge.textContainerUpgrade({ containerID: 2, containerName: 'body', content: s.body } as any);
  await bridge.textContainerUpgrade({ containerID: 1, containerName: 'title', content: s.title } as any);
}

let batching = false;
function push(s: Screen) { stack.push(s); if (!batching) void render(); }

/** Replace the whole navigation stack in one go (one rebuild on the glasses). */
function navigate(build: () => void) {
  stack.length = 0;
  stack.push(home());
  batching = true;
  try { build(); } finally { batching = false; }
  void render();
}

/** Temporarily replace the title line (used for voice status). */
async function setTitle(text: string) {
  const el = document.getElementById('voice-status');
  if (el) el.textContent = text;
  if (!bridge || !started) return;
  await bridge.textContainerUpgrade({ containerID: 1, containerName: 'title', content: text } as any);
}

async function restoreTitle() {
  const top = stack[stack.length - 1];
  if (top) await setTitle(top.title);
}

function back() {
  if (stack.length > 1) { stack.pop(); void render(); return; }
  // At home: let the system decide (shows exit confirmation)
  void bridge?.shutDownPageContainer(1);
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

function home(): ListScreen {
  return {
    kind: 'list',
    title: 'BenchMate  -  hold to speak a value',
    items: ['Resistor colour code', 'LED series resistor', 'Pinouts', 'Repair checklist', 'Formulas & codes'],
    select: (i) => [resistorBase, ledSupply, pinoutList, checklistScreen, formulaList][i]?.(),
  };
}

// --- Resistors --------------------------------------------------------------

const RES_VALUES: number[] = DECADES.flatMap((d) => E12.map((b) => ohms(b, d)));

function resistorBase() {
  push({
    kind: 'list',
    title: 'Resistor  -  pick E12 value',
    items: E12.map((b) => `${b.toFixed(1)}   (${formatOhms(b * 10)}, ${formatOhms(b * 1000)} ...)`),
    select: (i) => resistorDecade(E12[i]),
  });
}

function resistorDecade(base: number) {
  push({
    kind: 'list',
    title: `Resistor  -  ${base.toFixed(1)} x ?`,
    items: DECADES.map((d) => formatOhms(ohms(base, d))),
    select: (i) => resistorDetail(RES_VALUES.indexOf(ohms(base, DECADES[i]))),
  });
}

export function resistorText(r: number): { title: string; body: string } {
  const b4 = bands4(r);
  const b5 = bands5(r);
  return {
    title: `Resistor  ${formatOhms(r)}`,
    body: [
      `4-band 5%:  ${b4 ? b4.join(' - ') : 'n/a'}`,
      `5-band 1%:  ${b5 ? b5.join(' - ') : 'n/a'}`,
      `SMD:  ${smd3(r) ?? 'n/a'}  (E24)     ${smd4(r) ?? 'n/a'}  (E96)`,
      '',
      `swipe = next/prev   hold = speak   ${HINT}`,
    ].join('\n'),
  };
}

function nearestIndex(r: number): number {
  let best = 0;
  RES_VALUES.forEach((v, i) => { if (Math.abs(Math.log(v / r)) < Math.abs(Math.log(RES_VALUES[best] / r))) best = i; });
  return best;
}

function resistorDetail(idx: number, exact?: number) {
  const s: TextScreen = { kind: 'text', title: '', body: '' };
  let i = idx;
  const set = () => Object.assign(s, resistorText(RES_VALUES[i]));
  if (exact !== undefined) Object.assign(s, resistorText(exact));
  else set();
  s.input = (inp) => {
    if (inp === 'down' && i < RES_VALUES.length - 1) i++;
    else if (inp === 'up' && i > 0) i--;
    else return inp === 'click';
    set();
    void updateBody(s);
    return true;
  };
  push(s);
}

// --- LED --------------------------------------------------------------------

function ledSupply() {
  push({
    kind: 'list',
    title: 'LED resistor  -  supply voltage',
    items: SUPPLIES.map((v) => `${v} V`),
    select: (i) => ledType(SUPPLIES[i]),
  });
}

function ledType(v: number) {
  push({
    kind: 'list',
    title: `LED resistor  -  ${v} V  -  LED colour`,
    items: LEDS.map((l) => l.name),
    select: (i) => ledResult(v, i),
  });
}

export function ledText(v: number, ledIndex: number): { title: string; body: string } {
  const led = LEDS[ledIndex];
  const lines = [20, 10, 2].map((mA) => {
    const r = ledResistor(v, led.vf, mA);
    if (!r) return `${mA} mA:  supply too low`;
    return `${mA} mA:  ${formatOhms(r.chosen)}  -> ${r.realmA.toFixed(1)} mA, ${powerRating(r.powermW)}`;
  });
  return {
    title: `LED  ${v} V  /  ${led.name.split(' (')[0]}  Vf ${led.vf} V`,
    body: [...lines, '', `Next E24 value up.   ${HINT}`].join('\n'),
  };
}

function ledResult(v: number, ledIndex: number) {
  push({ kind: 'text', ...ledText(v, ledIndex) });
}

// --- Pinouts / formulas -----------------------------------------------------

function pinoutList() {
  push({
    kind: 'list',
    title: 'Pinouts',
    items: PINOUTS.map((p) => p.name),
    select: (i) => {
      const p = PINOUTS[i];
      push({ kind: 'columns', title: p.title, left: p.left.join('\n'), right: p.right.join('\n') });
    },
  });
}

function formulaList() {
  push({
    kind: 'list',
    title: 'Formulas & codes',
    items: FORMULAS.map((f) => f.name),
    select: (i) => push({ kind: 'text', title: FORMULAS[i].title, body: FORMULAS[i].body }),
  });
}

// --- Checklist --------------------------------------------------------------

export function checklistText(steps: string[], i: number): { title: string; body: string } {
  if (i >= steps.length) {
    return { title: `Repair checklist  -  done`, body: `All ${steps.length} steps done.\n\ntap = start again   ${HINT}` };
  }
  return {
    title: `Repair checklist  -  step ${i + 1} / ${steps.length}`,
    body: `${steps[i]}\n\n\ntap / swipe down = next   swipe up = back`,
  };
}

function checklistScreen() {
  const steps = checklist.length ? checklist : DEFAULT_CHECKLIST;
  let i = 0;
  const s: TextScreen = { kind: 'text', ...checklistText(steps, 0) };
  s.input = (inp) => {
    if (inp === 'click' || inp === 'down') i = i >= steps.length ? 0 : i + 1;
    else if (inp === 'up') i = Math.max(0, i - 1);
    Object.assign(s, checklistText(steps, i));
    void updateBody(s);
    return true;
  };
  push(s);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function toInput(t: OsEventTypeList | undefined): Input | null {
  switch (t ?? OsEventTypeList.CLICK_EVENT) { // CLICK (0) is often omitted on the wire
    case OsEventTypeList.CLICK_EVENT: return 'click';
    case OsEventTypeList.SCROLL_TOP_EVENT: return 'up';
    case OsEventTypeList.SCROLL_BOTTOM_EVENT: return 'down';
    case OsEventTypeList.DOUBLE_CLICK_EVENT: return 'double';
    default: return null;
  }
}

let lastInputAt = 0;

function handleEvent(ev: any) {
  if (ev.audioEvent) { onAudio(ev.audioEvent.audioPcm); return; }
  const any = ev.listEvent ?? ev.textEvent ?? ev.sysEvent;
  if (any?.eventType === OsEventTypeList.LONG_PRESS_EVENT) { void startVoice(); return; }
  if (any?.eventType === OsEventTypeList.LONG_PRESS_RELEASE_EVENT) { onRelease(); return; }
  if (ev.sysEvent?.eventType === OsEventTypeList.FOREGROUND_ENTER_EVENT) { void render(); return; }
  if (ev.sysEvent?.eventType === OsEventTypeList.DOUBLE_CLICK_EVENT) { back(); return; }

  const top = stack[stack.length - 1];
  let src = ev.listEvent ?? ev.textEvent;
  // Taps on a text container arrive as a bare sysEvent (CLICK = 0, omitted)
  if (!src && ev.sysEvent && top?.kind !== 'list') src = ev.sysEvent;
  if (!src) return;
  const inp = toInput(src.eventType);
  if (!inp) return;

  // Debounce: some hosts deliver the same gesture twice
  const now = Date.now();
  if (now - lastInputAt < 120) return;
  lastInputAt = now;

  if (recording && inp === 'click') { void stopVoice(); return; }
  if (inp === 'double') { back(); return; }

  const s = stack[stack.length - 1];
  if (s.kind === 'list' && ev.listEvent && inp === 'click') {
    let idx = ev.listEvent.currentSelectItemIndex;
    if (idx === undefined || idx === null) {
      const byName = s.items.indexOf(ev.listEvent.currentSelectItemName);
      idx = byName >= 0 ? byName : 0;
    }
    s.select(idx);
  } else if (s.kind === 'text' && s.input) {
    s.input(inp);
  }
}


// ---------------------------------------------------------------------------
// Voice: hold the temple / ring, speak, release
// ---------------------------------------------------------------------------

const STT_URL = new URLSearchParams(location.search).get('stt') || __STT_URL__;
const MAX_RECORD_MS = 8000;
const MAX_BYTES = 16000 * 2 * 8;
const NO_AUDIO_MS = 3000;      // mic never delivered anything
const NO_SPEECH_MS = 6000;     // hands-free: nobody said anything
let recording = false;
let handsFree = false;         // release came early: keep listening until a pause
let chunks: Uint8Array[] = [];
let recordTimer: ReturnType<typeof setTimeout> | undefined;
let noAudioTimer: ReturnType<typeof setTimeout> | undefined;
let vad = newVad();
let micT0 = 0;
let peak = 0;

function diag(text: string) {
  const el = document.getElementById('mic-diag');
  if (el) el.textContent = text;
}

function onAudio(pcm: Uint8Array | number[] | undefined) {
  if (!recording || !pcm) return;
  const chunk = pcm instanceof Uint8Array ? pcm : Uint8Array.from(pcm);
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total >= MAX_BYTES) { void stopVoice(); return; } // 8 s of 16 kHz s16le
  const first = chunks.length === 0;
  chunks.push(chunk);
  const level = vadStep(vad, chunk);
  peak = Math.max(peak, level);
  diag(`Mic: ${chunks.length} chunks, level ${Math.round(level)} (peak ${Math.round(peak)})${vad.speech ? ', speech heard' : ''}`);
  if (first) {
    clearTimeout(noAudioTimer);
    log('mic ready after', Date.now() - micT0, 'ms');
    void setTitle(handsFree ? 'Speak now...  I stop when you pause' : 'Speak now...  release when done');
  }
  if (handsFree && vadDone(vad)) void stopVoice();
  else if (handsFree && !vad.speech && vad.elapsedMs > NO_SPEECH_MS) void stopVoice();
}

/** Wrap raw PCM s16le 16 kHz mono into a WAV file. */
export function toWav(pcm: Uint8Array, rate = 16000): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const str = (o: number, t: string) => { for (let i = 0; i < t.length; i++) out[o + i] = t.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

async function startVoice() {
  if (recording || !bridge) return;
  recording = true;
  handsFree = false;
  chunks = [];
  vad = newVad();
  peak = 0;
  micT0 = Date.now();
  diag('Mic: starting...');
  // Open the mic first; "speak now" appears only once audio actually flows,
  // otherwise the first word gets lost while the mic is still starting.
  await setTitle('Mic starting...');
  try { await bridge.audioControl(true, AudioInputSource.Glasses); } catch (e) { log('mic', e); diag(`Mic error: ${e}`); }
  recordTimer = setTimeout(() => void stopVoice(), MAX_RECORD_MS);
  noAudioTimer = setTimeout(() => {
    if (recording && chunks.length === 0) {
      diag('Mic: no audio at all. Simulator: check the Windows microphone permission and the input device (--aid).');
      void stopVoice();
    }
  }, NO_AUDIO_MS);
}

/** Release of the long press. A short press switches to hands-free listening. */
function onRelease() {
  if (!recording) return;
  const heldMs = Date.now() - micT0;
  if (heldMs < 1200 || !vad.speech) {
    handsFree = true;
    if (chunks.length) void setTitle('Speak now...  I stop when you pause');
    return;
  }
  void stopVoice();
}

async function stopVoice() {
  if (!recording) return;
  recording = false;
  clearTimeout(recordTimer);
  clearTimeout(noAudioTimer);
  try { await bridge?.audioControl(false); } catch { /* ignore */ }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total < 3200) { await flash('No mic audio - see phone screen'); return; }
  if (!vad.speech) { await flash('Nothing heard - speak louder or closer'); return; }
  const pcm = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { pcm.set(c, o); o += c.length; }
  await setTitle('Recognising...');
  try {
    const res = await fetch(STT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/wav', 'X-App': 'benchmate' },
      body: new Blob([toWav(pcm) as BlobPart], { type: 'audio/wav' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.status);
    await runCommand(String(data.text || ''));
  } catch (e) {
    log('stt', e);
    await flash('Voice needs internet - try again');
  }
}

async function flash(msg: string, ms = 2500) {
  await setTitle(msg);
  setTimeout(() => void restoreTitle(), ms);
}

export async function runCommand(text: string) {
  const heard = document.getElementById('heard');
  if (heard) heard.textContent = text ? `"${text}"` : '';
  const c: Command = parseCommand(text);
  log('command', text, c);
  switch (c.type) {
    case 'resistor':
      navigate(() => resistorDetail(nearestIndex(c.ohms), c.ohms));
      return;
    case 'led':
      navigate(() => {
        ledSupply();
        if (c.volts !== undefined) {
          ledType(c.volts);
          if (c.led !== undefined) ledResult(c.volts, c.led);
        }
      });
      return;
    case 'pinout':
      navigate(() => {
        pinoutList();
        if (c.index >= 0) {
          const p = PINOUTS[c.index];
          push({ kind: 'columns', title: p.title, left: p.left.join('\n'), right: p.right.join('\n') });
        }
      });
      return;
    case 'formula':
      navigate(() => {
        formulaList();
        push({ kind: 'text', title: FORMULAS[c.index].title, body: FORMULAS[c.index].body });
      });
      return;
    case 'checklist':
      navigate(() => checklistScreen());
      return;
    case 'home':
      navigate(() => { /* home only */ });
      return;
    default:
      await flash(text ? `Not understood: ${text.slice(0, 40)}` : 'Nothing heard - try again');
  }
}

// ---------------------------------------------------------------------------
// Phone UI (the WebView page itself)
// ---------------------------------------------------------------------------

function mirror(s: Screen) {
  const el = document.getElementById('mirror');
  if (!el) return;
  let body = '';
  if (s.kind === 'list') body = s.items.map((x) => `• ${x}`).join('\n');
  else if (s.kind === 'text') body = s.body;
  else body = `${s.left}\n\n${s.right}`;
  el.textContent = `${s.title}\n${'─'.repeat(28)}\n${body}`;
}

async function loadChecklist() {
  let raw = '';
  try { raw = bridge ? await bridge.getLocalStorage('checklist') : localStorage.getItem('checklist') ?? ''; } catch { /* ignore */ }
  if (raw) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length) checklist = arr.map(String);
    } catch { /* ignore */ }
  }
  const ta = document.getElementById('steps') as HTMLTextAreaElement | null;
  if (ta) ta.value = checklist.join('\n');
}

async function saveChecklist() {
  const ta = document.getElementById('steps') as HTMLTextAreaElement;
  const steps = ta.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 40);
  checklist = steps.length ? steps : [...DEFAULT_CHECKLIST];
  const raw = JSON.stringify(checklist);
  try { if (bridge) await bridge.setLocalStorage('checklist', raw); else localStorage.setItem('checklist', raw); } catch { /* ignore */ }
  const st = document.getElementById('saved');
  if (st) { st.textContent = `Saved ${checklist.length} steps`; setTimeout(() => (st.textContent = ''), 2000); }
}

function wirePhoneUi() {
  const cmd = document.getElementById('cmd') as HTMLInputElement | null;
  const go = () => { if (cmd && cmd.value.trim()) { void runCommand(cmd.value.trim()); cmd.value = ''; } };
  document.getElementById('go')?.addEventListener('click', go);
  cmd?.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  document.getElementById('save')?.addEventListener('click', () => void saveChecklist());
  document.getElementById('reset')?.addEventListener('click', () => {
    (document.getElementById('steps') as HTMLTextAreaElement).value = DEFAULT_CHECKLIST.join('\n');
    void saveChecklist();
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function main() {
  wirePhoneUi();
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 4000));
  bridge = await Promise.race([waitForEvenAppBridge(), timeout]);
  const status = document.getElementById('status');
  if (!bridge) {
    if (status) status.textContent = 'Not connected - open this inside the Even app';
    await loadChecklist();
    mirror(home());
    return;
  }
  if (status) status.textContent = 'Running on your Even G2';
  await loadChecklist();
  bridge.onEvenHubEvent(handleEvent);
  stack.push(home());
  await render();
}

void main();
