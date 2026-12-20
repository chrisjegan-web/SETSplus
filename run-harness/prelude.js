// ── SETS+ V2 node harness prelude ──────────────────────────────────────────────
// Fakes DOM / localStorage / GPS / WakeLock / audio / speech + a controllable
// clock, so the real app JS can be loaded and its state machines ticked in node.
// Usage:  cat prelude.js extracted.js tests.js > combined.js && node combined.js

// The app file is `setsplus-v2.html` in the workspace and `index.html` in the
// repo (it is deployed at root). Resolve whichever is present so the harness
// runs unchanged in both, and allow an explicit override.
function _appSource() {
    const fs = require('fs');
    const names = [process.env.SETSPLUS_FILE, 'setsplus-v2.html', 'index.html',
                   '../setsplus-v2.html', '../index.html'].filter(Boolean);
    for (const n of names) { try { return fs.readFileSync(n, 'utf8'); } catch (e) {} }
    return '';
}

// ── clock ─────────────────────────────────────────────────────────────────────
// NOW is the mutable clock (ms). Tests nudge it directly (e.g. `NOW += 30000`).
let NOW = 1750000000000;                       // fixed epoch so tests are stable
globalThis.NOW = NOW;
const _RealDate = Date;
globalThis.Date = class extends _RealDate {
    constructor(...a) { if (!a.length) super(globalThis.NOW); else super(...a); }
    static now() { return globalThis.NOW; }
};

// ── timers ────────────────────────────────────────────────────────────────────
// Intervals persist; timeouts fire once. `advance` drives them off the fake clock.
const timers = [];
let _tid = 1;
globalThis.setInterval = (fn, ms) => { const t = { id:_tid++, fn, ms, next: globalThis.NOW + ms, repeat:true  }; timers.push(t); return t.id; };
globalThis.setTimeout  = (fn, ms) => { const t = { id:_tid++, fn, ms: ms||0, next: globalThis.NOW + (ms||0), repeat:false }; timers.push(t); return t.id; };
globalThis.clearInterval = id => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); };
globalThis.clearTimeout  = globalThis.clearInterval;

// tick() — fire ONE round of due timers at the current clock value.
// Pairing `advance(n,false)` (jump the clock silently) with a single `tick()`
// is how the iOS background-throttle catch-up is simulated: the engine must
// resolve every missed segment in that one tick, not crawl one-per-second.
function tick() {
    for (const t of timers.slice()) {
        if (globalThis.NOW >= t.next) {
            if (t.repeat) t.next = globalThis.NOW + t.ms; else clearInterval(t.id);
            try { t.fn(); } catch (e) {}
        }
    }
}

// advance(seconds, stepwise)
//   stepwise === true  → step second-by-second, ticking each one (foreground)
//   stepwise === false → jump the clock only; caller decides when to tick()
function advance(secs, stepwise) {
    if (stepwise === false) { globalThis.NOW += secs * 1000; return; }
    for (let i = 0; i < secs; i++) { globalThis.NOW += 1000; tick(); }
}

// ── localStorage ──────────────────────────────────────────────────────────────
const _ls = new Map();
globalThis.localStorage = {
    getItem:    k => (_ls.has(String(k)) ? _ls.get(String(k)) : null),
    setItem:    (k, v) => { _ls.set(String(k), String(v)); },
    removeItem: k => { _ls.delete(String(k)); },
    clear:      () => _ls.clear(),
};
// convenience wrapper the tests use
const store = {
    get: k => localStorage.getItem(k),
    set: (k, v) => localStorage.setItem(k, v),
    del: k => localStorage.removeItem(k),
    dump: () => Object.fromEntries(_ls),
};

// ── DOM ───────────────────────────────────────────────────────────────────────
function mkEl(tag, id) {
    const classes = new Set();
    let _id = id || '';
    const el = {
        tagName: (tag || 'div').toUpperCase(),
        textContent: '', value: '',
        style: {}, dataset: {}, children: [],
        scrollTop: 0, scrollHeight: 0, offsetTop: 0,
        classList: {
            add:    (...c) => c.forEach(x => classes.add(x)),
            remove: (...c) => c.forEach(x => classes.delete(x)),
            toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c))
                                               : (f ? classes.add(c) : classes.delete(c))),
            contains: c => classes.has(c),
            get length() { return classes.size; },
        },
        get id() { return _id; },
        set id(v) { _id = v; if (v) { _els.set(v, el); _rendered.add(v); } },
        get className() { return [...classes].join(' '); },
        set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
        parentElement: null, parentNode: null,
        firstChild: null, nextElementSibling: null,
        appendChild(c) { this.children.push(c); c.parentElement = this; c.parentNode = this; return c; },
        removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
        remove() {},
        setAttribute(k, v) { if (k === 'id') { this.id = v; _els.set(v, this); _rendered.add(v); } this.dataset[k] = v; },
        getAttribute(k) { return this.dataset[k]; },
        addEventListener() {}, removeEventListener() {},
        focus() {}, blur() {}, click() {},
        scrollIntoView() {},
        getBoundingClientRect: () => ({ top:0, left:0, width:0, height:0, bottom:0, right:0 }),
        querySelector: () => null,
        querySelectorAll: () => [],
        closest: () => null,
    };
    let _html = '';
    Object.defineProperty(el, 'innerHTML', {
        get() { return _html; },
        set(v) {
            _html = String(v);
            for (const m of _html.matchAll(/\bid="([^"]+)"/g)) _rendered.add(m[1]);
            for (const m of _html.matchAll(/<input\b[^>]*>/g)) {
                const tag = m[0];
                const idM = tag.match(/\bid="([^"]+)"/);
                const vlM = tag.match(/\bvalue="([^"]*)"/);
                if (idM && vlM) {
                    if (!_els.has(idM[1])) _els.set(idM[1], mkEl('input', idM[1]));
                    _els.get(idM[1]).value = vlM[1];
                }
            }
        },
        configurable: true, enumerable: true,
    });

    el.parentElement = el.parentNode = {
        innerHTML: '', textContent: '', style: {}, children: [],
        classList: { add(){}, remove(){}, toggle(){}, contains: () => false },
        appendChild(c){ this.children.push(c); return c; }, removeChild(c){ return c; }, remove(){},
        querySelector: () => null, querySelectorAll: () => [],
    };
    return el;
}

