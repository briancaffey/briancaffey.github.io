"""Build the film's data module and root timeline from measured results.

    python tools/build.py

Reads lab/results/*.json (the experiments), lab/results/film-episode.json and
film/assets/voice/*.wav (the narration, as the Studio loop chose it), and
writes:
  film/assets/data.js     window.DATA: every number the scenes draw
  film/index.html         scene hosts, voice clips, music bed, captions
Every number on screen comes from here, so the film and the article agree.
"""
import json
import statistics as st
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILM = ROOT / "film"
RES = ROOT / "lab" / "results"
SCRIPT = json.loads((ROOT / "script.json").read_text())
STATE = json.loads((ROOT / "tools" / "voice_state.json").read_text())

# Scene -> the narration lines it carries, in order.
SCENES = [
    ("open", ["open1", "open2"]),
    ("speed", ["speed1", "speed2"]),
    ("seeds", ["seeds"]),
    ("loop", ["loop"]),
    ("splice", ["cut1", "cut2", "cut3"]),
    ("words", ["words"]),
    ("lab", ["lab1", "lab2"]),
    ("notes", ["notes"]),
    ("hnfm", ["hnfm"]),
    ("app", ["app"]),
    ("close", ["close"]),
]
LEAD = 1.2        # before the first line
GAP = 0.45        # between lines in a scene
SCENE_GAP = 0.9   # extra air at a scene change
TAIL = {"close": 10.5, "splice": 2.8, "words": 2.6, "speed": 3.0, "notes": 1.8}  # hold after the scene's last line (the closing numbers)
DEFAULT_TAIL = 0.5


def load(name):
    return json.loads((RES / f"{name}.json").read_text())


def dur(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                          "csv=p=0", str(path)], capture_output=True, text=True).stdout
    return round(float(out.strip()), 3)


