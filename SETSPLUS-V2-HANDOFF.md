# SETS+ V2 — Handoff & Working Doc

**Last updated:** the "outdoor legibility + Lift usability" session (23 Aug 2026). Toolchain recovered, then rebuilt the Lift session screen around real on-device feedback.
**Working file:** `setsplus-v2.html` (single-file PWA, **6,062 lines, ~600 KB** with 2 embedded images + the exercise library)
**This is V2** — a cleaner ground-up rebuild, *separate* from the older `setsplus-app.html` / `SETSPLUS-PROGRESS-LOG.md` V1 codebase. Don't conflate them.

---

## 0. WHAT THIS APP IS (orientation for a fresh session)

- **For Chris, his family and friends. NOT a commercial product.** No monetisation, no "freemium," no growth features. Build for quality and personal use.
- **Single HTML file.** All HTML/CSS/JS inline, no frameworks, no build step. localStorage + Cache API. Every architecture decision must work within one file.
- **Replaces:** Hevy (lift tracking) + Bend (stretching) + a Couch-to-5K app.
- **Five locked tabs:** Today · Lift · Run · Stretch · Plan.
- **Design philosophy:** "the interface IS the decision." Calm, minimal, uncluttered. Ease / simplicity / user-enjoyment over feature-completeness. Bend is the north star.
- **Core through-line:** every workout → a matched stretch.
- **Line budget:** ~6,000 lines is the soft ceiling (raised from 5,000 once Lift landed — the number is a legibility tripwire, NOT a technical limit; V1 became unmaintainable at ~16,400). **Currently 6,062.** A trim pass confirmed the file is lean, not bloated: the only dead weight was one empty CSS rule. The real metric is "does this stay legible?", not the line count — the 318-exercise library proved that (full value, ~22 lines via compact encoding, §1b). Keep new work compact; raise the cap again only with the same deliberate check. The Plan rebuild since the last doc cost ~466 lines for a whole tab, which is the right ratio.

---

## 1. CURRENT STATE BY TAB

### Stretch — DEEP, essentially done
(Unchanged this session. 63 stretches, 0 unsourced, composite-keyed `Category|Name`. Collections grid + by-area + programs-per-area, calm Bend-like session screen, get-ready mirrors hold layout, continuous bilateral timer, Voice/Tones/Silent, confirmation-based swap flow, common-name aliases. Image pipeline proven & deferred — see §4. `audit.py` = 63 reviewed / 0 unverified.)

### Run — COMPLETE ✅
The Couch-to-5K replacement, now fully built and then some. Three session types on one drift-proof engine, plus a program framework.

**Session types**
- **Guided programs** (C25K, C210K) — walk/run intervals or continuous runs, per-(week,day), with a 5-min walk warm-up + 5-min cool-down baked in as segments.
- **Free run / walk** — open-ended, with an optional time or distance target (set on a pre-screen).
- All three finish into the **matched cool-down** (`doStartStretch('post-run')`, the same path the Today match-banner uses; `POST_STRETCH` maps run/walk/c25k/c210k → lower).

**Programs**
- **Couch to 5K** — canonical NHS/Cool-Running structure, encoded per-(w,d) because weeks 5–6 diverge (the 20-min continuous-run jump). `c25kIntervals(w,d)` / `c25kSegments(w,d)`.
- **Couch to 10K** — the established 9-week C25K→10K *bridge* (assumes you can run 30 min; sourced from Motera "Option B" / Bridge-to-10K). All continuous easy runs building 30 → ~58 min, then a taper into a **distance-target 10K** on race day. `C210K` const + `c210kSegments(w,d)`. Days carry `{m:minutes, e:easyFlag}` or `{race:1}`.
- **Program registry:** `RUN_PROGRAMS` (object keyed `c25k`/`c210k`; fields name/short/icon/weeks/blurb/weekKey/dayKey/note/gatedBy). ⚠️ **NAME CLASH LESSON:** Lift already has `const PROGRAMS = [...]` (an *array* of strength splits). The run registry is deliberately `RUN_PROGRAMS` to avoid a duplicate-const crash. Watch for this kind of collision when building Lift.
- **Per-program progress**, independent: `progOf(pid)` / `saveProg(pid,w,d)` / `progComplete(pid)`, stored in `sp_<pid>_week` / `sp_<pid>_day`. Running one program never touches another's pointer.
- **Progress guard:** completing a session only advances the pointer when it's your *current* (w,d) — replaying an old day or previewing a future one logs but doesn't shuffle you.
- **Graduation handoff:** finishing 5K W9 D3 → `progComplete('c25k')` → a dismissible graduation card appears in the Programs list offering 10K (dismissal in `sp_grad_dismissed`). 10K is also always listed, with a "best once you can run 30 min" note (soft, not a hard gate).
- **Half-marathon** can slot into `RUN_PROGRAMS` later with zero new screens.

