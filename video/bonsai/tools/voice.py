"""Voice the film's script, one WAV per scene, through an Inference Club instance.

    IC_BASE_URL=... IC_TOKEN_FILE=... python3 tools/voice.py [--force] [NN ...]

Each scene's `ja` line in script.json goes to POST $IC_BASE_URL/v1/audio/speech
(OpenAI-style) with the model and voice named in script.json. The result is
written to voice/NN.wav and its measured duration to voice/durations.json,
which tools/build.py times the film from.

Env: IC_BASE_URL (required, no default), and the token in IC_API_KEY or in the
file named by IC_TOKEN_FILE. Lines already voiced are kept unless --force.
There is no fallback voice: if the endpoint cannot be reached the script stops.
"""
import array
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = json.loads((ROOT / "script.json").read_text())
OUT = ROOT / "voice"
RETRIES = 4


def config():
    base = os.environ.get("IC_BASE_URL", "").rstrip("/")
    if not base:
        sys.exit("IC_BASE_URL is not set (the base URL of an Inference Club instance).")
    token = os.environ.get("IC_API_KEY", "").strip()
    if not token and os.environ.get("IC_TOKEN_FILE"):
        token = Path(os.environ["IC_TOKEN_FILE"]).expanduser().read_text().strip()
    if not token:
        sys.exit("No token: set IC_API_KEY, or IC_TOKEN_FILE to a file holding it.")
    return base, token


def measure(path):
    """Duration, peak and RMS (dBFS) of a 16-bit PCM WAV."""
    with wave.open(str(path), "rb") as w:
        n, rate, ch, width = w.getnframes(), w.getframerate(), w.getnchannels(), w.getsampwidth()
        raw = w.readframes(n)
    if width != 2:
        raise ValueError(f"{path.name}: expected 16-bit PCM, got {width * 8}-bit")
    s = array.array("h", raw)
    peak = max((abs(v) for v in s), default=0)
    rms = math.sqrt(sum(v * v for v in s) / len(s)) if s else 0.0
    db = lambda v: round(20 * math.log10(v / 32768), 1) if v else -120.0
    return {"duration": round(n / rate, 3), "rate": rate, "channels": ch, "peak_db": db(peak), "rms_db": db(rms)}


def speak(base, token, text):
    body = json.dumps({"model": SCRIPT["voice"]["model"], "voice": SCRIPT["voice"]["voice"],
                       "input": text, "response_format": "wav"}).encode()
    req = urllib.request.Request(base + "/v1/audio/speech", data=body, method="POST", headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as r:
        data = r.read()
    if data[:4] != b"RIFF":
        raise ValueError(f"response is not a WAV ({len(data)} bytes, starts {data[:16]!r})")
    return data


def main():
    args = sys.argv[1:]
    force = "--force" in args
    only = {a for a in args if not a.startswith("--")}
    base, token = config()
    OUT.mkdir(exist_ok=True)
    durations = {}
    for i, scene in enumerate(SCRIPT["scenes"], 1):
        nn = f"{i:02d}"
        path = OUT / f"{nn}.wav"
        if (only and nn not in only) or (path.exists() and not force and not only):
            if path.exists():
                durations[nn] = measure(path)
            continue
        for attempt in range(1, RETRIES + 1):
            try:
                data = speak(base, token, scene["ja"])
                path.write_bytes(data)
                m = measure(path)
                if m["duration"] < 0.5 or m["rms_db"] < -60:
                    raise ValueError(f"take is empty or silent: {m}")
                durations[nn] = m
                print(f"{nn} {scene['clip']}: {m['duration']} s, peak {m['peak_db']} dB, rms {m['rms_db']} dB")
                break
            except urllib.error.URLError as e:
                unreachable = not isinstance(e, urllib.error.HTTPError)
                print(f"{nn} attempt {attempt}/{RETRIES} failed: {e}", file=sys.stderr)
                if attempt == RETRIES:
                    sys.exit("The speech endpoint is unreachable; nothing was substituted." if unreachable
                             else f"The speech endpoint keeps refusing line {nn}; stopping.")
                time.sleep(2 * attempt)
            except (ValueError, wave.Error, OSError) as e:
                print(f"{nn} attempt {attempt}/{RETRIES} failed: {e}", file=sys.stderr)
                if attempt == RETRIES:
                    sys.exit(f"Line {nn} could not be voiced; stopping.")
                time.sleep(2 * attempt)
    (OUT / "durations.json").write_text(json.dumps(durations, indent=1) + "\n")
    total = sum(m["duration"] for m in durations.values())
    print(f"{len(durations)}/{len(SCRIPT['scenes'])} lines voiced, {total:.1f} s of narration")


if __name__ == "__main__":
    main()
