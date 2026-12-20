# SETS+ V2 — UX review

**Reviewed:** `setsplus-v2.html`, 5,834 lines (the version in `outputs/`, last touched Aug 2026 — **confirm this is still your current build before acting on any of it**).
**Method:** drove the real app functions through scripted user journeys in the node harness, counting actual taps; plus a navigation-graph trace and an affordance audit. Baseline gate green before review: `node --check`, `check.py`, `audit.py`, 406 harness assertions.

Everything below was verified by running it, not inferred from reading.

---

## What's working

Worth saying first, because the problems are navigational rather than fundamental:

- **Logging is fast.** A whole 5-exercise Push Day is **20 taps** for 15 sets. One exercise at default weights is 3 taps. That's competitive with Hevy.
- **The planned path is excellent.** A session already on today's plan is **1 tap** from app open to a live workout.
- **Prefill, propagation and equipment-aware steps work.** Changing 60 → 40kg is 8 taps and sets 2 and 3 follow automatically.
- **The data model is sound.** Program-as-sequence, rest-as-cap, rep-as-range are all good calls.

The clunkiness is not in the engine. It's in the wiring between screens.

---

## 1. History is a dead end on every tab  ⚑ biggest single issue

**Verified:** three `hist-card` containers rendered across Lift, Run and Stretch. **Zero** have a click handler.

The Lift card renders a `›` chevron — the universal "there's more inside" signal — and nothing happens when you press it. The empty state makes it worse by promising what the card can't deliver:

> "Your completed sessions appear here — every exercise, set and weight. Useful before a session to know what you did last time."

You get the session name, date, duration, set count and a run-on list of exercise names. **No weights. No reps. No per-set detail. No way in.** There is no detail view anywhere in the file — `grep` for `histDetail|openHistory|sessionDetail` returns nothing.

This is sharper than it looks because the app *is* recording all of it — `lastFor()` reads exactly this data to prefill your next session. The information exists, is already used, and is unreachable.

**Fix:** make the card open a session detail. The data is already in `sp_lift_history`.

---

## 2. The back arrow means three different things

Same glyph, same corner, three mental models:

| Tab | Function | Behaviour |
|---|---|---|
| Lift | `liftBack()` | **Always** jumps to `start`, whatever depth you're at |
| Run | `runBack()` | `program` → `programs`, otherwise → `start` (one level up) |
| Stretch | `strBack()` | Full hierarchy, with a remembered `detailBack` origin |

Verified by pressing ← from a detail screen on each tab: Lift landed on `start`, Run on `programs`, Stretch on `start` from `area`.

Stretch's is the correct one. Lift's isn't really a back button — it's a Home button wearing a back arrow. That mismatch between what a control looks like and what it does is a reliable source of "this feels off" even when a user can't name why.

**Fix:** give Lift and Run the `strBack()` treatment — an explicit origin, one level at a time.

---

## 3. Lift's programs list can never be shown

`renderLiftPrograms()` is ~40 lines that render the list of lift programs. **It is unreachable.**

The only dispatch is `if (L.view === 'programs') L.programView ? renderProgramDetail(el) : renderLiftPrograms(el)`, and the only thing that ever sets `L.view = 'programs'` is `openProgramDetail(id)`, which always sets `L.programView` at the same time. The list runs only as a corrupted-state fallback when `programView` names a program that no longer exists.

So the header is titled "Programs", `liftBack()` dutifully clears `programView` to "go back to the list" — and the list it's going back to has no route. This is standing rule §1 (dead navigation destinations), and `check.py` can't catch it because the function *is* defined and *is* referenced.

Compare Run, which has a real programs list reached via `setRunView('programs')`. The two tabs have diverged.

**Fix:** either route to the list (a "Programs" row on the Lift landing) or delete it and retitle the header to the program name.

---

## 4. "Start" doesn't start

Tapping **Start** on the Run hero does not start a run. It opens a target-setup screen.

