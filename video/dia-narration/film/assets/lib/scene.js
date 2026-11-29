// Shared helpers for scenes: when a word is said, in a scene's local time.
window.S = {
  scene(id) { return window.DATA.scenes[id]; },
  line(id) { return window.DATA.run.lines.find((l) => l.id === id); },
  // Local time (s) in scene `sid` at which line k of that scene says the
  // first word starting with `text` (case-insensitive) at or after `from`.
  at(sid, k, text, from) {
    const sc = window.DATA.scenes[sid];
    const lid = window.DATA.run.lines.filter((l) => true);
    const ids = { open: ["open1", "open2"], speed: ["speed1", "speed2"], seeds: ["seeds"], loop: ["loop"],
      splice: ["cut1", "cut2", "cut3"], words: ["words"], lab: ["lab1", "lab2"], notes: ["notes"],
      hnfm: ["hnfm"], app: ["app"], close: ["close"] }[sid];
    const line = window.DATA.run.lines.find((l) => l.id === ids[k]);
    const t0 = sc.lines[k];
    if (text == null) return t0;
    const want = String(text).toLowerCase();
    const w = line.words.find((x) => x.s >= (from || 0) && x.w.toLowerCase().replace(/[^a-z0-9]/g, "").startsWith(want));
    return t0 + (w ? w.s : 0);
  },
  dur(sid) { return window.DATA.scenes[sid].dur; },
};
