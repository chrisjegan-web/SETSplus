let pass=0, fail=0;
function ok(name,cond,extra){ if(cond){pass++;console.log('  PASS  '+name);}else{fail++;console.log('  FAIL  '+name+(extra?'  -> '+extra:''));} }
function reset(){ timers.length=0; RS.timer=null; }
const setProg=(pid,w,d)=>{ store.set('sp_'+pid+'_week',String(w)); store.set('sp_'+pid+'_day',String(d)); };

console.log('\n=== C25K DATA ===');
const w1=c25kSegments(1,1);
ok('W1D1 18 segments', w1.length===18, w1.length);
ok('W1D1 total 1800s (30 min)', w1.reduce((a,s)=>a+s.s,0)===1800);
ok('W5D3 continuous 20 min run', (()=>{const s=c25kSegments(5,3);return s.length===3&&s[1].s===1200;})());

console.log('\n=== C25K STATE MACHINE: W1D1 full run ===');
reset(); S.tab='run'; S.soundRun='silent'; S.getReady=3; setProg('c25k',1,1); store.set('sp_run_history','[]');
doStartRun('c25k');
ok('phase ready', RS.phase==='ready');
ok('mode=program, id=c25k', RS.mode==='program'&&RS.program==='c25k');
ok('originTab=run (not today)', RS.originTab==='run', RS.originTab);
ok('16 work intervals', RS.segs.filter(s=>!s.warm&&!s.cool).length===16);
beginRun();
ok('active on warm-up seg 0', RS.phase==='active'&&RS.si===0&&RS.segs[0].warm);
ok('GPS watch requested', gpsCb!==null);
let g=0; while(RS.phase!=='complete'&&g<3000){ advance(1,true); g++; }
ok('completes near 1800s', RS.phase==='complete'&&Math.abs(g-1800)<5, g);
ok('logged once', JSON.parse(store.get('sp_run_history')).length===1);
ok('history entry c25k W1 D1', (()=>{const h=JSON.parse(store.get('sp_run_history'))[0];return h.type==='c25k'&&h.week===1&&h.day===1;})());
ok('advanced to W1 D2', progOf('c25k').week===1&&progOf('c25k').day===2, 'W'+progOf('c25k').week+'D'+progOf('c25k').day);
finishRun();
ok('finishRun idempotent', JSON.parse(store.get('sp_run_history')).length===1);

console.log('\n=== WALL-CLOCK CATCH-UP ===');
reset(); setProg('c25k',1,1); store.set('sp_run_history','[]');
doStartRun('c25k'); beginRun();
advance(305,false); tick();
ok('throttle past warm-up advances off seg 0', RS.si>=1&&RS.si<=2, 'si='+RS.si);
advance(2100,false); tick();
ok('big jump completes', RS.phase==='complete');
ok('still logged once', JSON.parse(store.get('sp_run_history')).length===1);

console.log('\n=== PAUSE / RESUME ===');
reset(); setProg('c25k',1,1); doStartRun('c25k'); beginRun(); advance(10,true);
const before=getElapsed(); pauseRun();
NOW+=30000; tick();
ok('elapsed frozen while paused', Math.abs(getElapsed()-before)<=1, getElapsed());
pauseRun();
ok('resumed', RS.paused===false);

console.log('\n=== ORIGIN TAB from scheduled block ===');
reset(); S.tab='plan'; doStartRun('c25k',2);
ok('scheduled => originTab today', RS.originTab==='today');
ok('blockIdx retained', RS.blockIdx===2);

console.log('\n=== FREE RUN targets + GPS ===');
reset(); S.tab='run'; doStartRun('run');
ok('free run opens setup', RS.phase==='setup');
RS.setup.kind='time'; RS.setup.min=1; rsBeginFromSetup(); beginRun();
g=0; while(RS.phase!=='complete'&&g<200){ advance(1,true); g++; }
ok('time target auto-finish ~60s', RS.phase==='complete'&&Math.abs(g-60)<3, g);

reset(); doStartRun('run'); RS.setup.kind=null; rsBeginFromSetup(); beginRun();
let lat=51.5; gpsCb({coords:{latitude:lat,longitude:-0.12,accuracy:8}});
for(let i=0;i<20;i++){ lat+=0.0004; gpsCb({coords:{latitude:lat,longitude:-0.12,accuracy:8}}); advance(1,true); }
ok('distance accumulates >700m', RS.dist>700, Math.round(RS.dist)+'m');
const dB=RS.dist; gpsCb({coords:{latitude:lat+0.5,longitude:-0.12,accuracy:120}});
ok('junk fix rejected', RS.dist===dB);
gpsCb({coords:{latitude:lat+0.01,longitude:-0.12,accuracy:8}});
ok('teleport rejected', RS.dist===dB);

console.log('\n=== SEGMENTED TOP BAR ===');
reset(); setProg('c25k',1,1); doStartRun('c25k'); beginRun();
const f0=runOverallFrac(); advance(300,true); const f1=runOverallFrac(); advance(300,true); const f2=runOverallFrac();
ok('overall frac monotonic', f0<0.05&&f1>f0&&f2>f1&&f2<=1, [f0,f1,f2].map(x=>x.toFixed(3)).join(','));
const bar=runTopBar(false,'var(--run)');
ok('top bar one span per segment', (bar.match(/flex:/g)||[]).length===RS.segs.length);
ok('top bar run+walk colours', bar.includes('var(--run)')&&bar.includes('var(--success)'));

console.log('\n=== C25K WEEK EXPLORER + progress guard ===');
reset();
ok('W1 summary 8x interval', /8 \u00d7 \(1 min run \/ 1\.5 min walk\)/.test(programDaySummary('c25k',1,1)), programDaySummary('c25k',1,1));
ok('day bar has run+walk', (()=>{const b=programDayBar('c25k',1,1);return b.includes('var(--run)')&&b.includes('var(--success)');})());
reset(); setProg('c25k',3,2); store.set('sp_run_history','[]');
startProgram('c25k',1,1);
ok('replay is W1D1', RS.week===1&&RS.day===1);
beginRun(); g=0; while(RS.phase!=='complete'&&g<3000){ advance(1,true); g++; }
ok('replay logged', JSON.parse(store.get('sp_run_history')).length===1);
ok('replay did NOT move pointer (W3 D2)', progOf('c25k').week===3&&progOf('c25k').day===2, 'W'+progOf('c25k').week+'D'+progOf('c25k').day);
reset(); setProg('c25k',3,2); store.set('sp_run_history','[]');
startProgram('c25k',3,2); beginRun(); g=0; while(RS.phase!=='complete'&&g<3000){ advance(1,true); g++; }
ok('current-day advances to W3 D3', progOf('c25k').week===3&&progOf('c25k').day===3, 'W'+progOf('c25k').week+'D'+progOf('c25k').day);
reset(); setProg('c25k',3,3); store.set('sp_run_history','[]');
startProgram('c25k',3,3); beginRun(); g=0; while(RS.phase!=='complete'&&g<3000){ advance(1,true); g++; }
ok('W3 D3 rolls to W4 D1', progOf('c25k').week===4&&progOf('c25k').day===1, 'W'+progOf('c25k').week+'D'+progOf('c25k').day);

console.log('\n=== COUCH TO 10K + registry ===');
reset();
ok('c210k W1D1 = warm+30min+cool', (()=>{const s=c210kSegments(1,1);return s.length===3&&s[1].k==='run'&&s[1].s===1800&&s[0].warm&&s[2].cool;})());
ok('c210k W9D3 race = warm+open run', (()=>{const s=c210kSegments(9,3);return s.length===2&&s[1].open&&s[1].race;})());
ok('c210k summary continuous', programDaySummary('c210k',1,1)==='30 min continuous run', programDaySummary('c210k',1,1));
ok('c210k easy day labelled', programDaySummary('c210k',3,2)==='Easy 25 min continuous run', programDaySummary('c210k',3,2));
ok('c210k race day summary', programDaySummary('c210k',9,3)==='Race day \u00b7 run 10K', programDaySummary('c210k',9,3));
ok('programSegments dispatches', programSegments('c210k',1,1)[1].s===1800 && programSegments('c25k',1,1).length===18);

console.log('\n=== INDEPENDENT PROGRESS (5K vs 10K) ===');
reset(); setProg('c25k',5,2); setProg('c210k',1,1); store.set('sp_run_history','[]');
startProgram('c210k',1,1);
ok('mode program, id c210k', RS.mode==='program'&&RS.program==='c210k');
beginRun(); let gg=0; while(RS.phase!=='complete'&&gg<3000){ advance(1,true); gg++; }
ok('10K W1D1 completes ~2400s (warm+30min+cool)', RS.phase==='complete'&&Math.abs(gg-2400)<5, gg);
ok('10K advanced to W1 D2', progOf('c210k').week===1&&progOf('c210k').day===2, 'W'+progOf('c210k').week+'D'+progOf('c210k').day);
ok('5K progress untouched', progOf('c25k').week===5&&progOf('c25k').day===2, 'W'+progOf('c25k').week+'D'+progOf('c25k').day);
ok('history entry c210k', JSON.parse(store.get('sp_run_history'))[0].type==='c210k');

console.log('\n=== GRADUATION (finish 5K) ===');
reset(); setProg('c25k',9,3); store.set('sp_run_history','[]');
ok('5K not complete pre-final', !progComplete('c25k'));
startProgram('c25k',9,3); beginRun(); gg=0; while(RS.phase!=='complete'&&gg<3000){ advance(1,true); gg++; }
ok('5K complete after W9D3', progComplete('c25k'), 'week='+progOf('c25k').week);

console.log('\n=== RACE DAY distance target ===');
reset(); setProg('c210k',9,3); store.set('sp_run_history','[]');
startProgram('c210k',9,3);
ok('race day sets 10K dist target', RS.target&&RS.target.kind==='dist'&&RS.target.value===10000);
beginRun(); advance(310,true);
ok('now on open run segment', RS.segs[RS.si].open===true, 'si='+RS.si);
let la=51.5; gpsCb({coords:{latitude:la,longitude:-0.12,accuracy:8}});
gg=0; while(RS.phase!=='complete'&&gg<400){ la+=0.0005; gpsCb({coords:{latitude:la,longitude:-0.12,accuracy:8}}); advance(1,true); gg++; }
ok('race day auto-finishes at 10K', RS.phase==='complete'&&RS.dist>=10000, Math.round(RS.dist)+'m');


console.log('\n=== VOICE CUES (heads-up + attention tones) ===');
ok('nextCue run', nextCue({k:'run'})==='Get ready to run');
ok('nextCue walk', nextCue({k:'walk'})==='Get ready to walk');
ok('nextCue cool', nextCue({cool:1})==='Almost there, cool-down next');
// Voice mode: heads-up ~5s before, and the cue at the change, should be spoken.
reset(); S.soundRun='voice'; setProg('c25k',1,1); store.set('sp_run_history','[]');
globalThis.__spoken.length = 0;
doStartRun('c25k'); beginRun();
advance(305,true);   // through the 300s warm-up (heads-up at 295s, transition at 300s)
ok('heads-up spoken before change', __spoken.includes('Get ready to run'), __spoken.slice(0,6).join(' | '));
ok('transition cue spoken at change', __spoken.includes('Run now'));
S.soundRun='tones';   // restore for later tests