The screen itself is well made — "No target" is pre-selected and there's a clear "Start run" button. But the target is explicitly labelled *optional* and defaults to none, so for the common case it's an interstitial that changes nothing. "Just go for a run" costs **5 taps** against **1 tap** for a planned one.

Worse, it's conditional: `doStartRun()` sends a *scheduled* run straight into the session and only an *unscheduled* one through setup. Same button, same word, two behaviours, no signal which you'll get.

**Fix:** either start immediately and let the target be set during the run, or rename the hero button to "Set up run".

---

## 5. Tabs remember, back doesn't

`switchTab()` doesn't reset sub-views. Leave Lift in History, go to Run, come back — you're still in History. On its own that's defensible. Combined with #2 it isn't: you return to a screen you didn't choose, press the back arrow expecting the previous screen, and land somewhere else again.

**Fix:** pick one rule and apply it on all five tabs. I'd reset to root on tab tap — it's the more predictable half, and the plan/today tabs already behave that way.

---

## 6. Settings are only on Today

The gear lives on the Today header and nowhere else. To change rest length mid-workout:

1. End or back out of the workout
2. Tab to Today
3. Gear
4. Scroll to "Longest rest"
5. Choose
6. Navigate back and restart

**Six steps, and it costs you the session.** This is exactly the friction behind "the time between sets seems way too long" — the control existed, but not where you were standing.

**Fix:** a rest control on the rest overlay itself ("Shorten rests" while it's counting down), and/or reach Settings from any tab header.

---

## 7. The default rest is the dogmatic one

`S.restCap` defaults to `0` ("match the exercise"), so a brand-new user gets the library values:

| Exercise | Default rest |
|---|---|
| Barbell Squat | **240s** |
| Deadlift | **240s** |
| Barbell Bench Press | **180s** |
| Bicep Curl | 60s |

Evidence-defensible, and I'd defend it in a coaching context. But this is a personal app for you, family and friends, and four minutes of standing still is the first thing a casual user will hate. The ACSM 2026 position explicitly weakens rigid rest prescription, so the *default* doesn't have to be the maximal one.

**Fix:** default `restCap` to 90–120s. Everything stays adjustable, the setting still offers "Match the exercise" for anyone who wants it.

---

## 8. The first-run experience points at planning, not doing

A fresh install opens on Today with "Nothing planned today" and one button: **Plan today** → the Plan tab. So the app's first instruction to someone who wants to train *right now* is to go and do scheduling admin.

The 1-tap path is the best thing in the app and it's invisible until you've already planned. Unplanned, the same workout costs 4 taps through Lift.

**Fix:** give the empty state direct actions — "Lift", "Run", "Stretch" — alongside "Plan today".

---

## Measured tap costs

| Journey | Taps |
|---|---|
| Start a session already on today's plan | **1** |
| Start a lift from scratch (Lift → program → day → Start) | **4** |
| "Just go for a run" | **5** |
| Stretch your back | 3 |
| Log one exercise, defaults accepted | 3 |
| Log one exercise, weight wrong (60 → 40kg) | 11 |
| Whole 5-exercise workout, weights right | 20 |
| Find what you lifted last week | 2 — **then a dead end** |
| Change rest length mid-workout | 6 + lose the session |

---

## Suggested order

**Fix the broken promises first** — they're small and they're what makes it feel unfinished:

1. History detail view (#1)
2. Unify the back buttons on Stretch's model (#2)
3. Route or remove the Lift programs list (#3)
4. Rest control on the rest overlay (#6)

**Then the defaults and first-run** — cheap, high impact:

5. `restCap` default to 90s (#7)
6. Direct actions in Today's empty state (#8)

**Then the bigger call:**

7. "Start" vs "Set up" on Run (#4)
8. One tab-reset rule across all five (#5)

Items 1–6 are contained changes. 7 and 8 are decisions about what the app *is*, and worth talking through before coding.
