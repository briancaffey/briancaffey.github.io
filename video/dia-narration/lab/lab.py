"""Narration lab: timed experiments against an Inference Club instance.

Every number in the Dia narration article and video comes from here.

    python lab.py engines      # Dia (cloned) vs Magpie vs Kokoro: wall time, RTF
    python lab.py seeds        # one line, many Dia seeds: spread of length, score, tail junk
    python lab.py pronounce    # spelling variants of hard words, scored by ASR
    python lab.py all

Results land in results/<experiment>.json, audio in audio/<experiment>/.
The trim and scoring code is imported from the inference.club backend, so
the lab measures the same algorithm production runs.

Env: IC_BASE_URL, IC_API_KEY (or the "homelab" instance in
~/.config/inference-club/instances.json), IC_NARRATION_PY (path to the
backend's apps/inference directory), IC_VOICE_SAMPLE (voice sample id).
"""
import importlib.util
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import requests
import urllib3

urllib3.disable_warnings()

HERE = Path(__file__).resolve().parent
RESULTS = HERE / "results"
AUDIO = HERE / "audio"

def _instance():
    base, key = os.environ.get("IC_BASE_URL"), os.environ.get("IC_API_KEY")
    if base and key:
        return base.rstrip("/"), key
    cfg = json.loads((Path.home() / ".config/inference-club/instances.json").read_text())
    inst = cfg["instances"][os.environ.get("IC_INSTANCE", "homelab")]
    return inst["base_url"].rstrip("/"), inst["api_key"]

BASE, KEY = _instance()
H = {"Authorization": f"Bearer {KEY}"}
VOICE_SAMPLE = int(os.environ.get("IC_VOICE_SAMPLE", "9"))
DIA, MAGPIE, KOKORO = "dia-1.6b", "magpie-tts-multilingual", "nano-edge-tts"
ASR = "nvidia/nemotron-3.5-asr-streaming-0.6b"
ENHANCE = "maxine-studio-voice"
LLM = "nvidia/nvidia-nemotron-3.5-lightning-30b-a3b-nvfp4"

# The production trim/score helpers (stdlib-only module).
_np = Path(os.environ.get("IC_NARRATION_PY",
                          Path.home() / "git/inference.club/backend/apps/inference")) / "narration.py"
_spec = importlib.util.spec_from_file_location("narration", _np)
narration = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(narration)


# ---------------------------------------------------------------- calls

def timed(fn, *a, **kw):
    t = time.perf_counter()
    out = fn(*a, **kw)
    return out, round(time.perf_counter() - t, 3)


def dia(text, seed=-1, sample=VOICE_SAMPLE, **kw):
    body = {"model": DIA, "input": f"[S1] {text}", "seed": seed, "temperature": 1.3,
            "cfg_scale": 3.0, "top_p": 0.95, "cfg_filter_top_k": 35, **kw}
    if sample:
        body["speakers"] = {"S1": sample}
    r = requests.post(f"{BASE}/v1/voice/generations", json=body, headers=H, timeout=600, verify=False)
    r.raise_for_status()
    return r.content, r.headers.get("x-seed")


def speech(model, text, voice=None):
    body = {"model": model, "input": text}
    if voice:
        body["voice"] = voice
    r = requests.post(f"{BASE}/v1/audio/speech", json=body, headers=H, timeout=600, verify=False)
    r.raise_for_status()
    return r.content


def enhance(wav):
    r = requests.post(f"{BASE}/v1/audio/enhance", headers=H, timeout=600, verify=False,
                      files={"file": ("in.wav", wav, "audio/wav")}, data={"model": ENHANCE})
    r.raise_for_status()
    return r.content


def transcribe(wav):
    r = requests.post(f"{BASE}/v1/audio/transcriptions", headers=H, timeout=600, verify=False,
                      files={"file": ("in.wav", wav, "audio/wav")},
                      data=[("model", ASR), ("response_format", "verbose_json"),
                            ("timestamp_granularities[]", "word"),
                            ("timestamp_granularities[]", "segment")])
    r.raise_for_status()
    p = r.json()
    words = narration.normalize_words(p.get("words")) or narration.normalize_words(
        [w for s in p.get("segments") or [] for w in (s.get("words") or [])])
    return (p.get("text") or "").strip(), words


