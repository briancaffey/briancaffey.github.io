"""Time the film to its narration and write the HyperFrames project's root.

    python3 tools/build.py

Reads script.json, the footage (ffprobe) and voice/durations.json (tools/voice.py),
then:
  - copies the clips and the narration into film/assets/ (ignored by git),
  - levels the music bed into film/assets/music/bed.wav,
  - writes film/index.html from tools/index.template.html,
  - writes film/timeline.json, the edit as numbers.

The edit: a title card, one scene per clip in script order with short
crossfades, an end card. A scene is its clip played at a constant speed. The
narration starts LEAD seconds into its scene and the scene outlasts it by at
least TAIL; a clip too short for that is slowed (never below MIN_RATE).
"""
import html
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILM = ROOT / "film"
SCRIPT = json.loads((ROOT / "script.json").read_text())
FPS = 30

# --- the edit -----------------------------------------------------------------
TITLE = 2.8          # title card, seconds before scene 1 has fully faded in
END = 3.2            # end card, including its fade in over the last scene
XF = 0.5             # crossfade between scenes
LEAD = 0.6           # scene start to narration start (the crossfade is over by then)
TAIL = 0.9           # narration end to scene end, at least
MIN_RATE = 0.75
# Clips much longer than their line are played faster (constant speed).
SPEED = {"02-variety": 1.6, "06-branch-view": 1.6, "07-water-roots": 1.55, "09-seasons": 1.3}
# Seconds of a clip to use, where its end is not wanted: after 16.8 s the camera in 07 orbits
# through the maple's crown for about a second.
TRIM_END = {"07-water-roots": 16.8}

# --- the mix ------------------------------------------------------------------
VOICE_GAIN = 0.54    # narration takes arrive at about -12.5 LUFS, peaking at 0 dBFS
# The bed is sparse (plucked notes and real rests, 17 LU of range), so it is compressed before it is
# levelled, and it starts BED_OFFSET seconds in, where its rests fall in the narration gaps least often.
BED_COMPRESS = "acompressor=threshold=-36dB:ratio=4:attack=20:release=600:makeup=6"
BED_OFFSET = 4.5     # chosen for this timeline: no stretch of a gap is quieter than -36 LUFS for more than 1.6 s
BED_LUFS = -21.0     # the compressed bed is brought to this, then ridden by the lane below
BED_UNDER = 0.30     # bed level under speech
BED_OPEN = 0.80      # bed level in the gaps and under the cards
BED_RAMP = 0.35      # seconds to move between the two
BED_FADE_IN, BED_FADE_OUT = 1.5, 2.6
CEILING = -3.0       # true-peak limiter on the master bus (4x estimate, so set under -1 dBTP)

CAP_BOTTOM = 158     # px from the frame's bottom edge to the subtitle band's lower edge
JA_ONE_LINE = 30     # a Japanese line longer than this is broken at punctuation


def frames(t):
    return round(t * FPS) / FPS


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True).stdout
    return float(out.strip())


def break_ja(text):
    """One line if short; otherwise two, split after punctuation near the middle."""
    if len(text) <= JA_ONE_LINE:
        return [text]
    n = len(text)
    # A sentence end near the middle is the better break; failing that, any comma.
    cuts = [i + 1 for i, c in enumerate(text[:-1]) if c == "。" and 0.2 <= (i + 1) / n <= 0.8]
    cuts = cuts or [i + 1 for i, c in enumerate(text[:-1]) if c in "、。"]
    if not cuts:
        return [text]
    cut = min(cuts, key=lambda i: abs(i - len(text) / 2))
    return [text[:cut], text[cut:]]