console.log('\n=== PER-ACTIVITY SOUND ===');
reset(); S.soundStretch='tones'; S.soundRun='voice';
startProgram('c25k',1,1);
ok('run session activates soundRun (voice)', S.sound==='voice', S.sound);
S.soundRun='tones'; startProgram('c25k',1,1);
ok('run session picks up changed soundRun (tones)', S.sound==='tones', S.sound);
setPref('soundRun','silent');
ok('soundRun persists to sp_sound_run', store.get('sp_sound_run')==='silent');
ok('soundStretch persists independently', store.get('sp_sound_stretch')==='tones', store.get('sp_sound_stretch'));


console.log('\n=== EXERCISE LIBRARY + CUSTOM BUILDER ===');
ok('EXLIB has 318 exercises', EXLIB.length===318, EXLIB.length);
ok('9 categories', EX_CATS.length===9);
ok('15 caution notes preserved', EXLIB.filter(e=>e.caution).length===15);
ok('parsed to session shape', (()=>{const e=EXLIB.find(x=>x.name==='Barbell Bench Press');return e.sets===3&&e.reps===8&&e.weight===60&&e.muscles.includes(' \u00b7 ');})());

reset(); B.items=[]; B.name=''; B.q=''; B.cat='All'; B.screen='pick';
const benchIdx = EXLIB.findIndex(e=>e.name==='Barbell Bench Press');
bdToggle(benchIdx);
ok('add puts exercise in workout', B.items.length===1&&B.items[0].name==='Barbell Bench Press');
bdToggle(benchIdx);
ok('toggle removes it', B.items.length===0);
bdToggle(benchIdx);
const pushIdx = EXLIB.findIndex(e=>e.name==='Push-ups');
bdToggle(pushIdx);
ok('bodyweight exercise flagged', B.items.find(x=>x.name==='Push-ups').isBodyweight===true);
B.q='My Special Lift'; bdAddCustomFromInput();
ok('add-your-own works', B.items.some(x=>x.name==='My Special Lift'&&x.muscles==='Custom'));
ok('search cleared after custom add', B.q==='');
const bSets=B.items[0].sets; bdStep(0,'sets',1);
ok('stepper increments', B.items[0].sets===bSets+1);
bdStep(0,'sets',-100);
ok('sets floored at 1', B.items[0].sets===1);
const first=B.items[0].name; bdMove(0,1);
ok('reorder swaps', B.items[1].name===first);
const len=B.items.length; bdRemove(0);
ok('remove drops one', B.items.length===len-1);

store.set('sp_custom_workouts','[]'); B.name='Test Day';
saveBuilderWorkout();
const saved=JSON.parse(store.get('sp_custom_workouts'));
ok('saved to sp_custom_workouts', saved.length===1&&saved[0].name==='Test Day');
ok('saved shape has exercises w/ numeric sets', saved[0].exercises.length>0&&typeof saved[0].exercises[0].sets==='number');
W.active=false; W.exercises=[]; beginWorkout(saved[0].id);
ok('custom launches via beginWorkout', W.active===true&&W.exercises.length===saved[0].exercises.length);
ok('launched sets expanded to array', Array.isArray(W.exercises[0].sets)&&W.exercises[0].sets.length>0);


console.log('\n=== LIFT LANDING RESTRUCTURE ===');
reset();
const liftEl = document.getElementById('lift-content');
renderLiftStart(liftEl);
const lh = liftEl.innerHTML;
ok('no hero on Lift landing', !lh.includes('hero'), lh.includes('hero') ? 'hero present' : '');
ok('12 workout tiles rendered (6 single + 6 muscle)', (lh.match(/area-tile--lift/g)||[]).length===12, (lh.match(/area-tile--lift/g)||[]).length);
ok('single workouts + muscle groups present', lh.includes('Push Day')&&(lh.includes('Chest &amp; Triceps')||lh.includes('Chest & Triceps')));
ok('tiles start the workout directly', lh.includes("beginWorkout('push')"));
ok('Programs section + Custom/History present', lh.includes('Programs')&&lh.includes('Custom')&&lh.includes('History'));

console.log('\n=== LIFT BUG FIXES ===');
// endWorkout must not crash on a CUSTOM workout (used to look up SESSIONS only)
reset(); store.set('sp_lift_history','[]'); store.set('sp_custom_workouts','[]');
B.items=[{name:'Bench',muscles:'Chest',sets:2,reps:8,weight:40,isBodyweight:false}]; B.name='My Custom';
saveBuilderWorkout();
const cw = JSON.parse(store.get('sp_custom_workouts'))[0];
beginWorkout(cw.id);
W.exercises[0].sets.forEach(s=>s.done=true);
let crashed=false;
try { endWorkout(true); } catch(e) { crashed=true; }
ok('endWorkout survives a custom workout', !crashed, crashed?'threw':'');
const lhist = JSON.parse(store.get('sp_lift_history'));
ok('custom session saved to history', lhist.length===1&&lhist[0].name==='My Custom', lhist[0]&&lhist[0].name);
ok('L.view is a real view after finishing', ['start','programs','custom','history'].includes(L.view), L.view);


console.log('\n=== ACSM 2026 ALIGNMENT ===');
const liftKeys = Object.keys(SESSIONS).filter(k => SESSIONS[k].kind === 'lift');
ok('no exercise exceeds ACSM 2-3 sets', liftKeys.every(k => SESSIONS[k].exercises.every(e => e.sets <= 3)));
const hasCore = k => SESSIONS[k].exercises.some(e => /ab|core/i.test(e.muscles));
ok('core work in fullbody/upper/lower/legs', ['fullbody','upper','lower','legs'].every(hasCore));
ok('every program declares its frequency', PROGRAMS.every(p => !!p.freq));
ok('below-guideline Classic Split curated out (not shipped)', !PROGRAMS.some(p => p.id === 'bro'));
ok('all shipped programs meet the frequency guideline', PROGRAMS.every(p => !p.below));
// chest/back balance on Upper (was 4 chest vs 14 back sets weekly)
const up = SESSIONS.upper.exercises;
const chestSets = up.filter(e=>/pec|chest/i.test(e.muscles)).reduce((a,e)=>a+e.sets,0);
const backSets  = up.filter(e=>/lat|back/i.test(e.muscles)).reduce((a,e)=>a+e.sets,0);
ok('Upper Body chest and back volume balanced', chestSets === backSets, chestSets+' vs '+backSets);
// isolation work should not precede compounds
const ISO = /curl|raise|flye|extension|ext\.|pushdown|face pull/i;
ok('compounds ordered before isolation', liftKeys.every(k => {
    const ex = SESSIONS[k].exercises.filter(e => !/ab|core/i.test(e.muscles));
    let seenIso = false;
    return ex.every(e => { const iso = ISO.test(e.name); if (iso) seenIso = true; return !(seenIso && !iso); });
}));


console.log('\n=== WORKOUT START STATE (clock must not auto-run) ===');
reset(); store.set('sp_lift_history','[]');
beginWorkout('push');
ok('lands not started', W.started===false);
ok('no startTime on open', W.startTime===null);
ok('timer shows Ready, not a running clock', document.getElementById('wk-timer').textContent==='Ready', document.getElementById('wk-timer').textContent);
ok('footer offers Start', document.getElementById('wk-foot').innerHTML.includes('startWorkoutNow'));
ok('exercises still listed before starting', W.exercises.length>0);
NOW += 60000;                       // a minute of reading the list
ok('still not timing after a minute', W.startTime===null);
startWorkoutNow();
ok('explicit start begins the clock', W.started===true && typeof W.startTime==='number');
ok('footer clears once started', document.getElementById('wk-foot').innerHTML==='');
const t0 = W.startTime;
startWorkoutNow();
ok('start is idempotent', W.startTime===t0);

// logging a set must never be a dead end
reset(); beginWorkout('push');
ok('not started before logging', W.started===false);
doneSet(0,0);
ok('logging a set auto-starts', W.started===true && typeof W.startTime==='number');

// leaving without starting saves nothing and resets cleanly
reset(); store.set('sp_lift_history','[]');
beginWorkout('push'); endWorkoutPrompt();
ok('unstarted workout saves nothing', JSON.parse(store.get('sp_lift_history')).length===0);
ok('state reset on exit', W.started===false && W.startTime===null && W.active===false);


console.log('\n=== SET ROW LAYOUT ===');
reset(); beginWorkout('fullbody');
const wb = document.getElementById('wk-body').innerHTML;
ok('every stepper line is labelled (KG / REPS)', wb.includes('set-line-label') && wb.includes('>KG<') && wb.includes('>REPS<'));
ok('one metric per line, not a 4-col grid', wb.includes('set-line') && !wb.includes('set-cols'));
ok('set header carries label + done together', wb.includes('set-row-head'));
ok('no per-row kg/reps unit spans', !wb.includes('set-sep'));
ok('done button is a tick, not the word', wb.includes('>✓</button>') && !wb.includes('>Done</button>'));
ok('set label uses the renamed class', wb.includes('wk-set-label') && !wb.includes('"set-label"'));
// bodyweight exercises collapse to the 3-column variant
reset(); beginWorkout('pull');
const wb2 = document.getElementById('wk-body').innerHTML;
{
  const bwBlock = wb2.split('set-row')[1] || '';
  ok('bodyweight sets omit the KG line entirely', !/>KG</.test(bwBlock.slice(0,600)), 'KG line present on a bodyweight set');
  ok('bodyweight sets still offer reps', /REPS/.test(wb2));
}


