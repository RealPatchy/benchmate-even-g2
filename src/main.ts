import {
  EvenAppBridge,
  OsEventTypeList,
  StartUpPageCreateResult,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import {
  bands4, bands5, DECADES, E12, formatOhms, ledResistor, ohms, powerRating, smd3, smd4,
} from './electronics';
import { DEFAULT_CHECKLIST, FORMULAS, LEDS, PINOUTS, SUPPLIES } from './content';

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

function push(s: Screen) { stack.push(s); void render(); }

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
    title: 'BenchMate  -  electronics at a glance',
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
      `swipe = next/prev value   ${HINT}`,
    ].join('\n'),
  };
}

function resistorDetail(idx: number) {
  const s: TextScreen = { kind: 'text', title: '', body: '' };
  let i = idx;
  const set = () => Object.assign(s, resistorText(RES_VALUES[i]));
  set();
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