const _els = new Map();          // id -> element (persistent, so tests can read innerHTML back)
const _screens = [];             // elements created with a `screen` class
const _rendered = new Set();     // ids currently present in some rendered markup
const _bySel   = new Map();      // stable stand-ins for querySelector targets (.tab-bar etc.)

// Ids hardcoded in the HTML file — always present in a real browser.
const _staticIds = (() => {
    try {
        const src = _appSource();
        return new Set([...src.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
    } catch (e) { return new Set(); }
})();

globalThis.document = {
    visibilityState: 'visible',
    getElementById(id) {
        if (_els.has(id)) {
            if (_staticIds.has(id) || _rendered.has(id)) return _els.get(id);
            return null;
        }
        if (_staticIds.has(id) || _rendered.has(id)) {
            _els.set(id, mkEl('div', id));
            return _els.get(id);
        }
        return null;                      // not in the document
    },
    createElement(tag) { return mkEl(tag); },
    querySelector(sel) {
        if (!_bySel.has(sel)) _bySel.set(sel, mkEl('div'));
        return _bySel.get(sel);
    },
    querySelectorAll(sel) {
        if (sel === '.screen') return _screens;
        return [];
    },
    addEventListener() {}, removeEventListener() {},
    body: mkEl('body'),
};

globalThis.window = {
    addEventListener() {}, removeEventListener() {},
    AudioContext: function () { return _mkAudioCtx(); },
    webkitAudioContext: undefined,
    location: { href: 'file:///setsplus-v2.html' },
    matchMedia: () => ({ matches:false, addEventListener(){}, addListener(){} }),
    scrollTo() {},
};

// ── audio ─────────────────────────────────────────────────────────────────────
const __tones = [];
function _mkAudioCtx() {
    return {
        currentTime: 0,
        destination: {},
        createOscillator: () => ({
            frequency: { value: 0 }, type: 'sine',
            connect() {}, start() {}, stop() {},
        }),
        createGain: () => ({
            gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
            connect() {},
        }),
        resume: () => Promise.resolve(),
    };
}

// ── speech (instrumented — tests assert on spoken phrases) ────────────────────
const __spoken = [];
globalThis.__spoken = __spoken;
globalThis.SpeechSynthesisUtterance = function (text) { this.text = text; };
globalThis.speechSynthesis = {
    speak(u) { __spoken.push(u && u.text ? String(u.text) : ''); },
    cancel() {},
};

// ── navigator (Node 22's is read-only — must defineProperty) ──────────────────
let gpsCb = null, gpsErr = null;
Object.defineProperty(globalThis, 'navigator', {
    value: {
        geolocation: {
            watchPosition: (cb, err) => { gpsCb = cb; gpsErr = err; return 7; },
            clearWatch: () => { gpsCb = null; },
        },
        wakeLock: { request: async () => ({ release() {}, addEventListener() {} }) },
        userAgent: 'node-harness',
    },
    configurable: true, writable: true,
});

// ── misc browser bits the app may touch ───────────────────────────────────────
globalThis.requestAnimationFrame = fn => setTimeout(fn, 16);
globalThis.cancelAnimationFrame  = id => clearTimeout(id);
globalThis.alert   = () => {};
globalThis.confirm = () => true;

// ── raw CSS, for the layout-regression assertions ─────────────────────────────
const RAWCSS = (() => {
    try {
        const fs = require('fs');
        const src = _appSource();
        const m = src.match(/<style>([\s\S]*?)<\/style>/);
        return m ? m[1] : '';
    } catch (e) { return ''; }
})();
globalThis.RAWCSS = RAWCSS;

// Raw <script> text, for assertions about the SOURCE rather than runtime state
// (e.g. "no exercise still steps by 0.5kg").
const RAWJS = (() => {
    try {
        const m = _appSource().match(/<script>([\s\S]*?)<\/script>/);
        return m ? m[1] : '';
    } catch (e) { return ''; }
})();
globalThis.RAWJS = RAWJS;