def timeline():
    durs_path = ROOT / "voice" / "durations.json"
    if not durs_path.exists():
        sys.exit("voice/durations.json is missing: run tools/voice.py first.")
    durs = json.loads(durs_path.read_text())
    scenes, t = [], frames(TITLE - XF)
    for i, s in enumerate(SCRIPT["scenes"], 1):
        nn = f"{i:02d}"
        if nn not in durs:
            sys.exit(f"voice/{nn}.wav has not been voiced: run tools/voice.py.")
        clip = probe(ROOT / "footage" / f"{s['clip']}.mp4")
        narr = durs[nn]["duration"]
        usable = min(clip - 2 / FPS, TRIM_END.get(s["clip"], clip))   # stay off the clip's last frames
        need = LEAD + narr + TAIL
        rate = SPEED.get(s["clip"], 1.0)
        if usable / rate < need:
            rate = usable / need
            if rate < MIN_RATE:
                sys.exit(f"{s['clip']}: {clip:.2f} s of footage cannot cover {narr:.2f} s of narration "
                         f"without dropping below {MIN_RATE}x.")
        length = math.floor(usable / rate * FPS) / FPS
        scenes.append({"n": nn, "clip": s["clip"], "start": round(t, 3), "length": round(length, 3),
                       "end": round(t + length, 3), "clip_duration": round(clip, 3), "clip_used": round(length * rate, 3), "rate": round(rate, 4),
                       "narration_start": round(frames(t + LEAD), 3), "narration_duration": narr,
                       "narration_end": round(frames(t + LEAD) + narr, 3),
                       "ja": break_ja(s["ja"]), "en": s["en"]})
        t = frames(t + length - XF)
    end_start = t
    total = frames(end_start + END)
    return {"fps": FPS, "total": round(total, 3), "crossfade": XF,
            "title": {"start": 0, "duration": TITLE},
            "end": {"start": round(end_start, 3), "duration": round(total - end_start, 3)},
            "scenes": scenes}


def bed_lane(tl):
    """Volume envelope for the bed, in seconds from its start: fade in, down under each line, up between, fade out."""
    total = tl["total"]
    pts = [(0, 0), (BED_FADE_IN, BED_OPEN)]
    for s in tl["scenes"]:
        a, b = s["narration_start"], s["narration_end"]
        down0, up1 = a - BED_RAMP, b + BED_RAMP + 0.15
        if down0 <= pts[-1][0]:                      # the gap is too short to come back up: stay under
            pts.pop()
            if pts[-1][1] != BED_UNDER:
                pts.append((down0, BED_OPEN)); pts.append((a, BED_UNDER))
        else:
            pts.append((down0, BED_OPEN)); pts.append((a, BED_UNDER))
        pts.append((b + 0.15, BED_UNDER)); pts.append((up1, BED_OPEN))
    pts.append((total - BED_FADE_OUT, BED_OPEN)); pts.append((total, 0))
    pts = sorted(set((round(t, 3), v) for t, v in pts))
    return {"version": 1, "lanes": [{"target": "volume", "points": [{"t": t, "v": v} for t, v in pts]}]}


def attr(obj):
    return html.escape(json.dumps(obj, separators=(",", ":")), quote=True)


def level_bed(total):
    """Cut the bed to the film, compress it, and bring it to BED_LUFS with a static gain."""
    src, dst = ROOT / "music" / "bed.wav", FILM / "assets" / "music" / "bed.wav"
    dst.parent.mkdir(parents=True, exist_ok=True)
    length = total + 1
    if probe(src) < BED_OFFSET + length:
        sys.exit(f"music/bed.wav is shorter than the film ({total} s): render a longer one with tools/music.mjs.")
    cut = ["-ss", str(BED_OFFSET), "-t", str(length), "-i", str(src)]
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *cut,
                        "-af", f"{BED_COMPRESS},ebur128=peak=true", "-f", "null", "-"], capture_output=True, text=True, check=True)
    summary = r.stderr[r.stderr.rindex("Summary:"):]
    lufs = float(summary.split("I:")[1].split("LUFS")[0])
    peak = float(summary.split("Peak:")[1].split("dBFS")[0])
    gain = BED_LUFS - lufs
    if peak + gain > -1.0:
        gain = -1.0 - peak
    subprocess.run(["ffmpeg", "-v", "error", "-y", *cut,
                    "-af", f"{BED_COMPRESS},volume={gain:.2f}dB", "-ar", "48000", "-c:a", "pcm_s16le", str(dst)], check=True)
    return {"offset": BED_OFFSET, "compressed_lufs": lufs, "compressed_peak_db": peak, "gain_db": round(gain, 2)}


def copy_media(tl):
    for sub in ("clips", "voice"):
        (FILM / "assets" / sub).mkdir(parents=True, exist_ok=True)
    for s in tl["scenes"]:
        for src, dst in ((ROOT / "footage" / f"{s['clip']}.mp4", FILM / "assets" / "clips" / f"{s['clip']}.mp4"),
                         (ROOT / "voice" / f"{s['n']}.wav", FILM / "assets" / "voice" / f"{s['n']}.wav")):
            if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime or dst.stat().st_size != src.stat().st_size:
                shutil.copy2(src, dst)


