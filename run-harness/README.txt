SETS+ V2 node harness (no dependencies). 467 assertions.

Run it from the repo root:

  python3 -c "import re;s=open('index.html').read();open('extracted.js','w').write(re.search(r'<script>(.*?)</script>',s,re.S).group(1))"
  cat run-harness/prelude.js extracted.js run-harness/tests.js > combined.js
  node combined.js

prelude.js finds the app as either index.html (this repo) or
setsplus-v2.html (the working copy); set SETSPLUS_FILE to override.

Prelude API used by tests.js:
  NOW              mutable clock in ms; tests nudge it directly (NOW += 30000)
  tick()           fire ONE round of due timers at the current clock
  advance(s,true)  step second-by-second, ticking each (foreground behaviour)
  advance(s,false) jump the clock silently; caller then calls tick()
                   -> this pair is the iOS background-throttle catch-up test
  store            .get/.set/.del over the fake localStorage
  timers           live timer array (tests do timers.length=0 in reset())
  gpsCb            captured watchPosition callback; call it with {coords:{...}}
  __spoken         array of phrases passed to speechSynthesis
  RAWCSS / RAWJS   the <style> and <script> text, for source-level assertions

Also faked: document (persistent getElementById that returns null for
elements not in the document, classList, innerHTML that parses input
values, parentElement), window, navigator (via defineProperty - Node 22's
is read-only), wakeLock, AudioContext, SpeechSynthesisUtterance.

NOTE: prelude.js was reconstructed in Nov 2026 after the original was
lost. tests.js, check.py and audit.py are the originals.
