#!/usr/bin/env python3
"""Verification suite for setsplus-v2.html. Run before every handoff."""
import re, sys, tinycss2
from html.parser import HTMLParser

src = open(sys.argv[1] if len(sys.argv) > 1 else 'setsplus-v2.html').read()
fails = []
def chk(name, ok, detail=''):
    print(f"  {'PASS' if ok else 'FAIL'}  {name}{'' if ok else '  -> ' + str(detail)}")
    if not ok: fails.append(name)

js  = re.search(r'<script>(.*?)</script>', src, re.S).group(1)
css = re.search(r'<style>(.*?)</style>',  src, re.S).group(1)

# Strip comments + string/template literals so we only see real code
code = re.sub(r'/\*.*?\*/', '', js, flags=re.S)
code = re.sub(r'//[^\n]*', '', code)
code = re.sub(r'`(?:[^`\\]|\\.)*`', '``', code)
code = re.sub(r"'(?:[^'\\\n]|\\.)*'", "''", code)
code = re.sub(r'"(?:[^"\\\n]|\\.)*"', '""', code)

defined  = set(re.findall(r'\bfunction\s+(\w+)', code))
defined |= set(re.findall(r'\b(?:const|let|var)\s+(\w+)', code))
# Function parameters are in-scope callables too (e.g. an invoked callback param).
for plist in re.findall(r'\bfunction\s+\w+\s*\(([^)]*)\)', code):
    for p in plist.split(','):
        p = p.strip().split('=')[0].strip().lstrip('.')
        if re.fullmatch(r'\w+', p): defined.add(p)
BUILTIN = {'if','for','while','switch','catch','return','typeof','new','function','else','do','delete',
 'parseInt','parseFloat','setTimeout','setInterval','clearTimeout','clearInterval','isNaN','isFinite','requestAnimationFrame',
 'JSON','Math','Object','Array','String','Number','Date','Set','Map','Boolean','Promise','Error','RegExp',
 'console','document','window','localStorage','navigator','alert','confirm','of','in','await','async','void','yield'}
# Calls NOT preceded by a dot = free identifiers
called = set(m.group(1) for m in re.finditer(r'(?<![.\w$])([a-z_]\w*)\s*\(', code))
chk('every called function is defined', not (called - defined - BUILTIN), sorted(called - defined - BUILTIN))

fns = re.findall(r'\bfunction\s+(\w+)', code)
dupes = {f for f in fns if fns.count(f) > 1}
chk('no duplicate function definitions', not dupes, dupes)

consts = re.findall(r'^(?:const|let)\s+(\w+)\s*=', code, re.M)
cdupes = {c for c in consts if consts.count(c) > 1}
chk('no duplicate top-level consts', not cdupes, cdupes)

errs = [r for r in tinycss2.parse_stylesheet(css, skip_whitespace=True, skip_comments=True) if r.type == 'error']
chk('CSS parses with no errors', not errs, errs[:2])

uv = set(re.findall(r'var\((--[a-z\-]+)', css)); dv = set(re.findall(r'^\s+(--[a-z\-]+)\s*:', css, re.M))
chk('every CSS var is defined', not (uv - dv), uv - dv)

classes = set()
for c in set(re.findall(r'class="([a-z][a-z0-9 \-]*)"', src)): classes |= set(c.split())
styled = set(re.findall(r'\.([a-z][a-z0-9\-]*)\s*[,{:.]', css))
chk('every class used is styled', not (classes - styled), classes - styled)

handlers = set(re.findall(r'on(?:click|input)="(\w+)\(', src))
chk('every inline handler resolves', not (handlers - defined), handlers - defined)

class P(HTMLParser):
    def __init__(s): super().__init__(); s.ids = {}
    def handle_starttag(s, t, a):
        d = dict(a)
        if d.get('id'): s.ids[d['id']] = s.ids.get(d['id'], 0) + 1
p = P(); p.feed(src)
dup = [k for k, v in p.ids.items() if v > 1]
chk('no duplicate element IDs', not dup, dup)

ids_needed = set(re.findall(r"getElementById\('([\w\-]+)'\)", js))
static_ids = set(p.ids.keys())
dynamic = {'st-clock','st-ring','st-pause','day-sheet','sp-toast','clear-day-btn','cs-library','cs-search','greeting-name','st-swap-overlay','st-side-label',
           'rs-clock','rs-ring','rs-dist','rs-pace','rs-elapsed','rs-topscrim','rs-topmark',
           'bd-list','bd-review','add-program','repeat-setup','clear-plan','plan-today'}  # created at runtime
chk('getElementById targets exist', not (ids_needed - static_ids - dynamic), ids_needed - static_ids - dynamic)

# Stretch library integrity
pool_cats = re.findall(r"^\s{4}'([\w ]+)': \[", js, re.M)
order = re.search(r"const STRETCH_ORDER = \[(.*?)\];", js, re.S)
ordered = set(re.findall(r"'([\w ]+)'", order.group(1))) if order else set()
chk('no stretch category invisible to buildRoutine', not (set(pool_cats) - ordered), set(pool_cats) - ordered)
chk('no instruction contradicts the 30s timer', not re.search(r"'[^']*\b(?:45|60) seconds\b", js))

print(f"\n{'ALL CHECKS PASS' if not fails else str(len(fails)) + ' FAILED: ' + ', '.join(fails)}")
sys.exit(1 if fails else 0)
