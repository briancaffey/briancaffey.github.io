"""A real listener note through POST /v1/segments/{id}/feedback, timed."""
import json, time, os
from pathlib import Path
import requests
cfg = json.loads((Path.home() / ".config/inference-club/instances.json").read_text())["instances"]["local"]
B, H = cfg["base_url"], {"Authorization": f"Bearer {cfg['api_key']}"}
ep = requests.post(B + "/v1/episodes", json={"title": "Note test"}, headers=H).json()
requests.patch(B + f"/v1/episodes/{ep['id']}", json={"voice_sample_id": 1}, headers=H)
seg = requests.post(B + f"/v1/episodes/{ep['id']}/segments", json={"text": "Two years ago, the skills product managers listed most were SQL, Jira and Python."}, headers=H).json()
def settle():
    while True:
        s = next(x for x in requests.get(B + f"/v1/episodes/{ep['id']}", headers=H).json()["segments"] if x["id"] == seg["id"])
        if s["status"] not in ("pending", "queued", "generating"):
            return s
        time.sleep(3)
requests.post(B + f"/v1/segments/{seg['id']}/produce", headers=H); time.sleep(3)
before = settle()
t = time.time()
fb = requests.post(B + f"/v1/segments/{seg['id']}/feedback", json={"note": "say SQL as sequel"}, headers=H).json()
t_llm = time.time() - t
time.sleep(3)
after = settle()
sel = lambda s: next(v for v in s["variants"] if v["id"] == s["selected_variant_id"])
out = {"episode": ep["id"], "note": "say SQL as sequel", "understood": fb.get("understood"), "t_feedback": round(t_llm, 2),
       "t_total": round(time.time() - t, 1), "before": {"text": sel(before)["text"], "heard": sel(before)["transcript"]},
       "after": {"text": sel(after)["text"], "heard": sel(after)["transcript"], "score": (sel(after)["grade"] or {}).get("take_score")}}
Path(__file__).resolve().parents[1].joinpath("lab/results/note.json").write_text(json.dumps(out, indent=1))
print(json.dumps(out, indent=1))