def judge(original, heard):
    body = {"model": LLM, "temperature": 0.1, "max_tokens": 256,
            "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "system", "content": narration._QUALITY_PROMPT},
                         {"role": "user", "content": f"Original text:\n{original}\n\nTranscription:\n{heard}"}]}
    r = requests.post(f"{BASE}/v1/chat/completions", json=body, headers=H, timeout=300, verify=False)
    r.raise_for_status()
    parsed = narration._parse_quality_json(r.json()["choices"][0]["message"].get("content") or "")
    return parsed or narration.fallback_grade(original, heard)


def llm(system, prompt, max_tokens=500):
    body = {"model": LLM, "temperature": 0.2, "max_tokens": max_tokens,
            "chat_template_kwargs": {"enable_thinking": False},
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}]}
    r = requests.post(f"{BASE}/v1/chat/completions", json=body, headers=H, timeout=300, verify=False)
    r.raise_for_status()
    return r.json()["choices"][0]["message"].get("content") or ""


# ---------------------------------------------------------------- audio analysis

def to_wav(raw, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".in")
    tmp.write_bytes(raw)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-ac", "1", "-ar", "44100",
                    str(path)], check=True)
    tmp.unlink()
    return path


def samples(path):
    out = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-f", "f32le", "-ac", "1",
                          "-ar", "44100", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32)


def envelope(path, buckets=400):
    """Peak per bucket, 0-1: what the video draws as a waveform."""
    x = np.abs(samples(path))
    if not len(x):
        return []
    n = max(1, len(x) // buckets)
    return [round(float(x[i:i + n].max()), 4) for i in range(0, n * buckets, n)][:buckets]


def noise_floor_db(path, silences):
    """RMS level (dBFS) of the measured silences: how loud the 'quiet' is."""
    x = samples(path)
    parts = [x[int(a * 44100):int(b * 44100)] for a, b in silences if b - a > 0.05]
    if not parts:
        return None
    seg = np.concatenate(parts)
    rms = float(np.sqrt(np.mean(seg ** 2))) if len(seg) else 0
    return round(float(20 * np.log10(rms + 1e-9)), 1)


def trim_plan(path, words, script_text):
    """Production trim, measured: what each rule removes and from where."""
    dur = narration._probe_duration(str(path))
    sil = narration.detect_silences(str(path))
    aligned = narration.align_words_to_onset(words, sil)
    lag = round(words[0]["start"] - aligned[0]["start"], 3) if words else 0.0
    keep = narration.plan_energy_trim(sil, dur)
    head = keep[0][0] if keep else 0.0
    tail = dur - keep[-1][1] if keep else 0.0
    middle = dur - head - tail - sum(b - a for a, b in keep)
    last = narration.last_script_word(aligned, script_text)
    tail_artifact = 0.0
    cut = None
    if last is not None:
        fine = narration.detect_silences(str(path), noise_db=narration.FINE_SILENCE_DB,
                                         min_len=narration.FINE_SILENCE_MIN)
        cut = narration.tail_artifact_cut(fine, aligned[: last + 1], dur)
        if cut is not None:
            before = sum(b - a for a, b in keep)
            keep = narration.subtract_intervals(keep, [(cut, dur)])
            tail_artifact = round(before - sum(b - a for a, b in keep), 3)
    return {"duration": round(dur, 3), "silences": sil, "keep": keep, "asr_lag": lag,
            "removed": {"head": round(head, 3), "middle": round(middle, 3),
                        "tail": round(tail, 3), "tail_artifact": tail_artifact},
            "kept": round(sum(b - a for a, b in keep), 3), "artifact_cut_at": cut,
            "ends_right": last is not None, "extra_words": (len(aligned) - 1 - last) if last is not None else None,
            "aligned_words": aligned}


def run_take(raw, path, script, *, clean=True):
    """One take through the production loop: clean, hear, trim, judge."""
    rec = {}
    to_wav(raw, path)
    rec["raw_seconds"] = round(narration._probe_duration(str(path)), 3)
    rec["raw_envelope"] = envelope(path)
    src = path
    if clean:
        cleaned, t = timed(enhance, path.read_bytes())
        rec["t_clean"] = t
        src = to_wav(cleaned, path.with_name(path.stem + ".clean.wav"))
        rec["clean_envelope"] = envelope(src)
    raw_sil = narration.detect_silences(str(path), noise_db=-60, min_len=0.15)
    rec["noise_floor_raw"] = noise_floor_db(path, raw_sil)
    if clean:
        rec["noise_floor_clean"] = noise_floor_db(src, narration.detect_silences(str(src), noise_db=-60, min_len=0.15)) \
            if True else None
        rec["noise_floor_clean_same_spans"] = noise_floor_db(src, raw_sil)
    (heard, words), t = timed(transcribe, src.read_bytes())
    rec["t_asr"], rec["heard"], rec["words"] = t, heard, words
    rec["trim"] = trim_plan(src, words, script)
    grade, t = timed(judge, narration.strip_speaker_tags(script), heard)
    rec["t_judge"], rec["grade"] = t, grade
    rec["similarity"] = narration.fallback_grade(script, heard)["score"]
    n = len(words)
    rec["wps"] = round(n / rec["trim"]["kept"], 2) if rec["trim"]["kept"] else 0
    return rec


def save(name, data):
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / f"{name}.json").write_text(json.dumps(data, indent=1))
    print(f"wrote results/{name}.json")


