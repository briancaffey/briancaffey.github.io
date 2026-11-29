"""Voice the film's script through the real Studio loop and fetch the result.

    python tools/voice.py start    # new episode, one piece per script line, autopilot on
    python tools/voice.py watch    # poll until every piece settles, logging status changes
    python tools/voice.py fetch    # download each chosen take (and its raw take) + episode JSON

State in tools/voice_state.json; episode JSON in lab/results/film-episode.json;
audio in film/assets/voice/<line id>.wav (the take as narrated: cleaned, cut,
levelled) and film/assets/voice/raw/<line id>.wav (Dia's take before anything).
Env: IC_INSTANCE (default "local"), IC_VOICE_SAMPLE (default 1).
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import requests
import urllib3

urllib3.disable_warnings()
ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / "tools" / "voice_state.json"
SCRIPT = json.loads((ROOT / "script.json").read_text())
cfg = json.loads((Path.home() / ".config/inference-club/instances.json").read_text())
inst = cfg["instances"][os.environ.get("IC_INSTANCE", "local")]
BASE, H = inst["base_url"].rstrip("/"), {"Authorization": f"Bearer {inst['api_key']}"}


def api(method, path, **kw):
    r = requests.request(method, BASE + path, headers=H, timeout=120, verify=False, **kw)
    r.raise_for_status()
    return r.json() if r.content else {}


def state():
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def start():
    ep = api("POST", "/v1/episodes", json={"title": SCRIPT["title"]})
    api("PATCH", f"/v1/episodes/{ep['id']}", json={
        "voice_sample_id": int(os.environ.get("IC_VOICE_SAMPLE", "1")),
        "settings": {"lexicon": SCRIPT.get("lexicon", {})}})
    segs = {}
    for line in SCRIPT["lines"]:
        s = api("POST", f"/v1/episodes/{ep['id']}/segments", json={"text": line["text"]})
        segs[line["id"]] = s["id"]
    api("POST", f"/v1/episodes/{ep['id']}/produce")
    STATE.write_text(json.dumps({"episode": ep["id"], "segments": segs, "started": time.time(),
                                 "log": []}, indent=1))
    print("episode", ep["id"])


def watch():
    st = state()
    last = {}
    while True:
        ep = api("GET", f"/v1/episodes/{st['episode']}")
        busy = 0
        for s in ep["segments"]:
            key = (s["status"], len(s["variants"]))
            if last.get(s["id"]) != key:
                st["log"].append({"t": round(time.time() - st["started"], 1), "segment": s["id"],
                                  "status": s["status"], "takes": len(s["variants"])})
                print(st["log"][-1], flush=True)
                last[s["id"]] = key
            busy += s["status"] in ("pending", "queued", "generating")
        STATE.write_text(json.dumps(st, indent=1))
        if not busy:
            st["finished"] = time.time()
            STATE.write_text(json.dumps(st, indent=1))
            print("all settled in", round(st["finished"] - st["started"]), "s")
            return
        time.sleep(3)


def _get(url, out):
    out.parent.mkdir(parents=True, exist_ok=True)
    if url.startswith("/"):
        url = BASE + url
    tmp = out.with_suffix(".dl")
    tmp.write_bytes(requests.get(url, headers=H, timeout=120, verify=False).content)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-ac", "1", "-ar", "48000",
                    str(out)], check=True)
    tmp.unlink()


def fetch():
    st = state()
    ep = api("GET", f"/v1/episodes/{st['episode']}")
    (ROOT / "lab" / "results").mkdir(parents=True, exist_ok=True)
    (ROOT / "lab" / "results" / "film-episode.json").write_text(json.dumps(ep, indent=1))
    by_id = {s["id"]: s for s in ep["segments"]}
    voice = ROOT / "film" / "assets" / "voice"
    for line_id, sid in st["segments"].items():
        s = by_id[sid]
        v = next((x for x in s["variants"] if x["id"] == s["selected_variant_id"]), None)
        if not v:
            print("no take for", line_id)
            continue
        _get(v["cleaned_audio_url"] or v["audio_url"], voice / f"{line_id}.wav")
        _get(v["audio_url"], voice / "raw" / f"{line_id}.wav")
        if v.get("enhanced_audio_url"):
            _get(v["enhanced_audio_url"], voice / "enhanced" / f"{line_id}.wav")
        print(line_id, s["status"], len(s["variants"]), "takes", (v.get("grade") or {}).get("take_score"))


if __name__ == "__main__":
    {"start": start, "watch": watch, "fetch": fetch}[sys.argv[1]]()
