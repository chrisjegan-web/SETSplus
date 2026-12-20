#!/usr/bin/env python3
"""Content audit for the stretch library. This reports STATUS, it does not
certify safety. Only a physio can move a stretch from 'unverified' to 'reviewed'."""
import re, sys
src = open(sys.argv[1] if len(sys.argv)>1 else 'setsplus-v2.html').read()
pool = src[src.index('const STRETCH_POOL = {'):src.index('// ── WARM-UP LIBRARY')]
# Provenance markers we've been leaving in the source:
#   V1-audited  -> no "pending review" / "fresh" comment (came through the original expert review)
#   pending     -> "// pending review"  (I added to fix thinness)
#   fresh       -> "// fresh, pending review" (written this session, anatomy-checked only)
rows=[]
for cat_m in re.finditer(r"'([\w ]+)': \[(.*?)\n    \],", pool, re.S):
    cat = cat_m.group(1)
    for line in cat_m.group(2).split('\n'):
        m = re.search(r"n:'((?:[^'\\]|\\.)*)'", line)
        if not m: continue
        name = m.group(1).replace("\\'","'")
        diff = (re.search(r'diff:(\d+)', line) or [None,'?'])[1]
        bil  = 'b:1' in line
        if 'fresh' in line:        status='UNVERIFIED (written this session)'
        elif 'pending review' in line: status='UNVERIFIED (added for depth)'
        else:                      status='reviewed (V1 expert audit)'
        rows.append((cat,name,diff,bil,status))
from collections import Counter
by_status = Counter(r[4].split(' (')[0] for r in rows)
by_diff   = Counter(r[2] for r in rows)
print(f"STRETCH LIBRARY AUDIT — {len(rows)} stretches, {len(set(r[0] for r in rows))} categories\n")
print("PROVENANCE (this is the number that matters):")
for k,v in by_status.items(): print(f"   {v:3}  {k}")
print(f"\nDIFFICULTY:")
for d in ['1','2','3','?']:
    if by_diff[d]: print(f"   {by_diff[d]:3}  {'easy' if d=='1' else 'moderate' if d=='2' else 'advanced' if d=='3' else 'UNRANKED'}")
# Coverage: does every area have enough at each difficulty to offer easier/deeper?
print(f"\nDEPTH PER CATEGORY (can it offer easier/deeper swaps?):")
for cat in sorted(set(r[0] for r in rows)):
    ds = sorted(set(r[2] for r in rows if r[0]==cat))
    n = sum(1 for r in rows if r[0]==cat)
    flag = '' if len(ds)>1 else '  <- single difficulty, no easier/deeper'
    print(f"   {cat:14} {n} stretch{'es' if n>1 else '' :2} diff {','.join(ds)}{flag}")
# ── BILATERAL SANITY: does a "per-side" flag match a one-sided movement? ──
import re as _re
ONE = _re.compile(r'\bone (leg|knee|arm|foot|hand|side|forearm|heel)\b|the (back|top|front|raised|bottom|other) (leg|knee|arm|foot|hand|hip|thigh)|opposite (leg|knee|arm|shoulder|thigh)|cross one|look over one|to one side')
SYM = _re.compile(r'\bboth (knees|legs|arms|hands|feet)\b|soles of your feet|feet together|fold forward|inverted v|arms out wide|round (your|the)|arch (your|the)|hang from')
print("\nBILATERAL CHECK (per-side flag vs movement):")
_bad=0
for cat,name,diff,bil,status in rows:
    line = next((l for l in pool.split("\n") if _re.search(r"n:'"+_re.escape(name.replace("'","\\'"))+"'", l)), "")
    instr = " ".join(_re.findall(r"'((?:[^'\\]|\\.)*)'", line.split("i:[")[1])).lower() if "i:[" in line else ""
    one, sym = bool(ONE.search(instr)), bool(SYM.search(instr))
    if bil and sym and not one: print(f"   FLAG: {name} marked per-side but reads symmetric"); _bad+=1
    if (not bil) and one and not sym: print(f"   FLAG: {name} reads one-sided but not marked per-side"); _bad+=1
print(f"   {'all consistent' if not _bad else str(_bad)+' to review'}")
# The unverified list, in full — this is what needs a physio's eyes
print(f"\nUNVERIFIED STRETCHES (need physio sign-off before you'd trust them on family):")
for cat,name,diff,bil,status in rows:
    if 'UNVERIFIED' in status: print(f"   {cat:14} {name}")
