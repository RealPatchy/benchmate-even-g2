# BenchMate for Even G2

Hands-free electronics reference for the workbench, built for the
[Even Realities G2](https://www.evenrealities.com) smart glasses and the Even Hub.

When you solder or repair a board, both hands are busy and the datasheet is on a
screen somewhere else. BenchMate puts the answers in your line of sight and is
driven entirely by the temple touchpad or the R1 ring.

![Screens](BenchMate-showcase.png)

## Features

| Screen | What it does |
|---|---|
| Resistor colour code | Pick any E12 value from 0.1 Ω to 8.2 MΩ → 4-band and 5-band colours plus 3-digit (E24) and 4-digit (E96) SMD codes. Swipe to step to the next/previous value. |
| LED series resistor | Supply (3.3 / 5 / 9 / 12 / 24 V) × LED colour → next E24 resistor for 20, 10 and 2 mA, real current and recommended power rating. |
| Pinouts | NE555, LM358/TL072, 74HC595, ULN2003, 78xx, LM317, AMS1117, BC547, 2N3904, IRLZ44N. |
| Repair checklist | Step-by-step board repair procedure; tap = next step. The steps can be edited in the phone UI and are stored with `setLocalStorage`. |
| Formulas & codes | Ohm's law, power, voltage divider, series/parallel, RC, ceramic capacitor codes. |
| **Voice commands** (v1.1) | Hold the temple touchpad or R1 ring, speak, release: "4.7 k", "4k7", "vier komma sieben Kilo", "LED 12 volt blue", "LM358", "Checkliste". English and German, digits or spoken numbers. |

Controls: swipe = move, tap = select / next, double-tap = back, **hold = speak**.
A short press also starts listening: speak, then pause - BenchMate stops by itself (simple voice-activity detection, `src/audio.ts`). A tap ends listening early.
The phone screen also has a text box that accepts the same commands.

## Voice architecture

```
G2 mic (PCM 16 kHz) --hold/release--> WAV --> Cloudflare Worker (worker/) --> Workers AI Whisper
                                                                              |
glasses <-- navigate to screen <-- command parser (src/voice.ts) <-- transcript
```

The worker stores no audio. Test it with the spoken clips in `test/fixtures/` ("4.7 k", "vier komma sieben Kilo Ohm", "blue LED twelve volt", "LM358") - all four come back correctly from Whisper. Deploy your own with `cd worker && npx wrangler deploy`
and build the app with `STT_URL=https://your-host/stt npm run build`.

## Troubleshooting voice in the simulator

- Title stays at "Mic starting..." / phone screen says "no audio at all": the simulator gets nothing from your microphone.
  Windows: Settings > Privacy > Microphone > allow desktop apps. List devices with
  `npx evenhub-simulator --list-audio-input-devices` and pick one with `--aid <ID>`.
- The phone screen shows live mic levels ("Mic: 23 chunks, level 1200") to check the input.

## Development

```bash
npm install
npm test          # unit tests (electronics maths + voice command parser)
npm run typecheck
npm run build     # bundles src/ into dist/
npm run dev       # serves dist/ on :5173
npm run sim       # opens it in the Even Hub simulator
npm run pack      # creates BenchMate.ehpk
```

Sideload to real glasses: `npm run dev`, then `npx evenhub qr` and scan the code
in the Even app (developer mode).

## Notes on the Even Hub event model (learned the hard way)

- `CLICK_EVENT` (0) is omitted on the wire, so a list click arrives without `eventType`,
  and item index 0 arrives without `currentSelectItemIndex`.
- A tap on a text container arrives as a bare `sysEvent`, not as a `textEvent`.
- Double-tap arrives as `sysEvent` with `eventType: 3`.
- Swipes on a text container arrive as `textEvent` with `SCROLL_TOP` (1) / `SCROLL_BOTTOM` (2).
- Long press / release arrive as `LONG_PRESS_EVENT` (9) / `LONG_PRESS_RELEASE_EVENT` (10) on list, text or sys events.
- Simulator tip: `--aid alsa:null` floods the app with zero samples faster than real time and can crash
  the simulator. Use a PulseAudio null sink (`pactl load-module module-null-sink`) and `--aid alsa:pulse`,
  then `paplay` an `espeak-ng` WAV into it for realistic voice tests.

## Author

Sven "Patchy" Gobeli — electronics apprentice (Switzerland) · info@patchy.ch

MIT licence.