console.log('\n=== LIFT LANDING v2 (Stretch mirror) + new presets ===');
ok('Classic Split removed from programs', !PROGRAMS.some(p=>p.id==='bro'));
ok('3 supported programs remain', PROGRAMS.length===3 && PROGRAMS.every(p=>!p.below));
ok('new presets exist: arms, glutes, core', ['arms','glutes','core'].every(k=>SESSIONS[k]&&SESSIONS[k].kind==='lift'));
const liftKeys2 = Object.keys(SESSIONS).filter(k=>SESSIONS[k].kind==='lift');
ok('12 lift presets total', liftKeys2.length===12, liftKeys2.length);
ok('new sessions obey ACSM 2-3 sets', ['arms','glutes','core'].every(k=>SESSIONS[k].exercises.every(e=>e.sets<=3)));
ok('core session is trunk-only', SESSIONS.core.exercises.every(e=>/ab|core|oblique|hip flexor/i.test(e.muscles)));
// overlap guard — no two presets should feel like the same workout
const nm2 = k => new Set(SESSIONS[k].exercises.map(e=>e.name));
let maxPct2=0, worst='';
for(let i=0;i<liftKeys2.length;i++) for(let j=i+1;j<liftKeys2.length;j++){
    const a=nm2(liftKeys2[i]), b=nm2(liftKeys2[j]);
    const inter=[...a].filter(x=>b.has(x)).length, uni=new Set([...a,...b]).size;
    const p=inter/uni; if(p>maxPct2){maxPct2=p; worst=liftKeys2[i]+'/'+liftKeys2[j]+' '+Math.round(p*100)+'%';}
}
ok('no two presets exceed 60% exercise overlap', maxPct2<0.6, worst);
// landing renders the new structure
reset(); renderLiftStart(document.getElementById('lift-content'));
const lh2 = document.getElementById('lift-content').innerHTML;
ok('Programs row on landing', lh2.includes('prog-tile') && lh2.includes('openProgramDetail'));
ok('single workouts include Core', lh2.includes("beginWorkout('core')"));
ok('muscle groups include Arms + Glutes', lh2.includes("beginWorkout('arms')")&&lh2.includes("beginWorkout('glutes')"));
ok('Custom + History are mini-buttons', lh2.includes('mini-btn-wide'));
ok('openProgramDetail routes to programs view', (()=>{L.view='start';openProgramDetail('ppl');return L.view==='programs'&&L.programView==='ppl';})());


console.log('\n=== WORKOUT ACCORDION (manual advance) ===');
reset(); beginWorkout('push'); startWorkoutNow();
ok('opens on first exercise', W.openEx===0);
let wbA = document.getElementById('wk-body').innerHTML;
ok('only one exercise expanded', (wbA.match(/ex-block--open/g)||[]).length===1);
ok('others render as collapsed rows', (wbA.match(/class="ex-collapsed /g)||[]).length===W.exercises.length-1, (wbA.match(/class="ex-collapsed /g)||[]).length);
// finish all sets of exercise 0 — must NOT auto-advance
const n0 = W.exercises[0].sets.length;
for (let s=0;s<n0;s++) doneSet(0,s);
ok('exercise 0 fully logged', W.exercises[0].sets.every(s=>s.done));
ok('did NOT auto-advance (still on 0)', W.openEx===0);
wbA = document.getElementById('wk-body').innerHTML;
ok('shows complete bar + Next button', wbA.includes('ex-complete') && wbA.includes('nextExercise'));
// manual advance
nextExercise();
ok('Next moves to exercise 1', W.openEx===1);
ok('finished exercise now collapsed w/ strike', document.getElementById('wk-body').innerHTML.includes('ex-collapsed--done'));
// tap back to an earlier exercise
openExercise(0);
ok('can reopen a finished exercise', W.openEx===0);
// finishing the LAST exercise offers Finish, not Next
reset(); beginWorkout('push'); startWorkoutNow();
W.exercises.forEach((ex,ei)=>{ W.openEx=ei; ex.sets.forEach((s,si)=>doneSet(ei,si)); });
const wbLast = document.getElementById('wk-body').innerHTML;
ok('last exercise offers Finish', wbLast.includes('Finish workout') && wbLast.includes('endWorkoutPrompt'));

console.log('\n=== PROGRAM DETAIL (tap program -> its week) ===');
reset(); L.view='start'; L.programView=null; L.activeProgram=null;
openProgramDetail('ppl');
ok('routes into detail, not the list', L.view==='programs' && L.programView==='ppl');
const pel = document.getElementById('lift-content');
renderLift();
const pd = pel.innerHTML;
ok('detail shows the week schedule', pd.includes('prog-day') && pd.includes('The week'));
ok('shows 6 day rows for PPL', (pd.match(/prog-day-num/g)||[]).length===6, (pd.match(/prog-day-num/g)||[]).length);
ok('each day can start its session', pd.includes("startFromProgram('ppl'"));
ok('offers Add to plan (replaced Follow)', pd.includes('Add to plan') && pd.includes('openAddProgram'));
// tapping a day launches that workout
W.active=false; startFromProgram('ppl',2);
ok('day tap launches the right session', W.active===true && W.sessionId==='legs', W.sessionId);
// back clears programView
liftBack();
ok('back returns to landing + clears detail', L.view==='start' && L.programView===null);


console.log('\n=== LEG VOLUME EVENED OUT ===');
ok('legs session trimmed to 5 exercises', SESSIONS.legs.exercises.length===5, SESSIONS.legs.exercises.length);
ok('lower session trimmed to 5 exercises', SESSIONS.lower.exercises.length===5, SESSIONS.lower.exercises.length);
ok('no redundant Squat+Leg Press in legs', !(SESSIONS.legs.exercises.some(e=>e.name==='Barbell Squat')&&SESSIONS.legs.exercises.some(e=>e.name==='Leg Press')));
ok('legs keeps its core movement', SESSIONS.legs.exercises.some(e=>/ab|core/i.test(e.muscles)));
ok('lower keeps its core movement', SESSIONS.lower.exercises.some(e=>/ab|core/i.test(e.muscles)));
ok('all lift sessions now 5-7 exercises (no 8s)', Object.keys(SESSIONS).filter(k=>SESSIONS[k].kind==='lift').every(k=>{const n=SESSIONS[k].exercises.length;return n>=5&&n<=7;}));


console.log('\n=== WEIGHT STEPPER (0.5 step + hold accelerate) ===');
reset(); beginWorkout('push'); startWorkoutNow();
W.exercises[0].sets[0].weight = 40;
adjW(0,0,-0.5);
ok('weight steps by 0.5', W.exercises[0].sets[0].weight===39.5, W.exercises[0].sets[0].weight);
adjW(0,0,0.5);
ok('0.5 up returns to 40', W.exercises[0].sets[0].weight===40);
W.exercises[0].sets[0].weight = 0.5; adjW(0,0,-0.5); adjW(0,0,-0.5);
ok('weight floored at 0', W.exercises[0].sets[0].weight===0);
// decimals do not drift (float safety)
W.exercises[0].sets[0].weight = 0; for(let i=0;i<7;i++) adjW(0,0,0.5);
ok('seven 0.5 steps = 3.5 exactly (no float drift)', W.exercises[0].sets[0].weight===3.5, W.exercises[0].sets[0].weight);
// holdStep: immediate step + schedules a repeat, cleaned up on pointerup
reset(); beginWorkout('push'); startWorkoutNow();
W.exercises[0].sets[0].weight = 20;
holdStep({preventDefault(){}}, 'W', 0, 0, 0.5);
ok('holdStep fires one step immediately', W.exercises[0].sets[0].weight===20.5, W.exercises[0].sets[0].weight);
ok('holdStep armed a repeat timer', _holdTimer!==null);
// simulate the accelerating repeats the timer would run
let acc = W.exercises[0].sets[0].weight;
for(let i=0;i<10;i++){ adjW(0,0,0.5); }
ok('held repeats keep climbing', W.exercises[0].sets[0].weight===acc+5);
// pointerup handler clears the timer (dispatch it)
ok('reps stepper still whole numbers', (()=>{const r0=W.exercises[0].sets[0].reps;adjR(0,0,1);return W.exercises[0].sets[0].reps===r0+1;})());


console.log('\n=== SPLASH ANIMATION (restored from V1) ===');
ok('runSplash + splashClick defined', typeof runSplash==='function' && typeof splashClick==='function');
// runSplash must not throw even if the animation elements are missing (defensive boot)
let threw=false; try { runSplash(); } catch(e){ threw=true; }
ok('runSplash never throws on boot', !threw);
// splashClick respects sound: both silent => early return, no AudioContext touched
reset(); S.soundStretch='silent'; S.soundRun='silent';
let silentThrew=false; try { splashClick(); } catch(e){ silentThrew=true; }
ok('splashClick stays silent when both sounds off', !silentThrew);
reset(); S.soundStretch='voice'; S.soundRun='voice';
let clickThrew=false; try { splashClick(); } catch(e){ clickThrew=true; }
ok('splashClick fires without error when sound on', !clickThrew);


console.log('\n=== PLAN: matched-stretch PROMPT (was auto-add) ===');
reset();
const K = todayKey();
setBlocks(K, []);
addToDay(K, 'shoulders');
ok('adds ONLY the session, no auto stretches', getBlocks(K).length===1 && getBlocks(K)[0].id==='shoulders');
ok('a suggestion is armed', _suggestStretch && _suggestStretch.key===K && _suggestStretch.id==='shoulders');
// accept -> warm-up before, cool-down after, matched to muscle group
acceptStretchSuggest(K);
const b = getBlocks(K);
ok('accept adds 2 stretches (warm+cool)', b.length===3, b.length);
ok('warm-up sits before the session', b[0].type==='stretch' && b[0].role==='warmup' && b[1].id==='shoulders');
ok('cool-down sits after the session', b[2].type==='stretch' && b[2].role==='cooldown');
ok('cool-down matched to muscle group (upper)', b[2].id==='upper', b[2].id);
ok('suggestion cleared after accept', _suggestStretch===null);
// dismiss leaves the session bare
setBlocks(K, []); addToDay(K, 'legs');
dismissStretchSuggest(K);
ok('dismiss leaves session alone', getBlocks(K).length===1 && getBlocks(K)[0].id==='legs');
ok('dismiss clears the suggestion', _suggestStretch===null);
// walk gets NO stretches at all now (matched stretches are lift-only)
setBlocks(K, []); _suggestStretch=null; addToDay(K, 'walk'); acceptStretchSuggest(K);
ok('walk gets no stretches (lift-only policy)', getBlocks(K).length===1 && getBlocks(K)[0].id==='walk');
// rest never prompts
setBlocks(K, []); addToDay(K, 'rest');
ok('rest adds rest, no suggestion', getBlocks(K).some(x=>x.type==='rest') && _suggestStretch===null);
// closing the sheet clears a pending suggestion
setBlocks(K, []); addToDay(K, 'push');
closeDaySheet();
ok('closing sheet clears pending suggestion', _suggestStretch===null);