def write_index(tl):
    total = tl["total"]
    host = ('      <div id="{id}" class="clip" data-composition-id="{id}" data-composition-src="compositions/{id}.html" '
            'data-start="{start}" data-duration="{dur}" data-track-index="{track}" data-track-kind="graphics" '
            'data-width="1920" data-height="1080" style="z-index:{z}"></div>')
    cards = "\n".join([
        host.format(id="title", start=0, dur=TITLE, track=1, z=1),
        host.format(id="end", start=tl["end"]["start"], dur=tl["end"]["duration"], track=1, z=50)])
    shots, caps, voices, tweens = [], [], [], []
    for k, s in enumerate(tl["scenes"]):
        n = s["n"]
        rate = f' data-playback-rate="{s["rate"]}"' if s["rate"] != 1 else ""
        shots.append(f'      <video id="shot{n}" class="clip shot" src="assets/clips/{s["clip"]}.mp4" muted playsinline '
                     f'data-start="{s["start"]}" data-duration="{s["length"]}"{rate} '
                     f'data-track-index="{2 + k % 2}" style="z-index:{10 + k}"></video>')
        tweens.append(f'      tl.fromTo("#shot{n}", {{ opacity: 0 }}, {{ opacity: 1, duration: {XF}, ease: "power1.inOut" }}, {s["start"]});')
        ja = "<br />".join(html.escape(line) for line in s["ja"])
        caps.append(f'        <div id="cap{n}" class="clip cap" data-start="{s["narration_start"]}" data-duration="{s["narration_duration"]}">'
                    f'<div id="cap{n}-in" class="cap-in"><div class="cap-ja" lang="ja">{ja}</div>'
                    f'<div class="cap-en" lang="en">{html.escape(s["en"])}</div></div></div>')
        tweens.append(f'      tl.fromTo("#cap{n}-in", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.15, ease: "power1.out" }}, {s["narration_start"]});')
        voices.append(f'      <audio id="vo{n}" class="clip" src="assets/voice/{n}.wav" data-start="{s["narration_start"]}" '
                      f'data-duration="{s["narration_duration"]}" data-track-index="40" data-volume="{VOICE_GAIN}"></audio>')
    bed = (f'      <audio id="bed" class="clip" src="assets/music/bed.wav" data-start="0" data-duration="{total}" '
           f'data-track-index="41" data-volume="1" data-automation="{attr(bed_lane(tl))}"></audio>')
    master = attr({"version": 1, "nodes": [{"type": "truepeak", "id": "m1", "label": "Delivery ceiling",
                                            "params": {"ceiling": CEILING, "lookahead": 3, "release": 80}}]})
    out = (ROOT / "tools" / "index.template.html").read_text()
    for key, value in {"TOTAL": str(total), "MASTER": master, "CARDS": cards, "SHOTS": "\n".join(shots),
                       "CAPTIONS": "\n".join(caps), "VOICES": "\n".join(voices), "BED": bed,
                       "TL": "\n".join(tweens), "CAP_BOTTOM": str(CAP_BOTTOM)}.items():
        out = out.replace("{{" + key + "}}", value)
    (FILM / "index.html").write_text(out)


def main():
    tl = timeline()
    copy_media(tl)
    tl["bed"] = level_bed(tl["total"])
    tl["mix"] = {"voice_gain": VOICE_GAIN, "bed_lufs": BED_LUFS, "bed_under": BED_UNDER, "bed_open": BED_OPEN,
                 "ceiling_dbtp": CEILING}
    write_index(tl)
    (FILM / "timeline.json").write_text(json.dumps(tl, ensure_ascii=False, indent=1) + "\n")
    print(f"title   0.000 - {TITLE:.3f}")
    for s in tl["scenes"]:
        print(f"{s['clip']:<16} {s['start']:7.3f} - {s['end']:7.3f}  clip 0-{s['clip_used']:6.3f} of {s['clip_duration']:6.3f} s at {s['rate']:.3f}x  "
              f"voice {s['narration_start']:7.3f} - {s['narration_end']:7.3f} ({s['narration_duration']:.3f} s)")
    print(f"end   {tl['end']['start']:7.3f} - {tl['total']:.3f}")
    m, sec = divmod(tl["total"], 60)
    print(f"film: {tl['total']} s ({int(m)}:{sec:05.2f}); bed {tl['bed']}")


if __name__ == "__main__":
    main()
