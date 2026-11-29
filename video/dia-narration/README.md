# How a cloned voice gets checked: film and narration lab

Source for the film and the measurements in
`content/2026/11/29/how-a-cloned-voice-gets-checked.md`.

| Path | What it is |
|---|---|
| `lab/lab.py` | Timed experiments against an Inference Club instance: `engines`, `seeds`, `pronounce`, `numbers`, `lexicon`. Imports the trim and scoring code from the inference.club backend so it measures the production algorithm. Results in `lab/results/*.json`. |
| `script.json` | The film's narration, one line per piece. |
| `tools/voice.py` | Voices the script through the Studio API (`start`, `watch`, `fetch`): the real take loop, nothing edited by hand. |
| `tools/note_test.py` | Sends a real listener note ("say SQL as sequel") through `/v1/segments/{id}/feedback`. |
| `tools/build.py` | Writes `film/assets/data.js` (every number on screen) and `film/index.html` (scenes timed to the narration). |
| `tools/charts.py`, `tools/article.py` | The article's charts and tables, from the same results, assembled from `article.src.md`. |
| `film/` | The HyperFrames project. Scenes in `film/compositions/`, the 3D tape in `film/assets/lib/tape.js`. |

The narration WAVs (`film/assets/voice/`), the music bed (`film/assets/music/bed.mp3`,
ACE-Step 1.5 from the prompt below) and lab audio are not committed:
`tools/voice.py fetch` downloads the takes again from the episode, `lab.py` regenerates the rest.

```bash
python lab/lab.py all            # needs IC_BASE_URL / IC_API_KEY or ~/.config/inference-club/instances.json
python tools/voice.py fetch && python tools/build.py
cd film && npx hyperframes render -q delivery -o renders/film.mp4
python tools/charts.py && python tools/article.py
```

Music prompt: "minimal instrumental bed for a calm technical explainer, soft felt piano,
warm analog tape hiss, gentle brushed percussion, slow 84 bpm, sparse, no vocals, steady,
unobtrusive" (200 s, 8 steps), trimmed and levelled to −18 LUFS with fades.