# ---------------------------------------------------------------- experiments

LINES = [
    "I wanted every Pokémon as a real 3D model, so I gave the job to a cluster of GPUs in my basement.",
    "The pipeline takes a single piece of official artwork, cleans it up, and turns it into a textured mesh.",
    "Most of the models came out well, but a few had extra legs, melted faces, or tails that wrapped around twice.",
    "In total, nine hundred and eighty one models were generated over about three days.",
]


def exp_engines():
    out = []
    for i, line in enumerate(LINES):
        words = len(line.split())
        runs = [("dia-cloned", lambda: dia(line)[0]),
                ("dia-random", lambda: dia(line, sample=None)[0]),
                ("magpie-jason", lambda: speech(MAGPIE, line, "Magpie-Multilingual.EN-US.Jason")),
                ("magpie-mia", lambda: speech(MAGPIE, line, "Magpie-Multilingual.EN-US.Mia")),
                ("kokoro", lambda: speech(KOKORO, line))]
        for name, fn in runs:
            try:
                raw, t = timed(fn)
            except Exception as e:  # keep going; record the failure
                out.append({"line": i, "engine": name, "error": str(e)[:200]})
                print(name, "ERR", e)
                continue
            rec = run_take(raw, AUDIO / "engines" / f"{i}-{name}.wav", line, clean=name.startswith("dia"))
            rec.update(line=i, engine=name, words_in=words, t_tts=t,
                       rtf=round(t / rec["raw_seconds"], 3) if rec["raw_seconds"] else None)
            out.append(rec)
            print(f"{i} {name:13s} tts {t:6.2f}s audio {rec['raw_seconds']:5.2f}s "
                  f"score {rec['grade'].get('score')} heard: {rec['heard'][:60]}")
            save("engines", out)


SEED_LINE = ("Dia can copy a voice from a ten second sample, but every take is a roll of the dice, "
             "so each one is checked by ear before it is kept.")


def exp_seeds(n=12):
    out = []
    for k in range(n):
        try:
            (raw, seed), t = timed(dia, SEED_LINE)
        except Exception as e:
            print("ERR", e)
            continue
        rec = run_take(raw, AUDIO / "seeds" / f"take-{k:02d}.wav", SEED_LINE)
        rec.update(take=k, seed=seed, t_tts=t)
        out.append(rec)
        tr = rec["trim"]["removed"]
        print(f"take {k} seed {seed} {t:5.1f}s audio {rec['raw_seconds']:5.2f} "
              f"score {rec['grade'].get('score')} cut h{tr['head']} m{tr['middle']} t{tr['tail']} a{tr['tail_artifact']}")
        save("seeds", out)


# Hard words, each with spellings to try. The ASR is the ear: did it hear
# the word we meant? (`target` is what the ear should report.)
PRONOUNCE = [
    {"term": "Kubernetes", "target": "kubernetes", "frame": "The whole thing runs on {}.",
     "spellings": ["Kubernetes", "Koober-netties", "Koo-ber-net-eez"]},
    {"term": "kubectl", "target": "cube control", "frame": "I checked the pods with {} before going to bed.",
     "spellings": ["kubectl", "cube control", "cube C T L"]},
    {"term": "Nemotron", "target": "nemotron", "frame": "The transcripts come from {}, a small speech model.",
     "spellings": ["Nemotron", "Nemo-tron", "Neemo-tron"]},
    {"term": "LUFS", "target": "lufs", "frame": "Every piece is levelled to minus sixteen {}.",
     "spellings": ["LUFS", "luffs", "L U F S"]},
    {"term": "Qwen", "target": "qwen", "frame": "The judge used to be {}, a reasoning model.",
     "spellings": ["Qwen", "Kwen", "Chwen"]},
    {"term": "GGUF", "target": "g g u f", "frame": "The weights ship as a {} file.",
     "spellings": ["GGUF", "G G U F", "gee gee you eff"]},
]