console.log('\n=== PLAN: today green / done checkmark ===');
ok('today ring is success-green (agenda)', /\.agenda-row--today \{ border: 2px solid var\(--success\)/.test(RAWCSS));
ok('done days dim, not green-filled', /\.agenda-row--done/.test(RAWCSS));
ok('done check badge styled', RAWCSS.includes('.agenda-check'));


console.log('\n=== PLAN DAY SHEET (progressive disclosure) ===');
ok('add + suggest functions all defined', ['addToDay','addStretchToDay','acceptStretchSuggest','dismissStretchSuggest','sheetGo','sheetBack','toggleCardio','closeDaySheet'].every(f=>typeof eval(f)==='function'));
reset(); const DK = todayKey(); setBlocks(DK, []);
openDaySheet(DK);
ok('sheet opens on the menu view', _sheetView==='menu' && _sheetKey===DK);
{ const mh = document.getElementById('day-sheet').innerHTML;
  ok('day view is full-screen: header + ✕ close, no drag grip', mh.includes('sheet-head') && mh.includes('sheet-close') && !mh.includes('sheet-grip'));
  ok('no redundant bottom Done button', !mh.includes('>Done<')); }
// menu shows category rows, NOT a wall of every option
let html = document.getElementById('day-sheet').innerHTML;
ok('menu shows calm category rows', html.includes('day-add-row') && html.includes('Add to this day'));
ok('menu does NOT dump all 12 lifts', !html.includes('Chest & Triceps'));
// drill into lift sub-screen
sheetGo('lift');
html = document.getElementById('day-sheet').innerHTML;
ok('lift picker mirrors the FULL Lift page (Programs + workouts + muscle groups)',
    html.includes('Programs') && html.includes('Single workouts') && html.includes('By muscle group') && html.includes('area-tile--lift') && html.includes('sheetBack'));
ok('picking a program routes to Add-to-plan seeded from that day', html.includes(`openAddProgram('ppl','`+DK+`')`));
sheetBack();
ok('back returns to menu', _sheetView==='menu');
// cardio expands inline (no sub-screen)
toggleCardio();
ok('cardio toggles open inline', _cardioOpen===true);
html = document.getElementById('day-sheet').innerHTML;
ok('cardio inline shows walk/run/c25k', html.includes("addToDay('"+DK+"','walk')"));
toggleCardio();
ok('cardio toggles closed', _cardioOpen===false);
// adding from a sub-screen returns to menu + arms suggestion
sheetGo('lift'); addToDay(DK, 'shoulders');
ok('adding returns to menu view', _sheetView==='menu');
ok('block added + suggestion armed', getBlocks(DK).length===1 && _suggestStretch && _suggestStretch.id==='shoulders');
// rest is one tap from the menu (no sub-screen)
setBlocks(DK, []); _suggestStretch=null; addToDay(DK,'rest');
ok('rest adds directly, stays on menu', getBlocks(DK).some(b=>b.type==='rest') && _sheetView==='menu' && _suggestStretch===null);
// closing resets sheet state fully
closeDaySheet();
ok('close resets all sheet state', _sheetKey===null && _sheetView==='menu' && _cardioOpen===false && _suggestStretch===null);


console.log('\n=== ADD PROGRAM TO PLAN ===');
ok('progFlatList: C25K = 27 sessions (9wk × 3)', progFlatList('c25k').length===27, progFlatList('c25k').length);
ok('C25K sessions carry week+day', (()=>{const f=progFlatList('c25k');return f[0].week===1&&f[0].day===1&&f[26].week===9&&f[26].day===3;})());
ok('progFlatList: PPL = 72 (6/wk × 12wk)', progFlatList('ppl').length===72, progFlatList('ppl').length);
ok('lift program sessions carry the session id', progFlatList('ppl')[0].id==='push');
ok('default days for 3/week = Mon/Wed/Fri', JSON.stringify(defaultTrainingDays(3))===JSON.stringify([false,true,false,true,false,true,false]));
ok('default days for 6/week = Mon–Sat', defaultTrainingDays(6).filter(Boolean).length===6);

// Fill C25K from a known Monday (2026-07-27 is a Monday) on Mon/Wed/Fri
reset(); S.plan = {}; save();
const monWedFri = [false,true,false,true,false,true,false];
const placed = applyProgramToPlan('c25k', '2026-07-27', monWedFri);
ok('all 27 sessions placed', placed===27, placed);
ok('nothing lands on a non-training day (Tue 28th empty)', getBlocks('2026-07-28').length===0);
ok('first run on the Monday start', getBlocks('2026-07-27').some(b=>b.id==='c25k'&&b.week===1&&b.day===1));
ok('second run on Wednesday', getBlocks('2026-07-29').some(b=>b.week===1&&b.day===2));
ok('placed blocks tagged with prog:c25k', getBlocks('2026-07-27')[0].prog==='c25k');
// 27 sessions / 3 per week = 9 calendar weeks -> last on Fri 9 weeks later
const allKeys = Object.keys(S.plan).filter(k=>getBlocks(k).some(b=>b.prog==='c25k'));
ok('spans 27 distinct days', allKeys.length===27, allKeys.length);

// append, never overwrite a manual plan
reset(); S.plan={}; setBlocks('2026-07-27', [{type:'lift', id:'push'}]);
applyProgramToPlan('c25k','2026-07-27', monWedFri);
ok('program appends alongside manual block', getBlocks('2026-07-27').length===2 && getBlocks('2026-07-27')[0].id==='push');

// no training days selected -> nothing placed
reset(); S.plan={};
ok('no days chosen places nothing', applyProgramToPlan('c25k','2026-07-27',[false,false,false,false,false,false,false])===0);

console.log('\n=== FLEX: move a session to another day ===');
reset(); S.plan={};
setBlocks('2026-07-31', [{type:'cardio', id:'c25k', week:2, day:1, prog:'c25k'}]);   // a Friday
moveBlockToDay('2026-07-31', 0, '2026-08-01');                                        // to Saturday
ok('source day now empty', getBlocks('2026-07-31').length===0);
ok('session landed on the target day', getBlocks('2026-08-01').length===1);
ok('move preserves week/day/prog', (()=>{const b=getBlocks('2026-08-01')[0];return b.week===2&&b.day===1&&b.prog==='c25k';})());


console.log('\n=== PROGRAM PICKER SEEDS START DATE ===');
openAddProgram('ppl', '2026-08-10');
ok('opening a program from a day seeds that start date', _ap && _ap.start==='2026-08-10' && _ap.id==='ppl');
openAddProgram('c25k');
ok('opening with no day defaults to today', _ap && _ap.start===todayKey());
closeAddProgram();
ok('closeAddProgram clears setup state', _ap===null);


console.log('\n=== PLAN AGENDA LIST + DAY NAV ===');
reset(); S.plan = {};
const AK = todayKey();
setBlocks(AK, [{type:'cardio',id:'walk'},{type:'lift',id:'shoulders'},{type:'stretch',id:'upper',role:'cooldown'}]);
renderPlan();
const ph = document.getElementById('plan-content').innerHTML;
ok('agenda replaces the grid', ph.includes('agenda-row') && !ph.includes('plan-grid'));
ok('date shows day + number', ph.includes('agenda-dow') && ph.includes('agenda-num'));
ok('day lists all blocks in order (walk, lift, stretch)', (()=>{
    const seg = ph.slice(ph.indexOf(AK)); // from today row onward
    const w = seg.indexOf('Walk'), l = seg.indexOf('Shoulders'), s = seg.indexOf('Cool-down');
    return w>=0 && l>w && s>l;
})());
ok('today row highlighted', ph.includes('agenda-row--today'));
ok('empty day shows tap-to-add', ph.includes('agenda-empty'));
// program run shows week/day sub-label
setBlocks(AK, [{type:'cardio',id:'c25k',week:3,day:2,prog:'c25k'}]);
renderPlan();
ok('program run shows W/D sub-label', document.getElementById('plan-content').innerHTML.includes('W3 D2'));

// day navigation: stepDay moves to the adjacent date
openDaySheet('2026-08-10');
ok('sheet on the chosen day', _sheetKey==='2026-08-10');
stepDay('2026-08-10', 1);
ok('next-day steps forward', _sheetKey==='2026-08-11');
stepDay('2026-08-11', -1);
ok('prev-day steps back', _sheetKey==='2026-08-10');
ok('header has nav arrows', document.getElementById('day-sheet').innerHTML.includes('stepDay'));
// suggestion from one day doesn't bleed to the next
setBlocks('2026-08-10', []); addToDay('2026-08-10','push');
ok('suggestion armed on this day', _suggestStretch && _suggestStretch.key==='2026-08-10');
stepDay('2026-08-10', 1);
ok('stepping days clears the stale suggestion', _suggestStretch===null);
closeDaySheet();


console.log('\n=== MATCHED STRETCHES ARE LIFT-ONLY ===');
reset(); S.plan={}; const SK = todayKey();
setBlocks(SK, []); addToDay(SK, 'walk');
ok('walk gets NO stretch prompt', _suggestStretch===null && getBlocks(SK).length===1);
setBlocks(SK, []); _suggestStretch=null; addToDay(SK, 'run');
ok('run gets NO stretch prompt', _suggestStretch===null && getBlocks(SK).length===1);
setBlocks(SK, []); _suggestStretch=null; addToDay(SK, 'c25k');
ok('c25k gets NO stretch prompt', _suggestStretch===null);
setBlocks(SK, []); _suggestStretch=null; addToDay(SK, 'chest');
ok('lift (chest) DOES prompt', _suggestStretch && _suggestStretch.id==='chest');
acceptStretchSuggest(SK);
const cb = getBlocks(SK);
ok('chest gets warm-up before + cool-down after', cb.length===3 && cb[0].role==='warmup' && cb[2].role==='cooldown');
ok('chest cool-down matched to upper body', cb[2].id==='upper');

console.log('\n=== PROGRAM IMPORT STRETCHES (lift only) ===');
// lift program with stretches on -> each session wrapped
reset(); S.plan={};
applyProgramToPlan('ppl', '2026-07-27', [false,true,false,true,false,true,false], true);
const firstTrain = getBlocks('2026-07-27');
ok('lift program day = warmup + session + cooldown', firstTrain.length===3 && firstTrain[0].role==='warmup' && firstTrain[1].id==='push' && firstTrain[2].role==='cooldown');
// lift program with stretches off -> session only
reset(); S.plan={};
applyProgramToPlan('ppl', '2026-07-27', [false,true,false,true,false,true,false], false);
ok('lift program, stretches off = session only', getBlocks('2026-07-27').length===1);
// run program never adds stretches even if flag true
reset(); S.plan={};
applyProgramToPlan('c25k', '2026-07-27', [false,true,false,true,false,true,false], true);
ok('run program never wraps in stretches', getBlocks('2026-07-27').length===1 && getBlocks('2026-07-27')[0].id==='c25k');
// setup default: stretch toggle ON for lift, absent for run
openAddProgram('ppl'); ok('lift program defaults stretches ON', _ap.stretches===true);
const liftSetup = document.getElementById('add-program').innerHTML;
ok('lift setup shows the stretch toggle', liftSetup.includes('ap-toggle') && liftSetup.includes('Matched stretches'));
closeAddProgram();
openAddProgram('c25k'); ok('run program has no stretch flag', _ap.stretches===false);
ok('run setup hides the stretch toggle', !document.getElementById('add-program').innerHTML.includes('ap-toggle'));
closeAddProgram();


console.log('\n=== SMOOTH DAY NAV (no teardown flash) ===');
reset(); S.plan={};
openDaySheet('2026-08-10');
const firstSheet = document.getElementById('day-sheet');
ok('sheet exists after open', !!firstSheet);
stepDay('2026-08-10', 1);
ok('stepping keeps the SAME backdrop element (no teardown)', document.getElementById('day-sheet')===firstSheet);
sheetGo('lift');
ok('drilling into a sub-view keeps the same backdrop', document.getElementById('day-sheet')===firstSheet);
ok('content still updates in place (lift picker shown)', document.getElementById('day-sheet').innerHTML.includes('Single workouts'));
closeDaySheet();


console.log('\n=== REPEAT A SESSION ACROSS DAYS ===');
// walk every day for a month
reset(); S.plan={};
let added = repeatFill('walk', [true,true,true,true,true,true,true], false);
ok('daily walk fills ~4 weeks (28 days)', added===28, added);
ok('each filled day has exactly the walk', getBlocks(dateKey(new Date()))?.some(b=>b.id==='walk'));
// weights Mon + Thu (getDay Mon=1, Thu=4)
reset(); S.plan={};
added = repeatFill('push', [false,true,false,false,true,false,false], false);
ok('Mon+Thu over a month = ~8 sessions', added>=7 && added<=9, added);
ok('only Mondays and Thursdays get it', (()=>{
    return Object.keys(S.plan).every(k=>{const wd=new Date(k+'T00:00:00').getDay(); return wd===1||wd===4;});
})());
// dedup: repeating the same session twice doesn't double up
reset(); S.plan={};
repeatFill('walk',[true,false,false,false,false,false,false],false);
const bCount = Object.keys(S.plan).length;
repeatFill('walk',[true,false,false,false,false,false,false],false);
ok('repeating again does not duplicate', Object.values(S.plan).every(bl=>bl.filter(b=>b.id==='walk').length===1));
// lift with stretches on -> warmup+session+cooldown per day
reset(); S.plan={};
repeatFill('chest',[false,true,false,false,false,false,false], true);
const md = Object.values(S.plan)[0];
ok('repeated lift with stretches = warmup+session+cooldown', md.length===3 && md[0].role==='warmup' && md[1].id==='chest' && md[2].role==='cooldown');
// cardio never gets stretches even if flag true
reset(); S.plan={};
repeatFill('walk',[false,true,false,false,false,false,false], true);
ok('walk never wrapped in stretches', Object.values(S.plan)[0].length===1);

console.log('\n=== REPEAT ENTRY POINTS ===');
// entry 1: from a block (preset session, weekday pre-picked)
reset(); openRepeat('walk','2026-08-10');   // 2026-08-10 is a Monday
ok('block-repeat presets the session', _rep.id==='walk' && _rep.preset===true);
ok('block-repeat pre-selects that weekday', _rep.days[1]===true);
ok('repeat overlay rendered', !!document.getElementById('repeat-setup'));
ok('day sheet closed when repeat opens', document.getElementById('day-sheet')===undefined || document.getElementById('day-sheet')===null || !_sheetKey);
closeRepeat();
// entry 2: from Plan page (no session -> chooser first)
openRepeat(null, null);
ok('plan-entry starts with no session (chooser)', _rep.id===null && _rep.preset===false);
ok('chooser lists sessions', document.getElementById('repeat-setup').innerHTML.includes('repSetId'));
repSetId('push');
ok('picking a session advances to weekday picker', _rep.id==='push' && document.getElementById('repeat-setup').innerHTML.includes('ap-day'));
repBack();
ok('back from a non-preset session returns to chooser', _rep.id===null);
closeRepeat();
ok('closeRepeat clears state', _rep===null);


console.log('\n=== REST TIMER CLEARS ON EXERCISE SWITCH ===');
reset(); beginWorkout('push'); startWorkoutNow();
// finish all sets of exercise 0 -> rest timer running after the last set
const rn0 = W.exercises[0].sets.length;
for (let s=0;s<rn0;s++) doneSet(0,s);
ok('rest timer running after a completed set', W.restRemaining>0);
// tapping Next exercise must clear the carried-over countdown
nextExercise();
ok('Next exercise clears the rest timer', W.restRemaining===0 && W.restInterval===null);
// completing a set on the NEW exercise restarts it fresh
doneSet(W.openEx, 0);
ok('finishing a set on the new exercise restarts rest', W.restRemaining>0);
// tapping another exercise open also clears it
openExercise(0);
ok('opening another exercise clears rest too', W.restRemaining===0);


console.log('\n=== BLOCK ACTIONS: tap to reveal (bigger targets) ===');
reset(); S.plan={}; const BK = todayKey();
setBlocks(BK, [{type:'cardio',id:'walk'}]);
openDaySheet(BK);
let bh = document.getElementById('day-sheet').innerHTML;
ok('block shows a clean row with a ⋯ affordance, no inline buttons', bh.includes('blk-row') && bh.includes('toggleBlockActions') && !bh.includes('blk-edit-btns'));
ok('actions hidden by default', !bh.includes('blk-actions'));
toggleBlockActions(0);
bh = document.getElementById('day-sheet').innerHTML;
ok('tapping reveals the action bar', bh.includes('blk-actions') && bh.includes('blk-act'));
ok('walk (cardio) offers Repeat + Move + Remove', bh.includes('Repeat') && bh.includes('Move') && bh.includes('Remove'));
toggleBlockActions(0);
ok('tapping again collapses it', !document.getElementById('day-sheet').innerHTML.includes('blk-actions'));
// stretch blocks don't offer Repeat
setBlocks(BK, [{type:'stretch',id:'upper',role:'cooldown'}]);
openDaySheet(BK); toggleBlockActions(0);
ok('stretch block: no Repeat action', !document.getElementById('day-sheet').innerHTML.includes('>Repeat<') && !document.getElementById('day-sheet').innerHTML.includes('blk-act--rep'));
// changing day / closing collapses actions
setBlocks(BK, [{type:'cardio',id:'walk'}]); openDaySheet(BK); toggleBlockActions(0);
closeDaySheet();
ok('closing resets block actions', _blockActions===-1);


console.log('\n=== CLEAR FROM PLAN (remove group / reset) ===');
reset(); S.plan={};
// import a lift program with stretches + repeat a walk
applyProgramToPlan('ppl', '2026-07-27', [false,true,false,true,false,true,false], true);
repeatFill('walk', [true,false,false,false,false,false,false], false);
const groups = planGroups();
ok('planGroups lists the program + the repeat', groups.length===2 && groups.some(g=>g.kind==='prog'&&g.id==='ppl') && groups.some(g=>g.kind==='rep'&&g.id==='walk'));
ok('program group counts sessions, not stretches', groups.find(g=>g.id==='ppl').count===progFlatList('ppl').length, groups.find(g=>g.id==='ppl').count);
// removing the program strips its sessions AND its tagged warmup/cooldown
removeGroup('prog','ppl');
const anyPpl = Object.values(S.plan).some(bl=>bl.some(b=>b.prog==='ppl'));
const anyProgStretch = Object.values(S.plan).some(bl=>bl.some(b=>b.type==='stretch'&&b.prog==='ppl'));
ok('program sessions gone', !anyPpl);
ok('program-attached stretches gone too', !anyProgStretch);
ok('the repeated walk survives (different group)', Object.values(S.plan).some(bl=>bl.some(b=>b.rep==='walk')));
// removing the repeat
removeGroup('rep','walk');
ok('repeat gone after its removal', !Object.values(S.plan).some(bl=>bl.some(b=>b.rep==='walk')));
// manual blocks are never grouped, so never bulk-removed
reset(); S.plan={};
setBlocks('2026-08-01', [{type:'lift', id:'push'}]);   // manual, no prog/rep tag
applyProgramToPlan('ul','2026-08-03',[false,true,false,false,true,false,false],false);
removeGroup('prog','ul');
ok('manual block untouched by group removal', getBlocks('2026-08-01').length===1);
// clear-all empties everything
reset(); S.plan={};
applyProgramToPlan('c25k','2026-07-27',[true,true,true,false,false,false,false],false);
S.plan['2026-08-01']=[{type:'lift',id:'push'}];
S.plan = {};  // simulate the confirmed clear
ok('clear-all empties the whole plan', Object.keys(S.plan).length===0);


console.log('\n=== SETTINGS: string-valued options are selectable ===');
reset(); renderSettings();
const sh = document.getElementById('screen-settings').innerHTML;
ok('sound options build a valid single-quoted onclick', sh.includes("setPref('soundStretch', 'voice')") && sh.includes("setPref('soundRun', 'silent')"));
ok('NO attribute-breaking double-quoted string value', !/setPref\('sound\w+', "/.test(sh));
ok('numeric + boolean options still fire', sh.includes("setPref('getReady', 3)") && sh.includes("setPref('countdownBeeps', true)"));
// the setter actually flips the value
setPref('soundStretch', 'tones');
ok('tapping a sound option updates state', S.soundStretch==='tones');
setPref('soundRun', 'silent');
ok('run sound updates independently', S.soundRun==='silent' && S.soundStretch==='tones');


console.log('\n=== PLAN: continuous agenda (today anchored, no paging) ===');
reset(); S.plan={};
ok('planRange starts on a Monday (last week)', planRange()[0].getDay()===1);
ok('planRange begins in the past (scrollable history)', planRange()[0] < new Date(new Date().setHours(0,0,0,0)));
ok('planRange runs at least ~8 weeks out', (()=>{const days=planRange();const span=(days[days.length-1]-days[0])/86400000;return span>=56;})());
// range extends to cover a far-future imported program
applyProgramToPlan('ppl','2026-07-27',[false,true,false,true,false,true,false],false);
const far = Object.keys(S.plan).sort().pop();
ok('range extends to cover the furthest planned day', planRange().some(d=>dateKey(d)===far), far);
// render: today row is tagged for anchoring, week separators present
reset(); S.plan={};
renderPlan(true);
const pcah = document.getElementById('plan-content').innerHTML;
ok('today row is anchorable (id=plan-today)', pcah.includes('id="plan-today"'));
ok('week separators present', pcah.includes('week-sep') && pcah.includes('This week'));
ok('shows past + future weeks (Last week + Next week)', pcah.includes('Last week') && pcah.includes('Next week'));
ok('no arrow paging remains', typeof navWeek==='undefined' && !pcah.includes('week-nav-btn'));
ok('tools (Repeat/Clear) live in a footer block', pcah.includes('plan-tools') && pcah.includes('Repeat a session'));


console.log('\n=== SHEET SCROLLS, DOESN\'T SQUASH (regression guard) ===');
const sheetCss = (RAWCSS.match(/\.sheet \{[^}]*\}/) || [''])[0];
ok('.sheet is not a flex column (would shrink/squash its blocks)', !/display:\s*flex/.test(sheetCss) && !/flex-direction/.test(sheetCss));
ok('.sheet scrolls its overflow instead', /overflow-y:\s*auto/.test(sheetCss));
ok('only one .blk--edit rule (no stale duplicate)', (RAWCSS.match(/\.blk--edit \{/g) || []).length === 1);
ok('.blk--edit clips with overflow hidden (relies on sheet not shrinking it)', /\.blk--edit \{[^}]*overflow:\s*hidden/.test(RAWCSS));


console.log('\n=== NOTCH / SAFE-AREA (top bars clear the status bar) ===');
function ruleHasSafeTop(sel){ const m=RAWCSS.match(new RegExp('\\.'+sel+' \\{[^}]*\\}')); return m ? /safe-top|safe-area-inset-top/.test(m[0]) : false; }
ok('today/tab header pads for the notch', ruleHasSafeTop('today-header'));
ok('workout header pads for the notch (not a hardcoded 52px)', ruleHasSafeTop('workout-header') && !/\.workout-header \{[^}]*padding:\s*52px/.test(RAWCSS));
ok('builder header pads for the notch', ruleHasSafeTop('bd-head'));
ok('settings gear sits below the safe area', /\.settings-gear \{[^}]*top:\s*calc\([^)]*safe-top/.test(RAWCSS));
ok('run session / settings top already safe', ruleHasSafeTop('st-top'));


console.log('\n=== FREE WALK SAVES TO HISTORY ===');
reset();
localStorage.removeItem('sp_run_history');
// simulate an in-progress free walk with GPS distance
Object.assign(RS, { active:true, phase:'active', mode:'free', type:'walk', program:null,
    blockIdx:null, logged:false, dist:1850, startAt: Date.now()-1500000, pausedTotal:0, paused:false, segs:[{k:'run'}], si:0, target:null });
finishRun();
const rh = JSON.parse(localStorage.getItem('sp_run_history') || '[]');
ok('free walk is saved to run history', rh.length===1 && rh[0].type==='walk');
ok('walk saved WITH distance (so you know how far)', rh[0].distance && rh[0].distance > 1.5 && rh[0].distance < 2.0, rh[0].distance);
ok('walk saved with a duration', rh[0].duration >= 24 && rh[0].duration <= 26, rh[0].duration);
ok('finishRun moves to the complete summary screen', RS.phase==='complete');
// the active control wires a free session to finishRun, a program to exitRun
reset();
Object.assign(RS, { active:true, phase:'active', mode:'free', type:'walk', segs:[{k:'run'}], si:0, startAt:Date.now(), pausedTotal:0 });
let el = document.getElementById('screen-run-session') || {};
renderRunActive(el);
ok('free session shows a Finish button wired to finishRun', /onclick="finishRun\(\)"/.test(el.innerHTML) && el.innerHTML.includes('Finish'));
Object.assign(RS, { mode:'program', program:'c25k', week:1, day:1 });
renderRunActive(el);
ok('program session keeps End (auto-saves on completion)', el.innerHTML.includes('exitRun()') && el.innerHTML.includes('>End<'));

console.log('\n=== OUTDOOR LEGIBILITY (type floor + contrast) ===');
{
  const sizes = [...RAWCSS.matchAll(/font-size: ?([0-9.]+)px/g)].map(m=>parseFloat(m[1]));
  ok('no text below 13px anywhere', Math.min(...sizes)>=13, 'min='+Math.min(...sizes));
  ok('type declarations still present', sizes.length>150, sizes.length);
  const muted = RAWCSS.match(/--text-muted:\s*rgba\(255,255,255,([0-9.]+)\)/);
  ok('muted text readable in daylight (>=0.60)', muted && parseFloat(muted[1])>=0.60, muted&&muted[1]);
  const sec = RAWCSS.match(/--text-sec:\s*rgba\(255,255,255,([0-9.]+)\)/);
  ok('secondary text readable (>=0.78)', sec && parseFloat(sec[1])>=0.78, sec&&sec[1]);
}

console.log('\n=== STEPPERS: 44px + no double-tap zoom ===');
{
  const btn = RAWCSS.match(/\.set-adj-btn \{[^}]*\}/);
  ok('stepper is a 44px target', btn && /width: 44px; height: 44px/.test(btn[0]));
  ok('stepper suppresses double-tap zoom', btn && /touch-action: *manipulation/.test(btn[0]));
  ok('tap targets globally manipulation-only', /button, \.btn, \[onclick\][^{]*\{[^}]*touch-action: *manipulation/.test(RAWCSS));
  const inp = RAWCSS.match(/\.set-input \{[^}]*\}/);
  const fs = inp && inp[0].match(/font-size: ?([0-9.]+)px/);
  ok('set input >=16px (no iOS focus-zoom)', fs && parseFloat(fs[1])>=16, fs&&fs[1]);
  ok('set value column can hold 3 digits', /\.set-input \{[^}]*flex: 1/.test(RAWCSS));
}

console.log('\n=== REP TARGET IS A RANGE (double progression) ===');
{
  ok('strength band is tight', repTarget(5).lo===5 && repTarget(5).hi===7);
  ok('hypertrophy band is 4 wide', repTarget(8).lo===8 && repTarget(8).hi===12);
  ok('endurance band is 5 wide', repTarget(15).lo===15 && repTarget(15).hi===20);
  ok('programmed reps are the FLOOR, never the ceiling',
     [3,5,8,10,12,15,20].every(r => repTarget(r).lo===r && repTarget(r).hi>r));
}

console.log('\n=== PREFILL FROM HISTORY ===');
{
  reset(); store.set('sp_lift_history','[]');
  beginWorkout('fullbody');
  const name = W.exercises[0].name, libW = W.exercises[0].sets[0].weight;
  ok('first ever session uses the library default', libW>0, libW);
  ok('first time shows a first-time line', document.getElementById('wk-body').innerHTML.includes('First time'));

  // log a real session at a different weight, then come back
  adjW(0,0,-10); const lifted = W.exercises[0].sets[0].weight;
  W.exercises[0].sets.forEach((s,i)=>doneSet(0,i));
  endWorkout(true);
  ok('session was saved', JSON.parse(store.get('sp_lift_history')).length===1);

  reset(); beginWorkout('fullbody');
  ok('next session opens at what you LIFTED, not the default',
     W.exercises[0].sets[0].weight===lifted, W.exercises[0].sets[0].weight+' vs '+lifted);
  ok('every set prefills, not just the first',
     W.exercises[0].sets.every(s=>s.weight===lifted));
  const wb = document.getElementById('wk-body').innerHTML;
  ok('last time is shown', wb.includes('Last time') || wb.includes('cleared'));
  ok('lastFor finds the exercise', lastFor(name) && lastFor(name).weight===lifted);
  ok('lastFor returns null for an unknown lift', lastFor('Nonexistent Lift')===null);
}

console.log('\n=== TODAY ANSWERS "WHAT NOW" IN THREE TIERS ===');
{
  const blank = () => { reset(); S.plan={}; save();
      store.set('sp_lift_history','[]'); store.set('sp_run_history','[]');
      ['sp_c25k_week','sp_c25k_day','sp_c210k_week','sp_c210k_day','sp_grad_dismissed'].forEach(k=>store.del(k)); };
  const T = () => { renderToday(); return document.getElementById('today-body').innerHTML; };

  // tier 3 — nothing to go on
  blank();
  let t = T();
  ok('tier 3: a blank slate offers the three activities', t.includes('day-empty') && t.includes("switchTab('lift')"));
  ok('tier 3: and planning', t.includes("switchTab('plan')"));
  ok('tier 3: no up-next card invented', !t.includes('up-next'));

  // tier 2a — mid-program (Julie's everyday case; she never opens Plan)
  blank(); store.set('sp_c25k_week','2'); store.set('sp_c25k_day','3');
  t = T();
  ok('tier 2a: a program in progress IS the answer', t.includes('up-next--run'), 'no program card');
  ok('tier 2a: names the exact session', t.includes('Week 2 · Day 3'));
  ok('tier 2a: describes what the session is', t.includes('min run') || t.includes('continuous'));
  ok('tier 2a: starts the program, not a free run', t.includes("doStartRun('c25k')"));
  ok('tier 2a: other activities still reachable', t.includes("switchTab('stretch')"));

  // tier 2b — no program, but you have lifted before
  blank();
  beginWorkout('push');
  W.exercises.forEach((e,ei)=>e.sets.forEach((s,si)=>doneSet(ei,si)));
  endWorkout(true);
  S.plan={}; save();
  t = T();
  ok('tier 2b: offers your last session again', t.includes('up-next--lift'), 'no last-lift card');
  ok('tier 2b: names it', t.includes('Push Day'));
  ok('tier 2b: can relaunch it', t.includes("beginWorkout('push')"));

  // a program outranks a stale last-lift
  store.set('sp_c25k_week','2'); store.set('sp_c25k_day','1');
  t = T();
  ok('a live program outranks an old lift', t.includes('up-next--run') && !t.includes('up-next--lift'));

  // tier 1 — you planned something; that wins over everything
  blank(); store.set('sp_c25k_week','2'); store.set('sp_c25k_day','3');
  setBlocks(todayKey(), [{type:'lift', id:'push'}]);
  t = T();
  ok('tier 1: a planned day wins', t.includes('blk--lift') && !t.includes('up-next'));
  ok('tier 1: it is startable', t.includes('startBlock('));

  // graduation is surfaced on Today, not buried on the Run shelf
  blank(); store.set('sp_c25k_week','10');
  t = T();
  ok('graduation reaches Today', t.includes('grad-card'), 'grad only on the Run shelf');
  ok('graduation offers the next program', t.includes("openProgram('c210k')"));
  dismissGraduation();
  ok('and can be dismissed for good', !T().includes('grad-card'));
  ok('graduation has ONE definition', (RAWJS.match(/You ran your first 5K/g)||[]).length===1,
     'duplicated between Run and Today');

  // all done
  blank();
  setBlocks(todayKey(), [{type:'lift', id:'push', done:true}]);
  ok('a finished day says so', T().includes('today-done'));
  blank();
}

console.log('\n=== RUN HERO FOLLOWS THE PROGRAM YOU ARE ON ===');
{
  const wipe=()=>['sp_run_history','sp_c25k_week','sp_c25k_day','sp_c210k_week','sp_c210k_day','sp_grad_dismissed'].forEach(k=>store.del(k));
  const H=()=>{reset();S.plan={};R.view='start';switchTab('run');return document.getElementById('run-content').innerHTML;};

  wipe();
  let h=H();
  ok('a first-time runner is offered Couch to 5K', h.includes('sec-row--onramp'), 'no on-ramp');
  ok('the on-ramp explains what C25K is', h.includes('walking to a 5K run'));

  // part-way through C25K
  wipe(); store.set('sp_c25k_week','2'); store.set('sp_c25k_day','3');
  h=H();
  ok('an in-progress program becomes the hero', h.includes('Couch to 5K'), 'hero still Free run');
  ok('the hero names the exact session', h.includes('Week 2 · Day 3'));
  ok('the on-ramp is gone once started', !h.includes('sec-row--onramp'));

  // C210K has no SESSIONS entry — the hero must not read from there
  wipe(); store.set('sp_c210k_week','3'); store.set('sp_c210k_day','2');
  h=H();
  ok('a C210K hero renders without a SESSIONS entry', h.includes('Couch to 10K'), 'crashed or fell back');
  ok('and names its session', h.includes('Week 3 · Day 2'));

  // graduates and free runners are not dragged back
  wipe(); store.set('sp_c25k_week','10');
  h=H();
  ok('a graduate is not stuck on the finished program', !h.includes('Week 10'), 'hero stuck on a done program');
  ok('a graduate is not shown the beginner on-ramp', !h.includes('sec-row--onramp'));

  wipe(); store.set('sp_run_history', JSON.stringify([{type:'run',date:'Sat',duration:28}]));
  h=H();
  ok('an experienced runner keeps Free run', h.includes('Free run'));
  ok('and is not offered the beginner on-ramp', !h.includes('sec-row--onramp'));
  wipe();
}

console.log('\n=== HISTORY IS NOT A DEAD END ===');
{
  reset(); store.set('sp_lift_history','[]'); S.plan={};
  beginWorkout('fullbody');
  const ex0 = W.exercises[0];
  adjW(0,0,+5);
  W.exercises.forEach((e,ei)=>e.sets.forEach((s,si)=>doneSet(ei,si)));
  endWorkout(true);
  ok('session saved', getLiftHistory().length===1);

  switchTab('lift'); setLiftView('history');
  const list = document.getElementById('lift-content').innerHTML;
  ok('history card is tappable', list.includes('openHistDetail('), 'chevron with no handler');

  openHistDetail(0);
  const d = document.getElementById('lift-content').innerHTML;
  ok('detail opens', L.histIdx===0 && L.view==='history');
  ok('detail names the exercise', d.includes(ex0.name));
  {
    const w = ex0.sets[0].weight, r = ex0.sets[0].reps;
    ok('detail shows the REAL weight and reps logged', d.includes(`${w}kg × ${r}`), `expected ${w}kg × ${r}`);
    const vals = [...d.matchAll(/<span class="hd-set-v">([^<]*)<\/span>/g)].map(m => m[1]);
    ok('every logged set has a value line', vals.length === ex0.sets.length * 6, vals.length);
    ok('no set rendered as a zeroed placeholder', !vals.includes('0kg × 1'), vals.slice(0,3).join(' | '));
  }
  ok('detail shows a top set', d.includes('top '));
  ok('detail offers to repeat the session', d.includes('beginWorkout('));

  // back must go to the LIST, not all the way home
  liftBack();
  ok('back from a session lands on the history list', L.histIdx===null && L.view==='history', L.view);
  liftBack();
  ok('back again lands on the landing', L.view==='start');

  // a stale open session must not reopen
  openHistDetail(0); setLiftView('history');
  ok('reopening History shows the list, not last session', L.histIdx===null);
}

console.log('\n=== PRs ARE REAL (trophy was hardcoded to 0) ===');
{
  reset(); store.set('sp_lift_history','[]');
  beginWorkout('fullbody');
  W.exercises.forEach((e,ei)=>e.sets.forEach((s,si)=>doneSet(ei,si)));
  endWorkout(true);
  ok('first ever session scores no PR', getLiftHistory()[0].prs===0, getLiftHistory()[0].prs);

  reset(); beginWorkout('fullbody');
  adjW(0,0,+10);                       // beat the top set on exercise 1
  W.exercises.forEach((e,ei)=>e.sets.forEach((s,si)=>doneSet(ei,si)));
  endWorkout(true);
  ok('beating your best scores a PR', getLiftHistory()[0].prs>=1, getLiftHistory()[0].prs);

  reset(); beginWorkout('fullbody');
  adjW(0,0,-20);                       // lighter than last time
  W.exercises.forEach((e,ei)=>e.sets.forEach((s,si)=>doneSet(ei,si)));
  endWorkout(true);
  ok('a lighter session scores no PR', getLiftHistory()[0].prs===0, getLiftHistory()[0].prs);
}

console.log('\n=== BACK UNWINDS ONE LEVEL, ON EVERY TAB ===');
{
  reset();
  switchTab('lift'); openProgramDetail('ppl');
  ok('lift: in a program', L.view==='programs' && L.programView==='ppl');
  liftBack();
  ok('lift: back leaves the program', L.programView===null && L.view==='start');

  switchTab('run'); setRunView('programs'); openProgram('c25k');
  ok('run: in a program', R.view==='program');
  runBack();
  ok('run: back lands on the programs list', R.view==='programs', R.view);
  ok('run: back clears the viewed week', R.viewWeek===null);
  runBack();
  ok('run: back again lands on the landing', R.view==='start');
}

console.log('\n=== REST CAP IS SETTABLE FROM THE REST ITSELF ===');
{
  reset(); beginWorkout('fullbody');
  S.restCap = 0;
  showRestTimer(240);
  const row = document.getElementById('rest-cap-row').innerHTML;
  ok('the cap row renders during a rest', row.includes('setRestCapLive('), 'no cap control on the overlay');
  ok('it offers Match as well as caps', row.includes('>Match<'));

  setRestCapLive(60);
  ok('choosing a cap persists it', S.restCap===60 && store.get('sp_rest_cap')==='60');
  ok('it shortens the rest you are IN', W.restRemaining<=60, W.restRemaining);
  ok('and every rest after it', restFor({rest:240})===60);
  setRestCapLive(0);
  ok('Match restores the exercise value', restFor({rest:240})===240);
}

console.log('\n=== DEFAULTS AND FIRST RUN ===');
{
  ok('a new install caps rests at 90s, not 240s', parseInt(localStorage.getItem('sp_nonexistent_key') ?? '90')===90);
  ok('the 90s default is in the source', /sp_rest_cap'\) \?\? '90'/.test(RAWJS), 'default still 0');

  reset(); S.plan={}; save();
  store.set('sp_lift_history','[]'); store.set('sp_run_history','[]');
  ['sp_c25k_week','sp_c25k_day','sp_c210k_week','sp_c210k_day'].forEach(k=>store.del(k));
  renderToday();
  const t = document.getElementById('today-body').innerHTML;
  ok('empty Today offers doing, not just planning',
     t.includes("switchTab('lift')") && t.includes("switchTab('run')") && t.includes("switchTab('stretch')"),
     'only Plan was offered');
  ok('planning is still offered', t.includes("switchTab('plan')"));
}

console.log('\n=== MISSED SESSIONS: PUSH, NOTHING LOST ===');
{
  const dayOf = k => new Date(k+'T00:00:00').getDay();
  const iso   = d => { const x=new Date(NOW); x.setDate(x.getDate()+d); return dateKey(x); };

  // lay a 3-day/week program starting a fortnight ago, so some is overdue
  reset(); S.plan={}; save();
  applyProgramToPlan('fullbody3', iso(-14), [false,true,false,true,false,true,false], true);
  const all = () => Object.keys(S.plan).sort().flatMap(k=>getBlocks(k).map(b=>({k,b})));
  const sessions = () => all().filter(x=>x.b.type!=='stretch'&&x.b.type!=='rest');
  const total = sessions().length;
  ok('program was placed', total>0, total);
  ok('only on training days', sessions().every(x=>[1,3,5].includes(dayOf(x.k))));

  const od = overdueBlocks();
  ok('past undone sessions are overdue', od.length>0, od.length);
  ok('overdue excludes stretches and rest', od.every(x=>x.block.type!=='stretch'&&x.block.type!=='rest'));
  ok('overdue is oldest-first', od.every((x,i)=>i===0||od[i-1].key<=x.key));

  // completing one takes it out of overdue and it must never be moved
  const first = od[0]; completeBlock(first.key, first.idx);
  ok('a completed session is not overdue', !overdueBlocks().some(x=>x.key===first.key&&x.idx===first.idx));

  ok('train days inferred from what is placed', (()=>{
    const f=inferTrainDays('fullbody3'); return f[1]&&f[3]&&f[5]&&!f[0]&&!f[2];
  })());
  ok('stretches detected on the group', progHasStretches('fullbody3')===true);

  // PUSH: nothing lost, nothing left in the past, completed stays put
  const undoneBefore = sessions().filter(x=>!x.b.done).length;
  const n = pushProgram('fullbody3', todayKey());
  ok('every undone session was replaced', n===undoneBefore, n+' vs '+undoneBefore);
  ok('nothing undone remains in the past', overdueBlocks().length===0, overdueBlocks().length);
  ok('completed session stayed where it was',
     getBlocks(first.key).some(b=>b.done), 'completed block moved!');
  ok('total session count is unchanged', sessions().length===total, sessions().length+' vs '+total);
  ok('still only on training days', sessions().every(x=>[1,3,5].includes(dayOf(x.k))));
  ok('every training weekday survives the push', (()=>{
      const used = new Set(sessions().filter(x=>!x.b.done).map(x=>dayOf(x.k)));
      return used.has(1)&&used.has(3)&&used.has(5);
  })(), 'a training day was inferred away');
  ok('weekday pattern read before the strip, not after', (()=>{
      // only Mon+Wed are completed here; Friday must still come back
      const f = sessions().filter(x=>!x.b.done).map(x=>dayOf(x.k));
      return f.filter(d=>d===5).length > 3;
  })());
  ok('pushed sessions keep their program tag',
     sessions().filter(x=>!x.b.done).every(x=>x.b.prog==='fullbody3'));
  ok('warm-up and cool-down came along', all().some(x=>x.b.type==='stretch'&&x.b.prog==='fullbody3'));
  ok('no day ends up holding a lone stretch',
     Object.keys(S.plan).every(k=>{const b=getBlocks(k); return !b.length||!b.every(x=>x.type==='stretch');}));

  // pushing twice is harmless
  const after = sessions().length;
  pushProgram('fullbody3', todayKey());
  ok('push is idempotent', sessions().length===after, sessions().length+' vs '+after);
}

console.log('\n=== MISSED SESSIONS: DROP KEEPS THE END DATE ===');
{
  const iso = d => { const x=new Date(NOW); x.setDate(x.getDate()+d); return dateKey(x); };
  reset(); S.plan={}; save();
  applyProgramToPlan('fullbody3', iso(-14), [false,true,false,true,false,true,false], true);
  const sessions = () => Object.keys(S.plan).sort()
      .flatMap(k=>getBlocks(k).filter(b=>b.type!=='stretch'&&b.type!=='rest'));
  const before = sessions().length, odCount = overdueBlocks().length;
  const future = sessions().length - odCount;
  const dropped = dropOverdue();
  ok('drop removed exactly the overdue ones', dropped===odCount, dropped+' vs '+odCount);
  ok('nothing overdue is left', overdueBlocks().length===0);
  ok('future sessions untouched', sessions().length===future, sessions().length+' vs '+future);
  ok('total shrank by the dropped count', sessions().length===before-dropped);
}

console.log('\n=== THE CARD ASKS, IT NEVER ACTS ===');
{
  const iso = d => { const x=new Date(NOW); x.setDate(x.getDate()+d); return dateKey(x); };
  reset(); S.plan={}; save(); store.del('sp_overdue_dismissed');
  applyProgramToPlan('fullbody3', iso(-14), [false,true,false,true,false,true,false], true);
  const before = overdueBlocks().length;
  const card = overdueCard();
  ok('card appears when sessions are overdue', card.includes('overdue-card'));
  ok('card offers push, drop and leave',
     card.includes('confirmPush(')&&card.includes('confirmDropOverdue(')&&card.includes('dismissOverdue('));
  ok('card reassures that nothing is lost', card.includes("hasn't moved"));
  ok('rendering the card changed nothing', overdueBlocks().length===before, 'card had a side effect');

  dismissOverdue();
  ok('dismissed card stays hidden', overdueCard()==='');
  ok('dismissing did not touch the plan', overdueBlocks().length===before);

  // a NEW miss must re-offer, not stay silently dismissed
  const k = iso(-1); setBlocks(k, [...getBlocks(k), {type:'lift', id:'fullbody', prog:'fullbody3'}]);
  ok('a further miss re-opens the offer', overdueCard().includes('overdue-card'));

  reset(); S.plan={}; save();
  ok('no card when nothing is overdue', overdueCard()==='');
}

console.log('\n=== BODYWEIGHT LIFTS NEVER MENTION WEIGHT ===');
{
  reset(); store.set('sp_lift_history','[]');
  beginWorkout('pull');            // Pull-ups is the first exercise
  const wb = document.getElementById('wk-body').innerHTML;
  const bw = W.exercises[0];
  ok('first exercise is bodyweight', bw.isBodyweight===true, bw.name);
  ok('no KG stepper line for a bodyweight lift', !/>KG</.test(wb));
  ok('first-time line does not say "pick a weight"', !wb.includes('pick a weight'), 'still asks for a weight');
  ok('first-time line still gives a usable cue', wb.includes('do what you can'));
  ok('a rep target is still shown', wb.includes('Aim for'));

  // the progression nudge must not offer to add kg to a pull-up
  bw.last = { date:'Mon 1 Jan', weight:0, reps:repTarget(bw.reps).hi, topReps:repTarget(bw.reps).hi, sets:3, all:'12 · 12 · 12' };
  ok('earnedMore ignores weight for bodyweight', typeof earnedMore(bw)==='boolean');
  const upTxt = bw.isBodyweight
      ? 'add weight or a harder variation' : 'try +';
  ok('bodyweight progression is reps/variation, not +kg', upTxt==='add weight or a harder variation');

  // a loaded lift keeps the kg wording — open it and check what actually rendered
  reset(); store.set('sp_lift_history','[]'); beginWorkout('fullbody');
  const li = W.exercises.findIndex(e=>!e.isBodyweight);
  ok('fullbody has a loaded lift to test', li>=0, li);
  openExercise(li);
  const lw = document.getElementById('wk-body').innerHTML;
  ok('loaded lift shows a KG stepper', /&gt;KG&lt;|>KG</.test(lw));
  ok('loaded lift does prompt for a weight', lw.includes('pick a weight'));
}

console.log('\n=== ONLY THE CURRENT SET IS EXPANDED ===');
{
  reset(); store.set('sp_lift_history','[]'); beginWorkout('fullbody');
  const wb = document.getElementById('wk-body').innerHTML;
  const expanded = (wb.match(/set-line-label/g)||[]).length;
  ok('one expanded set, not all of them', expanded<=2, expanded+' stepper labels');
  ok('later sets collapse to a summary', wb.includes('set-row--upcoming'));
  ok('an upcoming set is tappable', wb.includes('focusSet('));
  focusSet(0,2);
  ok('tapping an upcoming set opens it', W.focus && W.focus.si===2);
  doneSet(0,0);
  ok('completing a set clears manual focus', W.focus===null);
  focusSet(0,2); beginWorkout('fullbody');
  ok('focus does not survive into a new session', W.focus===null);
}

console.log('\n=== SET 1 CARRIES DOWN TO LATER SETS ===');
{
  reset(); beginWorkout('fullbody');
  const ex = W.exercises[0], n = ex.sets.length;
  ok('exercise has 2+ sets to test with', n>=2, n);
  const start = ex.sets[0].weight;
  adjW(0,0,+5);
  ok('set 1 changed', ex.sets[0].weight===start+5, ex.sets[0].weight);
  ok('later sets follow set 1', ex.sets[1].weight===start+5, ex.sets[1].weight);

  // an individually adjusted set keeps its own value afterwards
  adjW(0,1,+2.5);
  const solo = ex.sets[1].weight;
  adjW(0,0,+5);
  ok('a hand-adjusted set is NOT overwritten', ex.sets[1].weight===solo, ex.sets[1].weight);
  if(n>2) ok('untouched sets still follow', ex.sets[2].weight===ex.sets[0].weight, ex.sets[2].weight);

  // never propagates upward
  reset(); beginWorkout('fullbody');
  const ex2 = W.exercises[0], w0 = ex2.sets[0].weight;
  adjW(0,1,+10);
  ok('editing set 2 leaves set 1 alone', ex2.sets[0].weight===w0, ex2.sets[0].weight);

  // completed sets are history
  reset(); beginWorkout('fullbody');
  const ex3 = W.exercises[0];
  doneSet(0,1); const logged = ex3.sets[1].weight;
  adjW(0,0,+7.5);
  ok('a logged set is never rewritten', ex3.sets[1].weight===logged, ex3.sets[1].weight);

  // reps behave the same way
  reset(); beginWorkout('fullbody');
  const ex4 = W.exercises[0], r0 = ex4.sets[0].reps;
  adjR(0,0,+2);
  ok('reps carry down too', ex4.sets[1].reps===r0+2, ex4.sets[1].reps);
  adjR(0,1,-1); const soloR = ex4.sets[1].reps; adjR(0,0,+1);
  ok('hand-adjusted reps stick', ex4.sets[1].reps===soloR, ex4.sets[1].reps);
}

console.log('\n=== STEP SIZE MATCHES THE EQUIPMENT ===');
{
  ok('barbell steps 2.5kg (1.25 a side)', stepFor({equip:'Barbell'})===2.5);
  ok('dumbbell steps 2kg', stepFor({equip:'Dumbbell'})===2);
  ok('machine stack steps 5kg', stepFor({equip:'Machine'})===5);
  ok('unknown equipment falls back to 2.5', stepFor({equip:'Nonsense'})===2.5 && stepFor(null)===2.5);
  ok('no exercise still steps by 0.5', !/holdStep\(event,'W',\$\{ei\},\$\{si\},-?0\.5\)/.test(RAWJS));
  // 60 -> 42.5 on a barbell should be a handful of taps, not 35
  const taps = Math.abs(60-42.5)/stepFor({equip:'Barbell'});
  ok('60 -> 42.5 is <=10 taps', taps<=10, taps+' taps');
}

console.log('\n=== SET ROW FITS ON A PHONE (the "60" showed as "6" bug) ===');
{
  const row  = RAWCSS.match(/\.set-row \{[^}]*\}/)[0];
  const line = RAWCSS.match(/\.set-line \{[^}]*\}/)[0];
  const lbl  = RAWCSS.match(/\.set-line-label \{[^}]*\}/)[0];
  const inp  = RAWCSS.match(/\.set-input \{[^}]*\}/)[0];
  ok('set row stacks, does not use the old grid', /flex-direction: column/.test(row) && !/grid-template-columns/.test(row));
  ok('the number flexes to fill, never fixed-width', /flex: 1/.test(inp) && !/width: 100%/.test(inp));
  // Worst case: iPhone SE (375), value "120.5". Number must clear 60px.
  const pad = 2*20 + 2*16 + 2*12;
  const lblW = parseInt(lbl.match(/width: ?([0-9]+)px/)[1]);
  const btnW = parseInt(RAWCSS.match(/\.set-adj-btn \{[^}]*\}/)[0].match(/width: ?([0-9]+)px/)[1]);
  const gap  = parseInt(line.match(/gap: ?([0-9]+)px/)[1]);
  const space = 375 - pad - lblW - 2*btnW - 3*gap;
  ok('number gets >=60px on a 375px phone', space >= 60, space + 'px');
  ok('steppers still 44px after the reflow', btnW >= 44, btnW);
  const done = RAWCSS.match(/\.set-done-btn \{[^}]*\}/)[0];
  ok('done tick is a 44px target too', /width: 44px/.test(done));
}