**Session engine (`RS` state object)**
- `mode` = `'program'` | `'free'`; `program` = pid; `type` = pid/`run`/`walk`; `phase` = `setup`|`ready`|`active`|`complete`; `segs`, `si`, `target {kind,value}`, `dist`, `gps`, `wakeLock`, `originTab`, `blockIdx`, `logged`.
- **Timing is wall-clock anchored, NOT a decrementing counter.** Segment boundaries accumulate on an absolute timeline (`segEndAt += next.s*1000`), so one tick after an iOS background throttle catches up through *every* missed segment (or finishes) instead of crawling one-per-second. `getElapsed()` is pause-aware.
- **Wake Lock** keeps the screen (and therefore timer + GPS) alive; re-acquired on `visibilitychange`. Honest limitation: iOS PWAs get no background location, so screen must stay on. Accuracy is companion-grade (±5–10 m), not Garmin.
- **GPS layer** decorates but is optional (workout runs fine without it): `watchPosition` → `onFix` accumulates `haversine`, rejecting junk (accuracy > 40 m) and teleport spikes (jumps > 75 m). Distance-target auto-finish reuses this (free-run dist target + race day).
- **Cues (hands-free, so you don't need to look at the phone):**
  - **~5s spoken heads-up before each change** — `nextCue(nextSeg)` says "Get ready to run" / "Get ready to walk" / "Almost there, cool-down next". Fires once per segment (`RS.headsUp` flag) at `remain===5`.
  - **At the change:** `segCue(seg)` speaks "Run now" / "Walk now" / "Cool down walk" / "Last one, run now".
  - **Attention tones:** `runTone(freq,ms)` (new — plays in Voice AND Tones, i.e. anything but Silent) fires at the heads-up, the 3·2·1 countdown, and the change. This is separate from the global `beep()` (Tones-only) so Voice users also get a beep to grab their ears before the words. `speak()` self-gates on the active `S.sound==='voice'`.
- **Sound is PER-ACTIVITY** (see §1a). A run session activates `S.soundRun`; a stretch session activates `S.soundStretch`.

**Screens (all reuse Stretch patterns)**
- `renderRunStart` — hero (scheduled cardio or default run) + rows: Free run · Walk · **Programs** · History.
- `renderRunProgramsList` — the Programs shelf: graduation card + a card per program (status/progress), "Half-marathon later" footer.
- `renderRunProgram` — the **week explorer**, program-aware: week chips (done ✓ / current / future), per-day summary + a **proportional run/walk segment bar** drawn from the real data, Start/Repeat any day. `setProgramWeek` / `openProgram` / `startProgram`.
- `renderRunActive` — ONE shared layout for `ready` + `active` (no drift). Two-level progress: **segmented top bar = whole session** (run/walk colours matching the explorer's day bars, with a scrim + marker showing position) and **ring = current interval**. `runTopBar` / `runOverallFrac` / `updateRunTick` (per-tick DOM by id, no full re-render).
- `renderRunSetup` (free-run target chooser) · `renderRunComplete` (metrics + matched cool-down bridge).
- Session screen id `screen-run-session`; CSS is the `rs-*` block (reuses `st-*` ring geometry: 120-viewBox r=54 circumference 339.29, `.st-ringwrap--big` 230px). Ring colours: run=`--run` blue, walk/warm/cool=`--success` teal, get-ready=`--primary` coral.
- Get-ready is an **honest immediate start** ("Start now" begins segment 0; you're already on your feet). A 3-2-1 count-in was offered and can be added if wanted.

**Deferred (Chris's calls):**
- **Today integration** — an "up next" C25K/C210K card + the graduation prompt surfacing on the Today page. **Deferred until the other tabs exist**, because Today is the aggregator and they'll shape it. (When built: a schedule-free "up next" card was the leaning option; a scheduled Mon/Wed/Fri version was the heavier alternative.)
- 10K "easy" days are labelled but mechanically just continuous runs; taper "strides/pickups" dropped (kept as tips); race day = distance-target 10K.

### 1a. Sound — PER-ACTIVITY (applies across tabs)
The Voice / Tones / Silent choice is **separate per activity** — Stretch, Run and **Lift** each remember their own. Design: two persisted prefs `S.soundStretch` / `S.soundRun` (`sp_sound_stretch` / `sp_sound_run`); `S.sound` is now a **transient "active" value** that a session sets from the right pref at start (`startStretchSession` → `S.soundStretch`; `startProgramSession`/`startRunSession` → `S.soundRun`). The low-level `speak()` / `beep()` / `runTone()` read `S.sound` unchanged, so no churn there. Both default **Voice** (seeded from any old global `sp_sound`). Settings shows two rows. **When adding cues to a tab, set `S.sound` from the relevant pref at session start.** ✅ **Lift now does this** — `S.soundLift` (`sp_sound_lift`), set in `showRestTimer`, three Settings rows total. **Warmup still has none** — add `S.soundWarmup` on the same pattern when it's rebuilt. Also remember `splashClick()` mutes only when **all** prefs are silent; add any new pref to that guard.

### Lift — BUILT ✅
Presets, programs, the live workout engine, the custom builder and the full exercise library are all in.

**Landing (`renderLiftStart`) — browse-first, NO hero.** Deliberate decision: "what's planned today" belongs on the **Today** tab; Lift is where you *choose*, so it must not pre-guess. (The old version fell through a `scheduled → program → history → hardcoded 'chest'` chain and presented an arbitrary workout as a recommendation, burying the real choices below the fold.) Structure mirrors Stretch: **Splits** grid (push/pull/upper/lower/fullbody) → **By muscle group** grid (chest/back/legs/shoulders) + a one-line frequency note → **More** rows (Programs / Custom / History). Tiles call `beginWorkout(id)` directly — no preview screen (Chris's call: fewer taps).
- Tiles reuse Stretch's `.area-tile` geometry with `.area-tile--lift` (coral) + `.wk-grid` (2-col). Two lines of new CSS; keeps the tabs visually one family.
- ⚠️ Chris's verdict: **"a bit dull but better."** Logged in §6 — calm shouldn't mean flat.

**Workout engine (`W`)** — pre-existing and working: `beginWorkout` expands each exercise into set rows, weight/rep steppers (`adjW`/`adjR`/`setW`/`setR`), `doneSet` + rest timer, `endWorkout` → `sp_lift_history`. **`beginWorkout` and `endWorkout` now both fall back to `getCustomWorkouts()`**, so custom workouts launch AND save (they previously did neither).

**Custom builder (`B` state, `screen-builder` overlay).** Two screens on purpose — keeps each calm:
1. **Pick** — search (name OR muscle) + category pills. **Opens EMPTY** and shows nothing until you search or pick a category (progressive disclosure — no wall of 318). Rows show muscles + colour-coded equipment; the 15 caution exercises carry a tappable ⚠. Typing something not in the library offers "Add '<x>'" as your own exercise. Footer button stays disabled until ≥1 exercise added.
2. **Review** — name it, per-exercise sets/reps/weight steppers, reorder ↑↓, remove, save.
Saves to `sp_custom_workouts` via `saveCustomWorkouts`; `closeBuilder()` returns to the Custom list. Key handlers: `openBuilder`, `bdSearch`, `bdFilter`, `bdToggle`, `bdAddCustomFromInput`, `bdGoReview`, `bdStep`, `bdMove`, `bdRemove`, `saveBuilderWorkout`.

### 1b. EXERCISE LIBRARY — 318 exercises, compact encoding
Transplanted from V1 (`setsplus-app__25_.html`, `const exerciseLibrary`). **Do not re-expand it into one object per exercise — that alone would be ~318 lines.**
- Stored as `EX_RAW`: **one delimited string per category** (9 lines), rows `;`-separated, fields `|`-separated: `name|equip|muscles|weight|reps|sets|rest|cautionNote`. A ~10-line parser builds `EXLIB` (objects: `{name, cat, equip, muscles, weight, reps, sets, rest, caution}`) and `EX_CATS`. **Total ~22 lines for the whole library.**
- Counts: Legs 53, Shoulders 44, Arms 41, Back 38, Core 37, Chest 32, Glutes 31, Full Body 24, Forearms 18 = **318**. Equipment: Bodyweight 91, Barbell 68, Dumbbell 58, Cable 43, Machine 36, Kettlebell 17, Specialty 5.
- **Education prose was deliberately dropped** (~53 KB) — Chris's call. Only the **15 `caution` exercises keep their safety note** (V1 had no dedicated caution field; the note lives inside its `education` text).
- If adding fields, extend the delimited row + parser — don't restructure.

### 1c. ACSM 2026 — the standard the workouts are built against
⚠️ **ACSM published a new Position Stand in April 2026** (Currier et al., *MSSE*), the **first update in 17 years**, replacing the 2009 Ratamess progression-models stand. **This postdates the model's training data** — don't reason from the 2009 numbers from memory; the 2026 stand is the reference. Source: https://acsm.org/resistance-training-guidelines-update-2026/
What it says (audited against this session):
- **Frequency is the headline: train every major muscle group ≥2× per week.** Matters more than programme sophistication.
- Strength: ~80% 1RM, **2–3 sets per exercise**. Hypertrophy: ~**10 sets per muscle group per week**. Power: 30–70% 1RM, fast concentric.
- Training to failure, equipment type (machines vs free weights vs bands vs bodyweight), and complex periodisation did **not** consistently change outcomes. Adherence/individualisation dominates.

**Audit fixes applied:**
- All fourteen 4-set entries → **3 sets** (ACSM 2–3).
- **Core work added** (trunk previously had ZERO direct work in all 9 presets): Dead Bug in `fullbody`/`lower`, Hanging Leg Raises in `upper`/`legs`. **Rep-based on purpose** — the engine counts reps, so a plank would render "45 reps".
- **`upper` chest/back rebalanced** (was 8 vs 14 sets/wk): Lateral Raises → Incline Dumbbell Press, now 12/12. `upper` time 55→60.
- **Classic Split data bug fixed** — its schedule's 5th day was `'pull'` while the description promised an Arms day, so you'd train back twice and never get arms. Now 4 days: chest/back/legs/shoulders, description matched.
- **Programs carry `freq` labels** (+ `below:true` and a `note` on Classic Split, which is ~1×/week = below guideline). Rendered as ✓ green / ⚠ amber on the program cards. List reordered best-aligned-first.
- **Pull Day ordering fixed** — Cable Row (compound) sat *after* Face Pulls and Hammer Curls, breaking multi-joint-before-single-joint. Pre-existing; found only because the harness got an ordering check.

**Rep and rest design (added 23 Aug, re-checked against published guidance):**
Checked against published guidance rather than assumed (it postdates the model's training data, so **re-check it rather than trusting this summary**):
- Loads from ~30% to 100% of 1RM produce similar hypertrophy when volume is equated and effort is sufficient — so a single prescribed rep number is falsely precise. Hence a range.
- Train within **1–3 reps of failure**. Hence the "stop 1–2 short" cue.
- Rest: 3–5 min preferred for maximal strength, 2–3 min for hypertrophy — so the library's 240s on heavy barbell lifts was *defensible*. **But** the 2026 update explicitly weakens rigid rest-interval dogma: rest affects performance quality, not primarily strength/hypertrophy outcome. That's what licenses the user-set cap.
- ⚠️ **Do NOT auto-scale rest by absolute kg.** 60kg is near-maximal for one lifter and a warm-up for another. What predicts required rest is effort relative to capacity and compound-vs-isolation — the latter is already encoded per exercise.

**Deliberately left (choices, not oversights):** Full Body has no direct arm work (compounds cover it; standard for 3×/wk beginner full-body); the 6-day PPL runs high on back volume (inherent to a 6-day split).

### Plan — BUILT ✅ (this is the work the previous handoff predates)
A **continuous agenda anchored to today**, not a paged grid. Blocks live in `S.plan` (`sp_plan`), keyed by date via `dateKey()`; `getBlocks`/`setBlocks`/`makeBlocks`/`blockMeta` are the primitives, `planRange()` builds the visible span and `planGroups()` groups by program for surgical removal.

- **Agenda list** (`.agenda-*` CSS) — today highlighted with a success-green ring, past days dim rather than green-filled, completed blocks carry a check badge (`.agenda-row--done`). Empty days show a tap-to-add affordance. Program runs show a W/D sub-label.
- **Day sheet** (`.sheet-*`, `openDaySheet`) — **progressive disclosure**: opens on a calm *menu* of category rows, does NOT dump all 12 lifts. The lift picker mirrors the full Lift page (Programs + workouts + muscle groups). Cardio toggles open inline. `sheetGo`/`sheetBack`/`closeDaySheet`; closing resets all sheet state **including any pending suggestion**.
- **Prev/next day nav** inside the sheet (`stepDay`) — smooth, no teardown flash. Stepping days **clears a stale matched-stretch suggestion** (that was a real bug).
- **Matched stretches are a PROMPT, not an auto-add.** Adding a session arms a suggestion; accept adds warm-up *before* and cool-down *after*, matched to muscle group; dismiss leaves the session alone. §3.5 (no silent auto-actions) applied.
- **Stretch prompts are LIFT-ONLY.** Walk / run / C25K get no prompt — running already ends in its own matched cool-down via `POST_STRETCH`. Deliberate, and guarded by four assertions.
- **Add a program to the plan** (`openAddProgram`/`applyProgramToPlan`/`apApply`) — `progFlatList` flattens a program into dated sessions (C25K = 27 = 9wk×3; PPL = 72 = 6/wk×12wk). Default training days by frequency (3/wk → Mon/Wed/Fri, 6/wk → Mon–Sat). Nothing lands on a non-training day. Placed blocks are tagged `prog:<id>` so they can be removed as a group. Opening from a day **seeds that start date**.
- **Repeat a session** across weekdays for a month (`openRepeat`/`repApply`/`repeatFill`), reachable from a block's action row *and* the Plan page.
- **Move a session to another day** (`moveBlock`/`moveBlockToDay`/`doMoveBlock`) — preserves week/day/prog tags.
- **Tap-to-reveal block actions** (`toggleBlockActions`, `.blk--edit`) — replaced five cramped inline buttons with bigger targets.
- **Clear from plan** (`openClearPlan`/`removeGroup`/`clearAllPlan`) — remove one named program/repeat group surgically, or clear everything behind an in-app confirm (`disarmClear`/`spConfirm`), never a native `confirm()`.

### Lift session screen — REBUILT 23 Aug (outdoor legibility + usability)
Driven entirely by on-device feedback. The complaints were: can't read it outdoors without glasses, steppers too small and kept zooming the screen, starting weight far too high, changing set 1 didn't carry down, rest too long, rest timer silent.

- **Type floor + contrast.** 191 `font-size` declarations lifted; nothing renders below **13px** anywhere in the app (was 9px). `--text-muted` 0.48 → **0.66**, `--text-sec` 0.68 → **0.82**. Guarded: a harness assertion fails if any size drops below 13px again.
- **Double-tap zoom killed.** There was no `touch-action` in the file at all, so fast repeated taps on a small target fired iOS double-tap-to-zoom — that's what "the screen kept resizing" was. `touch-action: manipulation` now applies app-wide to `button, .btn, [onclick], .tab-item, .area-tile, .wk-card, .sec-row, .agenda-row`.
- **Set row RESTRUCTURED — one metric per line.** The old 4-column grid (`34px 1fr 1fr 34px`) *cannot* fit two 44px stepper pairs plus a legible number on any phone; even at 38px buttons the value clips on a 430px Pro Max. It only ever "worked" because the buttons were too small to use. Now: a header line (`set-row-head` = label + done tick) then a full-width `set-line` per metric. The number gets **125px on a 375px phone**. `set-cols`, `set-col-h`, `set-row--bw` are gone.
- **Steppers 30px → 44px**, done tick 34px → 44px.
- **Step size matches the equipment** (`STEP_BY_EQUIP` / `stepFor`). Was 0.5kg for everything — you can't load 0.5kg on a barbell, and 60 → 42.5 took **35 taps**. Now Barbell 2.5 / Dumbbell 2 / Machine 5 / Cable 2.5 / Kettlebell 4 / Bodyweight 1. Same change is **7 taps**. `equip` was already parsed on every exercise and simply unused.
- **Set 1 carries down** (`propagate`). Editing a set updates later *untouched* sets; a hand-adjusted set keeps its own value (`wTouched`/`rTouched`), it never propagates upward, and a completed set is never rewritten.
- **Prefill from history** (`lastFor`). A session opens at what you actually lifted last time, not the library default (which assumed a trained lifter — Bench 60kg, Squat 80, Deadlift 100). Reads completed sets only from `sp_lift_history`, newest first.
- **Reps are a RANGE, not a number** (`repTarget`) — **this is the feature Chris flagged as a potential differentiator.** You aim at a band and log what you actually got. The programmed rep count is the **floor**: `≤5 → +2`, `≤12 → +4`, `>12 → +5`. Clear the top of the range on every set and `earnedMore()` surfaces "↑ You cleared 12 last time — try +2.5kg". That's **double progression**, and it's why the evidence doesn't need an exact rep prescription (see §"ACSM" below).
- ⚠️ **Bodyweight lifts must never mention weight.** Pull-ups, Dips, Hanging Leg Raises etc. have `isBodyweight` and render no KG line — but the *copy* around them was written for loaded lifts and said "pick a weight you could stop 2 short on" and "try +1kg". Both are now branched: first-timers get "do what you can and log it", and the progression nudge says "add weight or a harder variation". **Any new copy in the exercise header must be checked against `ex.isBodyweight`** — the stepper is branched, so it's easy to forget the prose isn't. Guarded by six assertions.
- **"Last time" line** under each exercise — date, weight, and the actual reps per set. First-timers get "pick a weight you could stop 2 short on".
- **Only the current set is expanded**; the rest collapse to a tappable one-line summary (`set-row--upcoming` → `focusSet`), because the taller rows made 5 exercises a lot of scrolling. `W.focus` is cleared on `doneSet` and on `beginWorkout`.
- **Rest is a CAP, not a fixed time** (`restFor`, `S.restCap`, Settings → "Longest rest": 45/60/90/120/Match). `0` = match the exercise. A curl already at 60s stays 60s; a deadlift at 240s comes down. **Never lengthens a rest.**
- **Rest timer is audible.** Was dying silently. Tones at 3-2-1, a higher tone at zero, and speaks "Next set". New **`S.soundLift`** pref (`sp_sound_lift`) alongside Stretch and Run — this resolves the §1a decision that was left open.
- **Footer overlap**: `.workout-body` bottom padding 120px → 180px; the taller rows were being covered by "Start workout".

### Missed sessions — RESCHEDULE, DON'T LOSE (added 23 Aug)
Real-use gap: Chris added a program, got ill, and had no way to move the sessions. **Key insight: a program is a SEQUENCE and the plan is only that sequence projected onto dates.** `L.programDay` / `setProg` advance *only* on save, so a missed day never loses your place — the calendar just goes stale. Everything here is re-projecting.

- `overdueBlocks()` — undone, non-stretch, non-rest blocks on days already past, oldest first.
- `inferTrainDays(prog)` — training weekdays read back from the blocks already placed, so it needs **no new stored state** and works on plans made before this existed. (`dayFlags` was never persisted by `applyProgramToPlan`.)
- `liftOutUndone(prog)` → `relaySequence(seq, prog, startISO, withStretches, flags)` → `pushProgram(prog, startISO)`. Completed sessions are never touched; matched warm-up/cool-down are re-attached on re-lay; orphaned stretch-only days are cleaned up.
- `dropOverdue()` — the other choice: bin the missed ones, keep the original end date.
- **The card IS the "ask me each time".** `overdueCard()` offers Push / Drop / Leave and never acts on its own (§3.5). Dismissal is keyed to `overdueSignature()` (count + oldest date), so dismissing three misses does **not** hide a fourth.
- Manual controls stay available permanently in Plan tools ("Push <program> forward from today"), independent of the card.

⚠️ **BUG WORTH REMEMBERING (caught by manual verification, not by the harness):** `inferTrainDays` was originally called *inside* `relaySequence`, i.e. **after** `liftOutUndone` had stripped the calendar. Only completed blocks remained, so a Mon/Wed/Fri program with nothing finished on a Friday silently came back as Mon/Wed — **a whole training day deleted**. Flags are now read in `pushProgram` before the strip and passed down. The harness assertion missed it because it only checked no *wrong* weekday was used, never that every training day *survived*. **When a function reads the shape of state it is about to destroy, read first.** Now guarded by two assertions.

### UX pass — 21 Nov 2026 (after Chris stepped away frustrated)
A full UX review (`SETSPLUS-UX-REVIEW.md`) drove the app's own functions through scripted journeys in the harness, counting real taps. Logging was already fast (whole 5-exercise day = 20 taps; a planned session = 1 tap). **The clunkiness was navigational, not in the engine.** Six fixes landed:

- **History is no longer a dead end.** All three `hist-card`s rendered a `›` chevron with **zero** click handlers, and no detail view existed anywhere. Lift now has `openHistDetail` / `renderHistDetail` (`L.histIdx`): every logged set as weight × reps, a top-set line, total volume, and "Do this session again". The data was always saved — `lastFor()` already read it to prefill.
- **PRs are real.** `prs` was hardcoded to `0` at save, so the 🏆 on the card could never fire. `countPRs()` now compares each exercise's top set against history *before* the session is written (bodyweight lifts PR on reps).
- **Back unwinds one level, on every tab.** `liftBack()` jumped straight home from any depth — a Home button wearing a back arrow. Now hierarchical (session → list → landing), matching `strBack()`. `runBack()` also clears `R.viewWeek`. `setLiftView` clears `histIdx`/`programView` so a stale detail can't reopen.
- **Rest cap is settable from the rest itself** (`setRestCapLive`, `renderRestCapRow`, `.rest-cap-row`). ±15s was per-rest only; the persistent cap lived solely in Settings → Today, so changing it mid-workout cost 6 steps **and the session**. Now one tap on the rest bar, applied to the rest you're in and every one after.
- **Default `restCap` is now 90s**, was `0` (= match the exercise = 240s on squats and deadlifts for a brand-new user). "Match" is still one tap away.
- **Today's empty state offers doing, not just planning.** It previously had one button — "Plan today" → the Plan tab — so a fresh install's first instruction was scheduling admin. Now Lift / Run / Stretch sit alongside it.

⚠️ **HARNESS FIDELITY — two real flaws found and fixed in `prelude.js`:**
1. **Fake inputs started empty.** `doneSet()` reads the DOM as the source of truth (`parseFloat(wEl.value)||0`), so every simulated set was being saved as **0kg × 1 reps**. Tests passed against that garbage. The innerHTML setter now parses `value="..."` out of rendered markup.
2. **`getElementById` never returned null.** It auto-created any id asked for, so `if (el)` guards — which the app uses deliberately, e.g. to preserve state for a *collapsed* exercise with no rendered inputs — were untestable, and state got silently zeroed. It now returns `null` unless the id is static in the HTML or present in rendered markup. `querySelector` has stable stand-ins; `.id =` and `setAttribute('id')` register an element.
   **Both are the `inferTrainDays` lesson again: an assertion can be green while the thing it names is broken.** A third instance appeared in this very session — `/\d+kg × \d+/` matched `0kg × 1`, and a later `!d.includes('0kg × 1')` false-positived on `40kg × 10`. **Assert on parsed values, not substrings.**

### SCOPE — what this app is NOT (20 Dec 2026)
Chris: *"I use Strava for my cycling because my group uses it."* He had been walking and cycling for months; only walking is in the app. **He is not asking for cycling — the lock-in is social, not technical.** This is the original market finding lived rather than theorised: where the value comes from other people (segments, leaderboards, a riding group), a personal app cannot compete and should not try.

**The boundary that falls out of it:** SETS+ owns the *solo, structured, private* work — lifting, stretching, and a guided running program. It does not chase general activity tracking, social features, sharing, or anything whose point is other people. Don't build cycling. Don't build a feed. If an activity's value is in the group, it belongs in the app the group already uses.

### TWO USERS NOW (20 Dec 2026)
- **Chris** is returning to training after a break (walking/cycling through Sept–Dec).
- **Julie is about to start Couch to 5K.** She is the first genuinely new user: no history, no mental model, and she will *not* plan ahead. This makes C25K the most-used part of the app and is why the Run tab is emphatically **not** being split out (Chris raised and then dropped that idea the same day the evidence came in).
- **No multi-user plumbing is needed** — separate phones means separate installs and separate localStorage.

### Run hero follows the program you are on (20 Dec 2026)
The hero was `isSched ? sched.id : 'run'`, so **only a Plan-scheduled session could displace "Free run"**. Anyone following C25K off the Programs shelf was met by "Free run" every morning and had to dig two levels for their own program — the retention killer for a beginner, and it would have read as *her* losing interest.
- `midProgram` picks a started-but-unfinished program; `everStarted` gates the on-ramp.
- Hero reads from `RUN_PROGRAMS`, **not `SESSIONS`** — ⚠️ `SESSIONS` has a `c25k` entry but **no `c210k`**, so the naive fix crashes the moment someone graduates to 10K. Guarded.
- Meta line uses `programDaySummary()` so it names the actual session ("Week 2 · Day 3 · 8 × (1 min run / 1.5 min walk)"), not a duration.
- **Beginner on-ramp** on the Run landing ("New to running?") shows only with no run history, no program ever started and nothing scheduled; it disappears permanently on first start. Graduates and free runners never see it.

### Today — BUILT (20 Dec 2026). The last tab.
Today answers **one** question — *what now?* — in tiers, so it works for someone who plans **and** someone who never opens the Plan tab. That resolves the question left open since August ("does an up-next appear on any day, or only planned ones?"): **Julie will not plan, so it must work on any day.**

1. **Planned** → today's blocks, as before. A plan always wins.
2. **Mid-program** (`midProgramId()`) → "Pick up where you left off", naming the exact session via `programDaySummary()`, starting the program not a free run.
3. **No program but lift history** (`lastLiftSession()`) → your last session, with "Do it again". Real history, **not** the orphaned `activeProgram` pointer.
4. **Nothing at all** → the three direct actions plus "Plan today".

Plus, in every tier: the graduation offer, the matched-stretch banner, and an "Everything done today" line when the day is finished. The three activity buttons stay visible in tiers 2–4, so one recommendation never becomes the only option.

**The "no second way" rule did real work here.** Rather than writing Today's own copies, three things were extracted and are now defined **once**:
- `midProgramId()` / `everStartedProgram()` — were inline in `renderRunStart`, now shared with Today.
- `graduationOffer()` — was inline in `renderRunProgramsList`; Today surfaces the same card, because finishing C25K is a once-ever moment that should not be buried two levels down a shelf. A harness assertion fails if the string "You ran your first 5K" ever appears twice.

⚠️ **A mistake worth not repeating:** the first attempt added the shared helpers *before* replacing the inline graduation card. The new helper contained `const c210 = progOf('c210k');` — the exact text being searched for — so `src.index()` matched the **new** code and the edit cut **1,161 lines**. `node --check` caught it immediately. **When replacing text by index, do the replacement before introducing anything that contains the same text**, and assert the span length before cutting.

**Deliberately NOT on Today:** the per-exercise progression nudge (`earnedMore`). It already lives on the exercise screen where you act on it; putting it here too would be a second way to say the same thing.
Block list + matched-stretch banner (post-lift/post-run). Settings ⚙ (name, get-ready, hold length, **Stretch sound + Run sound** [two separate rows], ticks). **This is the remaining tab.**

### Whole-app fixes landed since the last doc
- **Safe-area / notch** — `.today-header`, `.workout-header` (was a hardcoded `52px`), `.bd-head` and the settings gear all pad with `env(safe-area-inset-top)`. Four assertions guard this; don't reintroduce a magic number.
- **Sheet scrolls, doesn't squash** — `.sheet` was a flex column shrinking its children on populated days. Regression-guarded.
- **Daylight legibility** — `--tab-inactive` lifted off 0.30 white; `.back-btn` is now a 44px target.
- **Free walks save to history** — `finishRun` was never called for free sessions (only `exitRun`, which discards). Free sessions now show **Finish**; program sessions keep **End** and auto-save on completion.
- **Settings string-valued options are selectable** — `JSON.stringify` on a string produced double-quoted attribute values that broke the `onclick`.
- **Rest timer clears on exercise switch.**
- **Custom home-screen icon** — bold white "S" + squared-end coral "+" on navy, base64 in `<head>`, covering the Apple touch icon and the web manifest.
- **Splash animation restored from V1** (`runSplash`/`splashClick`).

---

## 2. HOW CHRIS WORKS (process that's working well)

- **Decisions before code.** Settle structure/intent first. Use the `ask_user_input` picker for genuinely open structural choices (1–3 questions), but don't over-ask when he's been specific.
- **Honest pushback is wanted.** This session: pushed back on "Couch to 25K" (not a real program — would mean *inventing* a training plan) and steered to 5K + 10K + a possible half. He values "here's the tradeoff" over quiet compliance.
- **Base program/library data on PUBLISHED sources, don't freelance — and CHECK whether the standard has moved.** This session ACSM turned out to have released a new position stand (April 2026) that postdates the model's training data; working from remembered 2009 numbers would have produced a confidently wrong audit. Search before auditing against any guideline.
- **Base program/library data on PUBLISHED sources, don't freelance.** C25K and the C210K bridge were both encoded from established plans (durations are facts/method, not copyrightable prose — same discipline as the stretch anatomy sourcing). Apply this to any future plan (half-marathon) and to exercise data.
- ✅ **Chris HAS an iPhone and tests on it.** Confirmed 23 Aug. Screenshots are the ground truth and they find things no harness can — the clipped weight value and the too-small steppers both came from photos. Mocks are now a *preview* for agreeing a direction, not a substitute for verification.
- ⚠️ **Do the arithmetic before changing a touch target.** The 44px stepper fix silently broke the value column: `.set-row` was a 4-column grid and the number got 12px, so `60` rendered as `6` and every tap looked dead. **Compute the width budget at 375px (iPhone SE) before committing to a size.** There are now harness guards that do this, but the habit matters more.
- **Ship the tooling with the file, every time.** This session opened with only the HTML recovered: no `check.py`, no `audit.py`, no harness, no handoff. `tests.js` turned out to be the real record of what got built — richer than the doc. **Put `check.py`, `audit.py`, `run-harness/` AND the handoff in outputs at the end of every session**, not just the app.
- **Mock before shipping** (true-phone-width widget, real palette: navy `#0A0E27`, coral `--primary #FF6B35`, run-blue `--run #3B9EFF`, walk-teal `--success #06D6A0`). Catches geometry/density before it would hit a device.

---

## 3. THE CODING PATTERNS THAT CAUSED BUGS (the important learnings)

Still all live. Run applied them from day one (shared ready/active layout, `RS.originTab` capture, confirmation-not-blind-action). **Re-apply when building Lift.**

1. **Dead navigation destinations.** Every "go back / return to X" must resolve to a view that still exists, and should ask "where did we come from," not assume. (Run's `runBack` is context-aware: program-explorer → Programs list, else → start.)
2. **Hardcoded tab returns.** Run-end now uses `RS.originTab` (captured at session start). **`endWarmup` STILL hardcodes it** (extracted.js ~line 3517) — fix with the origin-tab pattern when the warmup system is built. `RS.originTab` and `ST.originTab` exist; warmup has no equivalent. App-init `switchTab('today')` is correct, leave it.
3. **Duplicated screens that drift.** Build any before/after pair from ONE shared layout. (Run's `ready`+`active` share `renderRunActive`; the segmented top bar shares its data with the explorer day bars so they can't diverge.)
4. **Key-vs-name mismatch.** Composite-keyed structures must pass the key everywhere, never the display name.
5. **Silent auto-actions.** When the user asks for a change, SHOW it and let them confirm. (Run's ✕ confirms only if >60 s elapsed.)
6. **Indentation-mismatched str_replace** silently no-ops. Always confirm the replace landed (grep for what you added).
7. **Python script exits before write().** One logical edit per script, or write at the very end; verify state after.

### Verification tooling (USE EVERY TIME before shipping)
- **`check.py setsplus-v2.html`** — 11 checks: functions defined, no dupes, CSS parses (tinycss2), CSS vars defined, classes styled, inline handlers resolve, `getElementById` targets exist, no invisible stretch category, no timer contradiction.
  - Has an **allowlist of runtime IDs** — add new ones there. Run added: `rs-clock, rs-ring, rs-dist, rs-pace, rs-elapsed, rs-topscrim, rs-topmark`. Lift builder added: `bd-list, bd-review`. Also added `isFinite` to BUILTIN.
  - ⚠️ **Checker quirk:** it only flags *lowercase-initial* called identifiers, and its "defined" regex catches only the FIRST id in a multi-`const`. So `const a=…, toR=…` + a call `toR()` reads as undefined (false positive), as does calling an arrow *parameter* (`fn()`). Structure code to avoid — separate declarations, don't call lowercase params. (Not a real bug; `node --check` is the syntax truth.)
- **`audit.py setsplus-v2.html`** — stretch provenance ("0 unsourced"), bilateral-flag consistency. (A `head`-truncated pipe shows a harmless BrokenPipeError — ignore.)
- **`node --check`** on the extracted `<script>` — JS syntax truth.
- **Node harness (`/mnt/user-data/outputs/run-harness/`)** — fakes DOM/localStorage/GPS/WakeLock/audio + a controllable clock, loads the real app JS, ticks the state machine. **467 assertions** covering C25K/C210K data, full runs to completion, wall-clock throttle catch-up, log-once idempotency, pause/resume, origin-tab, free-run time+distance targets, GPS haversine + junk rejection, independent 5K/10K progress, graduation trigger, race-day auto-finish, **voice heads-up cues** (the prelude instruments `speechSynthesis` to record spoken phrases), **per-activity sound** activation/persistence, the **exercise library parse** (318/9 categories/15 cautions), the **full custom-builder round trip** (add, remove, bodyweight flag, add-your-own, steppers, reorder, save, launch), the **Lift landing** (no hero, 9 tiles), **ACSM alignment guards** (set caps, core presence, program frequency labels, chest/back balance, compound-before-isolation ordering), and the whole **Plan tab** (agenda, day sheet, add-program, repeat, move, clear, lift-only stretch prompts) plus the **notch/safe-area, sheet-scroll and legibility regression guards**.
  - ⚠️ **`prelude.js` was RECONSTRUCTED on 22 Aug 2026** after the original was lost; `tests.js` is the untouched original and all 305 pass against it. Its API: `NOW` (mutable clock ms, tests nudge it directly), `tick()` (fire ONE round of due timers), `advance(s,true)` (step second-by-second), `advance(s,false)` (jump the clock silently — caller then calls `tick()`; **this pair is the iOS background-throttle catch-up test**), `store` (.get/.set/.del), `timers`, `gpsCb`, `__spoken`, `RAWCSS`.
  - Rebuild+run: extract `<script>` → `extracted.js`; `cat run-harness/prelude.js extracted.js run-harness/tests.js > combined.js`; `node combined.js`.
  - ⚠️ **Node 22 gotcha:** `navigator` is a read-only global — the prelude sets it via `Object.defineProperty(globalThis,'navigator',{value:…,configurable:true,writable:true})`, not plain assignment.

**Simulate state machines before shipping them.** This session the harness caught a real single-jump catch-up bug (→ absolute-timeline fix), a pause-time leak in `getElapsed`, and a too-tight GPS jump filter. Several "failures" were wrong *test* math (session totals include the 10-min warm-up+cool-down).

---

## 4. IMAGE PIPELINE (proven, deferred — unchanged)

(Firefly/Gemini Flash; muted slate-blue body, coral-highlighted target muscle, baked pale-teal disc; capitalise direction words + negative examples; generate 4–6, pick anatomically-correct one; `STRETCH_IMG` name→base64, `stretchImg()` fallback ring/🧘. 2 embedded as proof; ~60 remaining a batch job for Chris. Storage decision pending: single-file base64 (~5 MB viable) vs folder. Reference: `WZjXGIMddXZGLRNaEZEW--0---w363__1_.png`.)

---

## 5. RECOMMENDED NEXT: USE IT, THEN DECIDE

**All five tabs are now built.** Today was the last one. The next move is not a feature — it is a week of real use by two people who have never both used it at once:
- **Chris** is back in training (lift + walk).
- **Julie** is starting Couch to 5K from zero. She is the first genuinely new user and the best signal this project has ever had: she has no mental model, no tolerance for a dead end, and will not read anything.

Bring back what actually broke. That has out-performed every piece of reasoning done from inside the harness, every single time.

**The decisions still open, all structural, none urgent:**
- ⚑ **Lift's orphaned "follow a program".** `L.activeProgram` is permanently null — the only code that writes it is unreachable — so "● Following" never shows, the "next" tag never shows, and `L.programDay++` in `endWorkout` never fires. Lift has two models for "do a program": this pointer-based one (broken) and calendar-based "Add to plan" (works). **Wire one up and delete the other.** Now that Today has a working `midProgramId()` for runs, the honest options are: give Lift the same pointer treatment, or delete the pointer model entirely and let Plan own it.
- **"Start" on Run opens a setup screen** rather than starting, and a *scheduled* run skips that screen — same button, two behaviours.
- **Tab memory vs back** — `switchTab` doesn't reset sub-views, so you return to a screen you didn't choose and then the back arrow surprises you. One rule for all five tabs.
- **Warmup system** + `endWarmup`'s hardcoded `switchTab('today')` (§3.2). Still live.
- **`audit.py` bilateral false positive** on Deep Calf Stretch (Soleus) — add `heel` to the `ONE` noun list. One word.

---

## 6. OPEN ITEMS / KNOWN ISSUES

- **LINE BUDGET: ABOLISHED (20 Dec 2026, Chris's call — "I want an app that works not an app that has an artificial ceiling").**
The cap was measuring the wrong thing. At 6,062 lines the file is 620KB, but **36% of that is three embedded base64 images** that occupy almost no lines — so the line count tracked neither size nor complexity. There is no real technical ceiling nearby either: a 620KB single file parses in well under a second on a modern iPhone, and the app's localStorage use is a rounding error against the ~5MB origin limit.

**What replaces it — a structural rule, because duplication is what actually caused the mess, not length:**
> **No second way to do the same thing.** Every real problem found in the Nov/Dec reviews was a duplicate model, not a long file: two "follow a program" systems in Lift (one orphaned), a superseded programs list beside the landing tiles, four competing answers to "what am I doing today", and get-ready/hold screens that drifted apart (§3.3). Before adding a model, delete the one it replaces.

Size is still worth a glance when adding bulk content — but check KB and whether the gate still runs, not lines.
- **Lift tiles are "a bit dull"** (Chris's words) — the browse-first restructure is right, but the tiles could carry more character without reintroducing clutter. Not yet addressed.
- **Session prefill uses preset defaults, not history** — see §5. Offered to Chris, not yet built.
- `endWarmup` still hardcodes `switchTab('today')` — fix with the origin-tab pattern when the warmup system is built.
- **Today integration** (Run "up next" + graduation card + Lift's earned hero + progression nudge) — the last remaining tab, see §5.
- **Not yet verified on device (23 Aug):** the stacked set row, prefill, rep ranges, collapsed sets, equipment step sizes, rest cap and rest-timer sound all pass the harness but have NOT had a real workout run through them. **That's the next thing to do.**
- **Is 13px enough outdoors?** Chris chose "lift the floor now, add a Text Size setting if it's still not enough". The floor is lifted; the setting is NOT built. Needs an outdoor verdict first.
- **`check.py` limitation:** its string-stripper doesn't handle deeply nested template literals, so text like `Last time (` inside a nested `${...}` gets read as a function call and fails "every called function is defined". Worked around by rewording. If it fires on something obviously-not-a-function, suspect this before hunting a real bug.
- **`audit.py` false positive** on Deep Calf Stretch (Soleus) — add `heel` to the `ONE` noun regex. See §5.
- **`audit.py` depth report:** 11 of 18 stretch categories sit at a single difficulty, so they can't offer an easier/deeper swap. Hip Flexors is the only one spanning all three. Known shape of the library, not a regression — worth knowing before promising "deeper" anywhere new.
- **Pause/Resume not built** — `pushProgram` covers "push from today", which is resume with an explicit date. An open-ended "pause until I say" would just be push with a stored start; add if the card proves too blunt on device.
- **Per-session skip not built** — you can Drop *all* overdue, but not one session while keeping the others. `moveBlock` covers moving one.
- Caution notes on library exercises currently surface as a **toast** on tapping ⚠ — works, but an inline reveal would be nicer.
- Full Body has no direct arm work; 6-day PPL runs high on back volume — both deliberate (§1c), revisit only if Chris asks.
- Half-marathon program can slot into `RUN_PROGRAMS` when wanted (registry is ready).
- 3-2-1 run count-in available if Chris wants it (currently immediate start).
- Stretch: physio review of the 13 Nelson-validated re-descriptions + full difficulty ranking; Unwind/Back Relief overlap; unlabelled-collections hint — all "see how it feels on device," pending a test device.
- Image batch (~60 poses) — proven, batch job for Chris; then base64-vs-folder storage decision.
- PWA manifest / service worker / offline — build LAST.

---

## 7. FILE LOCATIONS

- Working file: `/home/claude/work/setsplus-v2.html` → shipped to `/mnt/user-data/outputs/setsplus-v2.html`
- Scripts: `check.py`, `audit.py` (both in work/ and outputs/) — `check.py` runtime-ID allowlist now includes the `rs-` and `bd-` IDs, plus `isFinite` in BUILTIN
- **Node harness: `/mnt/user-data/outputs/run-harness/`** (`prelude.js`, `tests.js`, `README.txt`) — **467-assertion** regression suite. Folder name says "run" for historical reasons; it now covers Run, the exercise library, the custom builder, the Lift landing, the ACSM guards, the whole Plan tab, and the notch/scroll/legibility regressions. `prelude.js` is a 22 Aug 2026 reconstruction (§3); `tests.js` is original.
  Rebuild+run: extract `<script>` → `extracted.js`; `cat run-harness/prelude.js extracted.js run-harness/tests.js > combined.js`; `node combined.js`.
- Reference book (anatomy fact-check ONLY, never copy): `/mnt/user-data/uploads/Stretching_Anatomy.pdf`
- Reference pose image: `/mnt/user-data/uploads/WZjXGIMddXZGLRNaEZEW--0---w363__1_.png`
- V1 (separate, older — source of the 318-exercise library, already transplanted): `setsplus-app__25_.html`.
  ⚠️ **`/mnt/project/` was EMPTY this session** — the V1 file had to be re-uploaded by Chris. It lives in his chat "Progress log and setsplus app review" (https://claude.ai/chat/e4deb906-dbd1-412c-b96a-fd75efcf3bfb). Ask him to upload it again if V1 data is needed; don't assume a project path.

---

## 8. THE GATE — run all four before every ship

```bash
cd /home/claude/work
python3 -c "import re;s=open('setsplus-v2.html').read();open('extracted.js','w').write(re.search(r'<script>(.*?)</script>',s,re.S).group(1))"
node --check extracted.js                                    # JS syntax truth
python3 check.py setsplus-v2.html                            # -> ALL CHECKS PASS
python3 audit.py setsplus-v2.html                            # -> 63 reviewed, 0 unverified
cat run-harness/prelude.js extracted.js run-harness/tests.js > combined.js
node combined.js | tail -1                                   # -> ALL 467 HARNESS CHECKS PASS
```

Known-good baseline at the time of writing: **all four green** against the 6,062-line file, with one benign `audit.py` flag (§5).

**Then ship ALL of it to outputs** — `setsplus-v2.html`, `check.py`, `audit.py`, `run-harness/`, and this doc. Losing the tooling cost most of a session.