def envelope(path, buckets=240):
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "24000", "-"],
                         capture_output=True, check=True).stdout
    x = np.abs(np.frombuffer(raw, dtype=np.float32))
    n = max(1, len(x) // buckets)
    env = [float(x[i:i + n].max()) for i in range(0, n * buckets, n)][:buckets]
    top = max(env) or 1.0
    return [round(v / top, 3) for v in env]


def med(xs):
    xs = [x for x in xs if x is not None]
    return round(st.median(xs), 3) if xs else None


def engines():
    rows = [r for r in load("engines") if "error" not in r]
    out = {}
    for name in ("magpie-jason", "magpie-mia", "kokoro", "dia-cloned", "dia-random"):
        rs = [r for r in rows if r["engine"] == name]
        out[name] = {
            "t_tts": med([r["t_tts"] for r in rs]), "audio": med([r["raw_seconds"] for r in rs]),
            "rtf": med([r["rtf"] for r in rs]), "score": med([r["grade"].get("score") for r in rs]),
            "runs": [{"line": r["line"], "t": r["t_tts"], "audio": r["raw_seconds"],
                      "score": r["grade"].get("score"), "heard": r["heard"]} for r in rs],
        }
    dia = [r for r in rows if r["engine"] == "dia-cloned"]
    out["stages"] = {"voice": out["dia-cloned"]["t_tts"], "clean": med([r.get("t_clean") for r in dia]),
                     "hear": med([r["t_asr"] for r in dia]), "judge": med([r["t_judge"] for r in dia])}
    return out


def seeds():
    rows = load("seeds")
    takes = [{"take": r["take"], "seed": r["seed"], "t": r["t_tts"], "audio": r["raw_seconds"],
              "kept": r["trim"]["kept"], "score": r["grade"].get("score"),
              "removed": r["trim"]["removed"], "env": r["clean_envelope"][::2]} for r in rows]
    hero = max(rows, key=lambda r: r["trim"]["removed"]["tail_artifact"] + r["trim"]["removed"]["middle"])
    tr = hero["trim"]
    splice = {
        "take": hero["take"], "duration": tr["duration"], "kept": tr["kept"], "keep": tr["keep"],
        "silences": tr["silences"], "removed": tr["removed"], "lag": tr["asr_lag"],
        "artifact_at": tr["artifact_cut_at"], "env": hero["clean_envelope"],
        "raw_words": [{"w": w["word"], "s": w["start"]} for w in hero["words"]],
        "words": [{"w": w["word"], "s": w["start"]} for w in tr["aligned_words"]],
        "heard": hero["heard"], "score": hero["grade"].get("score"),
        "noise_raw": hero.get("noise_floor_raw"), "noise_clean": hero.get("noise_floor_clean"),
    }
    lens = sorted(t["audio"] for t in takes)
    return {"line": "Dia can copy a voice from a ten second sample, but every take is a roll of the dice, "
                    "so each one is checked by ear before it is kept.",
            "takes": takes, "median": med(lens), "long": [t["take"] for t in takes if t["audio"] > 15]}, splice


def pronounce():
    rows = load("pronounce")
    grid = {}
    for r in rows:
        g = grid.setdefault(r["term"], {"term": r["term"], "tries": {}})
        t = g["tries"].setdefault(r["spelling"], {"spelling": r["spelling"], "runs": []})
        t["runs"].append({"seed": r["seed"], "hit": r["hit"], "heard": r["heard"], "env": r["envelope"][::4]})
    return list(grid.values())


def _reject(written, spoken):
    import re
    squash = lambda s: re.sub(r"[\s\-.']", "", s).lower()  # noqa: E731
    letters = re.fullmatch(r"(?:[A-Za-z][ .]+)+[A-Za-z]\.?", spoken) is not None
    if re.fullmatch(r"[a-z]+(?:[ -][a-z]+)*", written) and not (letters and not re.search(r"[aeiouy]", written)):
        return "ordinary word"
    spells = re.search(r"(?<![A-Za-z])[A-Za-z](?![A-Za-z])", spoken) is not None
    if squash(written) == squash(spoken) and not spells:
        return "same word, re-spaced"
    if written.upper().replace("-", "") in {"NVIDIA", "NASA", "JSON", "CUDA"} and letters:
        return "said as a word"
    return None


def lexicon():
    lx = load("lexicon")
    raw = json.loads(lx["answer"][lx["answer"].index("{"):lx["answer"].rindex("}") + 1])
    return {"seconds": lx["seconds"],
            "entries": [{"written": k, "spoken": v, "reject": _reject(k, v)} for k, v in raw.items()]}


def film_run():
    ep = load("film-episode")
    by_id = {s["id"]: s for s in ep["segments"]}
    lines = []
    for line in SCRIPT["lines"]:
        s = by_id[STATE["segments"][line["id"]]]
        v = next(x for x in s["variants"] if x["id"] == s["selected_variant_id"])
        g = v.get("grade") or {}
        wav = FILM / "assets" / "voice" / f"{line['id']}.wav"
        lines.append({
            "id": line["id"], "text": line["text"], "status": s["status"], "takes": len(s["variants"]),
            "score": g.get("take_score", g.get("score")), "seconds": dur(wav),
            "raw_seconds": round(v.get("enhanced_duration") or 0, 3),
            "env": envelope(wav),
            "keep": v.get("trim_intervals") or [],
            "words": [{"w": w["word"], "s": round(w["start"], 3), "e": round(w["end"], 3)} for w in v["words"]],
            "all_takes": [{"score": (x.get("grade") or {}).get("take_score", (x.get("grade") or {}).get("score")),
                           "reason": (x.get("grade") or {}).get("reason", "")} for x in s["variants"]],
        })
    takes = sum(x["takes"] for x in lines)
    # The take the judge passed although a phrase was never said (lab2).
    seg = by_id[STATE["segments"]["lab2"]]
    bad = next(x for x in seg["variants"] if not x["transcript"].lower().startswith("kubernetes"))
    dropped = {"said": bad["text"].replace("[S1]", "").strip(), "heard": bad["transcript"],
               "score": (bad.get("grade") or {}).get("score"), "reason": (bad.get("grade") or {}).get("reason"),
               "raw": round(bad.get("enhanced_duration") or 0, 2), "kept": round(bad.get("duration_seconds") or 0, 2)}
    return {
        "dropped": dropped,
        "episode": ep["id"], "lines": lines, "takes": takes, "retakes": takes - len(lines),
        "raw": round(sum(x["raw_seconds"] for x in lines), 1),
        "kept": round(sum(x["seconds"] for x in lines), 1),
        "wall": round(STATE["finished"] - STATE["started"] + STATE.get("revoice_seconds", 0)),
        "revoice": STATE.get("revoice_seconds", 0),
        "flagged": sum(x["status"] == "flagged" for x in lines),
    }


def timeline(run):
    by = {x["id"]: x for x in run["lines"]}
    t, scenes, clips = LEAD, [], []
    for k, (name, ids) in enumerate(SCENES):
        start = 0.0 if k == 0 else t
        local = []
        for i, lid in enumerate(ids):
            if i:
                t += GAP
            clips.append({"id": lid, "start": round(t, 3), "dur": by[lid]["seconds"]})
            local.append(round(t - start, 3))
            t += by[lid]["seconds"]
        t += TAIL.get(name, DEFAULT_TAIL)
        end = t + (SCENE_GAP if k < len(SCENES) - 1 else 0)
        scenes.append({"id": name, "start": round(start, 3), "dur": round(end - start, 3), "lines": local,
                       "line_durs": [by[i]["seconds"] for i in ids]})
        t = end
    return scenes, clips, round(t, 3)


def script_words(text, heard):
    """The script's own words, each timed by the ASR word it matches (or
    placed between its matched neighbours), so captions read as written."""
    import re
    from difflib import SequenceMatcher
    said = [w for w in re.sub(r"\[S\d\]", " ", text).split() if w]
    norm = lambda w: re.sub(r"[^a-z0-9]", "", w.lower())  # noqa: E731
    sm = SequenceMatcher(None, [norm(w) for w in said], [norm(h["w"]) for h in heard], autojunk=False)
    t = [None] * len(said)
    for a, b, n in sm.get_matching_blocks():
        for i in range(n):
            t[a + i] = heard[b + i]["s"]
    known = [(i, x) for i, x in enumerate(t) if x is not None]
    end = heard[-1]["e"] if heard else 1.0
    for i in range(len(t)):
        if t[i] is None:
            prev = max((k for k in known if k[0] < i), default=(-1, 0.0))
            nxt = min((k for k in known if k[0] > i), default=(len(t), end))
            t[i] = prev[1] + (nxt[1] - prev[1]) * (i - prev[0]) / (nxt[0] - prev[0])
    return [{"w": w, "s": round(x, 3)} for w, x in zip(said, t)]


def caption_html(run, clips):
    by = {x["id"]: x for x in run["lines"]}
    out, tw = [], []
    for c in clips:
        words = script_words(next(x["text"] for x in SCRIPT["lines"] if x["id"] == c["id"]), by[c["id"]]["words"])
        spans = " ".join(f'<span class="cw" id="cw-{c["id"]}-{i}">{w["w"]}</span>' for i, w in enumerate(words))
        out.append(f'      <p id="cap-{c["id"]}" class="clip cap" data-start="{c["start"]}" '
                   f'data-duration="{round(c["dur"] + 0.25, 3)}" data-track-index="1">{spans}</p>')
        for i, w in enumerate(words):
            tw.append(f'tl.set("#cw-{c["id"]}-{i}", {{ color: "#17181A" }}, {round(c["start"] + w["s"], 3)});')
    return "\n".join(out), "\n      ".join(tw)


def main():
    eng = engines()
    sd, splice = seeds()
    run = film_run()
    scenes, clips, total = timeline(run)
    data = {"engines": eng, "seeds": sd, "splice": splice, "pronounce": pronounce(),
            "lexicon": lexicon(), "run": run, "scenes": {s["id"]: s for s in scenes}, "total": total}
    (FILM / "assets" / "data.js").write_text("window.DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")
    caps, cap_tl = caption_html(run, clips)
    hosts = "\n".join(
        f'      <div id="{s["id"]}" class="clip" data-composition-id="{s["id"]}" '
        f'data-composition-src="compositions/{s["id"]}.html" data-start="{s["start"]}" '
        f'data-duration="{s["dur"]}" data-track-index="2" data-track-kind="graphics" '
        f'data-width="1920" data-height="1080" style="z-index:10"></div>' for s in scenes
        if (FILM / "compositions" / f"{s['id']}.html").exists())
    voices = "\n".join(
        f'      <audio id="vo-{c["id"]}" class="clip" src="assets/voice/{c["id"]}.wav" '
        f'data-start="{c["start"]}" data-duration="{c["dur"]}" data-track-index="10" data-volume="1"></audio>'
        for c in clips)
    html = (ROOT / "tools" / "index.template.html").read_text()
    html = (html.replace("{{TOTAL}}", str(total)).replace("{{HOSTS}}", hosts).replace("{{VOICES}}", voices)
            .replace("{{CAPTIONS}}", caps).replace("{{CAPTION_TL}}", cap_tl))
    (FILM / "index.html").write_text(html)
    print(f"total {total}s, {len(clips)} lines, {run['takes']} takes ({run['retakes']} retakes), "
          f"{run['raw']}s raw -> {run['kept']}s kept, wall {run['wall']}s")
    for s in scenes:
        print(f"  {s['id']:7s} {s['start']:7.2f} +{s['dur']:6.2f}  lines at {s['lines']}")


if __name__ == "__main__":
    main()