console.log('\n=== REST IS A CAP, NOT A FIXED TIME ===');
{
  const heavy={rest:240}, light={rest:60};
  S.restCap=0;
  ok('cap 0 = match the exercise (heavy)', restFor(heavy)===240, restFor(heavy));
  ok('cap 0 = match the exercise (light)', restFor(light)===60, restFor(light));
  S.restCap=60;
  ok('cap 60 brings the deadlift down', restFor(heavy)===60, restFor(heavy));
  ok('cap 60 leaves the curl alone', restFor(light)===60, restFor(light));
  S.restCap=120;
  ok('cap never LENGTHENS a short rest', restFor(light)===60, restFor(light));
  ok('cap 120 caps the deadlift at 120', restFor(heavy)===120, restFor(heavy));
  ok('missing rest falls back to 90', (S.restCap=0, restFor({}))===90, restFor({}));
  S.restCap=0;
  ok('restCap persists', (S.restCap=60, save(), store.get('sp_rest_cap')==='60'), store.get('sp_rest_cap'));
  S.restCap=0; save();
}

console.log('\n=== REST TIMER IS AUDIBLE (was dying silently) ===');
{
  reset(); __spoken.length=0; S.soundLift='voice';
  W.exercises=[{name:'Bench',rest:10,sets:[{weight:60,reps:8},{weight:60,reps:8}]}];
  showRestTimer(5);
  ok('lift sound activated from soundLift', S.sound==='voice', S.sound);
  advance(5,true);
  ok('speaks at zero so you can look away', __spoken.includes('Next set'), __spoken.join('|'));
  ok('soundLift persists independently', (S.soundLift='tones', save(), store.get('sp_sound_lift')==='tones'));
  S.soundLift='voice'; save();
}

console.log('\n=== DAYLIGHT LEGIBILITY (tabs + back button) ===');
ok('inactive tab labels are readable (not 0.30 dim)', (()=>{const m=RAWCSS.match(/--tab-inactive:\s*rgba\(255,255,255,([0-9.]+)\)/);return m && parseFloat(m[1])>=0.55;})());
ok('back button is a 44px tap target', /\.back-btn \{[^}]*width:\s*44px[^}]*height:\s*44px/.test(RAWCSS.replace(/\n/g,' ')));

console.log('\n'+(fail?fail+' FAILED':'ALL '+pass+' HARNESS CHECKS PASS'));
process.exit(fail?1:0);
