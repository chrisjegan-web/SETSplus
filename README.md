# SETS+

A single-file fitness PWA — lift, run, stretch, and a plan that ties them together. Built for personal use, to replace Hevy, Bend and a Couch-to-5K app with one thing.

Everything is in `index.html`: all HTML, CSS and JavaScript inline, no frameworks, no build step, no backend. State lives in `localStorage`, so the app works offline and your data never leaves the device.

## The app

| | |
|---|---|
| **Today** | Answers *what now?* — a planned session, a program you're part-way through, your last lift offered again, or the three activities. |
| **Lift** | 318 exercises, six single workouts and six muscle-group days, three programs, a custom builder. Rep ranges with double progression, prefill from history, per-equipment weight steps. |
| **Run** | Couch to 5K and Couch to 10K, properly encoded. Wall-clock interval timing that survives iOS throttling, GPS distance, voice cues, matched cool-down. |
| **Stretch** | 63 stretches reviewed against published PT and ACSM guidance, nine body areas, named routines, six life-moment collections, bilateral ring timer. |
| **Plan** | A continuous agenda anchored to today. Lay a program across a calendar, repeat a session, move or push what you missed. |

## Running it

Open `index.html` in a browser, or add it to an iPhone home screen for the full-screen PWA. No server needed.

The deployed copy is this file at the repository root.

## Verification

Four tools gate every change. All four must pass before anything ships.

```bash
# extract the script block once
python3 -c "import re;s=open('index.html').read();open('extracted.js','w').write(re.search(r'<script>(.*?)</script>',s,re.S).group(1))"

node --check extracted.js          # JS syntax
python3 check.py index.html        # structure: undefined calls, dead CSS vars,
                                   # unstyled classes, duplicate IDs, orphaned handlers
python3 audit.py index.html        # stretch library provenance and bilateral sanity
                                   # -> expect 63 reviewed, 0 unverified

cat run-harness/prelude.js extracted.js run-harness/tests.js > combined.js
node combined.js                   # -> ALL 467 HARNESS CHECKS PASS
```

`check.py` needs `tinycss2` (`pip install tinycss2`). Nothing else has dependencies.

The harness fakes a DOM, `localStorage`, GPS, wake lock, audio, speech and a controllable clock, so the real app code can be driven and its state machines ticked without a browser. See `run-harness/README.txt` for the API — in particular `advance(n, false)` followed by `tick()`, which simulates iOS throttling the timer in your pocket and asserts the engine catches up through every missed interval in one tick.

## Working on it

`SETSPLUS-V2-HANDOFF.md` is the thing to read first. It carries the architecture, the standing coding rules, the decisions already made and why, and what's open. It exists because a session once ended without one and most of the next session went on reconstructing what had been lost.

Two rules worth stating here:

**No second way to do the same thing.** Every real problem found in review was a duplicate model, not a long file — two program systems in Lift with one orphaned, a superseded list beside the landing tiles, four competing answers to "what am I doing today". Before adding a model, delete the one it replaces.

**A green assertion is not a working feature.** The harness has twice been green over something broken: once checking that no *wrong* weekday was used while a whole training day was being deleted, once matching `0kg × 1` as if it were a real logged set. Assert on parsed values, not substrings, and check that the right thing *survives*, not just that the wrong thing is absent.