def exp_pronounce(seeds=(11, 22)):
    """Each spelling, two fixed seeds, through Dia then the ASR ear."""
    out = []
    for item in PRONOUNCE:
        for sp in item["spellings"]:
            line = item["frame"].format(sp)
            for seed in seeds:
                try:
                    (raw, _s), t = timed(dia, line, seed=seed)
                except Exception as e:
                    print("ERR", e)
                    continue
                path = AUDIO / "pronounce" / f"{item['term']}-{sp.replace(' ', '_')}-{seed}.wav"
                to_wav(raw, path)
                heard, words = transcribe(path.read_bytes())
                norm = narration._normalize_for_similarity(heard)
                hit = narration._normalize_for_similarity(item["target"]).replace(" ", "") in norm.replace(" ", "")
                rec = {"term": item["term"], "spelling": sp, "seed": seed, "line": line, "heard": heard,
                       "hit": hit, "t_tts": t, "seconds": narration._probe_duration(str(path)),
                       "envelope": envelope(path, 200)}
                out.append(rec)
                print(f"{item['term']:10s} {sp:18s} seed {seed} hit={hit} heard: {heard}")
                save("pronounce", out)


NUMBERS = [
    {"term": "money", "target": "two hundred forty five thousand dollars",
     "spellings": ["AI-focused PMs now make $245,000.", "AI-focused PMs now make two hundred forty-five thousand dollars."]},
    {"term": "year", "target": "twenty twenty seven",
     "spellings": ["If superintelligence arrived in 2027, things would change.", "If superintelligence arrived in twenty twenty-seven, things would change."]},
    {"term": "decimal", "target": "three point five",
     "spellings": ["The judge is Nemotron 3.5 Lightning.", "The judge is Nemotron three point five Lightning."]},
    {"term": "percent", "target": "seventy five percent",
     "spellings": ["Open roles are up 75% from their low.", "Open roles are up seventy-five percent from their low."]},
]


def exp_numbers(seeds=(11, 22, 33)):
    """Digits versus words: does Dia say the number, does the ear hear it?"""
    out = []
    for item in NUMBERS:
        for k, line in enumerate(item["spellings"]):
            for seed in seeds:
                try:
                    (raw, _s), t = timed(dia, line, seed=seed)
                except Exception as e:
                    print("ERR", e)
                    continue
                path = AUDIO / "numbers" / f"{item['term']}-{'digits' if k == 0 else 'words'}-{seed}.wav"
                to_wav(raw, path)
                heard, _w = transcribe(path.read_bytes())
                norm = narration._normalize_for_similarity(heard).replace(" ", "")
                hit = narration._normalize_for_similarity(item["target"]).replace(" ", "") in norm
                grade = narration.fallback_grade(line, heard)["score"]
                rec = {"term": item["term"], "form": "digits" if k == 0 else "words", "seed": seed, "line": line,
                       "heard": heard, "hit": hit, "similarity": grade, "t_tts": t,
                       "seconds": narration._probe_duration(str(path))}
                out.append(rec)
                print(f"{item['term']:8s} {rec['form']:6s} seed {seed} hit={hit} heard: {heard}")
                save("numbers", out)


LEXICON_TEXT = (Path(__file__).parent / "article.txt")


def exp_lexicon():
    """The planning model's pronunciation list for a real article, timed."""
    spec = importlib.util.spec_from_file_location("narrate_prompts", _np.with_name("narrate.py"))
    src = _np.with_name("narrate.py").read_text()
    start = src.index("_LEXICON_PROMPT = (")
    ns = {}
    exec(src[start:src.index(")\n", start) + 2], ns)
    text = LEXICON_TEXT.read_text()[:6000]
    answer, t = timed(llm, ns["_LEXICON_PROMPT"], text, 400)
    save("lexicon", {"seconds": t, "answer": answer, "chars": len(text)})
    print(answer)


if __name__ == "__main__":
    which = sys.argv[1] if len(sys.argv) > 1 else "all"
    for name, fn in [("engines", exp_engines), ("seeds", exp_seeds), ("pronounce", exp_pronounce),
                     ("lexicon", exp_lexicon), ("numbers", exp_numbers)]:
        if which in (name, "all"):
            fn()
