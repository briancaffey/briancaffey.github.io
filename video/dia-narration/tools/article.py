"""Assemble the article from article.src.md and the measured results.

    python tools/article.py

Fills {{chart:x}} / {{table:x}} from tools/charts, the pronunciation table and
the digits-versus-words section from lab/results, and the real article run
from lab/results/article-episode.json, then writes the post into content/.
"""
import json
import statistics as st
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT.parents[1]
RES = ROOT / "lab" / "results"
OUT = SITE / "content" / "2026" / "11" / "29" / "how-a-cloned-voice-gets-checked.md"


def pronounce_table():
    rows = json.loads((RES / "pronounce.json").read_text())
    by = {}
    for r in rows:
        by.setdefault((r["term"], r["spelling"]), []).append(r)
    lines = ["| Word | Spelling voiced | Heard (seed 11) | Heard (seed 22) | ✓ |", "|---|---|---|---|---|"]
    for (term, sp), rs in by.items():
        rs = sorted(rs, key=lambda x: x["seed"])
        heard = [f"“{x['heard']}”" for x in rs]
        lines.append(f"| {term} | {sp} | {heard[0]} | {heard[1] if len(heard) > 1 else ''} | {sum(x['hit'] for x in rs)} of {len(rs)} |")
    return "\n".join(lines)


def numbers_section():
    p = RES / "numbers.json"
    if not p.exists():
        return ""
    rows = json.loads(p.read_text())
    out = ["### Digits or words",
           "",
           "hn.fm writes every number out as words before speaking; Inference Club leaves them as digits and "
           "lets Dia read them. Four lines with a number in them, each written both ways and voiced with three fixed seeds:",
           "",
           "| Number | Written as | Heard right | Mean similarity | Example of what was heard |",
           "|---|---|---|---|---|"]
    terms = []
    for r in rows:
        if r["term"] not in terms:
            terms.append(r["term"])
    summary = {}
    for t in terms:
        for form in ("digits", "words"):
            rs = [r for r in rows if r["term"] == t and r["form"] == form]
            if not rs:
                continue
            hits = sum(r["hit"] for r in rs)
            summary.setdefault(form, []).append(hits / len(rs))
            ex = min(rs, key=lambda r: (r["hit"], r["similarity"]))
            out.append(f"| {t} | {form} | {hits} of {len(rs)} | {st.mean(r['similarity'] for r in rs):.1f} | “{ex['heard']}” |")
    d, w = st.mean(summary.get("digits", [0])), st.mean(summary.get("words", [0]))
    out.append("")
    if abs(d - w) < 0.15:
        out.append(f"Digits and words came out about the same ({d:.0%} and {w:.0%} heard right), so the narrator keeps digits "
                   "and the comparison's number rules do the rest.")
    elif d > w:
        out.append(f"Digits did better than words ({d:.0%} against {w:.0%} heard right), so the narrator keeps digits.")
    else:
        out.append(f"Words did better than digits ({w:.0%} against {d:.0%} heard right): hn.fm's rule is worth bringing over.")
    return "\n".join(out)


def article_section():
    p = RES / "article-episode.json"
    if not p.exists():
        return "*The run is still going; this section is filled in when it finishes.*"
    ep = json.loads(p.read_text())
    n = ep["narration"]
    segs = sorted(ep["segments"], key=lambda s: s["position"])
    takes = sum(len(s["variants"]) for s in segs)
    sel = [next((v for v in s["variants"] if v["id"] == s["selected_variant_id"]), None) for s in segs]
    sel = [v for v in sel if v]
    raw = sum(v.get("enhanced_duration") or 0 for v in sel)
    kept = sum(v.get("duration_seconds") or 0 for v in sel)
    scores = [(v.get("grade") or {}).get("take_score") for v in sel if (v.get("grade") or {}).get("take_score") is not None]
    flagged = [s for s in segs if s["status"] == "flagged"]
    short = [s for s in flagged if len(s["text"].split()) <= 3]
    clean = segs[31:]  # pieces the redelivered run never reached
    clean_takes = sum(len(s["variants"]) for s in clean)
    from datetime import datetime
    t0, t1 = datetime.fromisoformat(n["started"]), datetime.fromisoformat(n["finished"])
    mins = (t1 - t0).total_seconds() / 60
    audio = ep.get("audio_seconds") or kept
    return (
        f"Brian's article on [the first version of hn.fm](/2025/09/09/hnfm-openai-gpt-oss-hackathon-project-hacker-news-ai-podcast-app) "
        f"({ep['source'].get('words', 0):,} words), narrated from its link:\n\n"
        f"| | |\n|---|---|\n"
        f"| Pieces | {len(segs)} |\n"
        f"| Finished recording | {int(audio // 60)}:{int(audio % 60):02d} |\n"
        f"| Speech voiced / kept in the chosen takes | {raw / 60:.1f} min / {kept / 60:.1f} min |\n"
        f"| Takes per piece, pieces 32 to 83 | {clean_takes / len(clean):.2f} |\n"
        f"| Average score of the chosen takes | {st.mean(scores):.2f} |\n"
        f"| Pieces left for a listen | {len(flagged)}, {len(short)} of them headings of three words or fewer |\n"
        f"| Time from link to recording | {mins:.0f} min |\n\n"
        "The run found two more bugs. An hour in, the task queue handed the same narration to a second worker: "
        "with late acknowledgement, Redis gives an unacknowledged task out again after its visibility timeout, "
        "which defaults to one hour. The second run read the article again and planned all 83 pieces a second time, "
        f"so the episode briefly had 166, and it re-voiced pieces 1 to 31 (the {takes} takes on the page include those). "
        "Pressing Stop did nothing, which was the second bug: each run saved its own copy of the episode's state after "
        "every piece, so a Stop pressed during a piece (that is, almost always) was written over. The second copy of "
        "the pieces was deleted by hand and the first run finished on its own. Both are fixed: the timeout is now "
        "twelve hours, a run holds a lease that a second delivery respects and never plans an episode twice, and the "
        "state is merged into what is in the database rather than written over it.\n\n"
        "The article reader also read the page's \"Last updated\" line as a piece, and the planner wrote "
        "\"dia\" as \"D I A\", which the new rules now drop (a lowercase word with vowels is said as a word, "
        "while \"hnfm\" as \"H N F M\" is kept)."
    )


def main():
    src = (ROOT / "article.src.md").read_text()
    charts = ROOT / "tools" / "charts"
    for name in ("speed", "seeds", "stages"):
        src = src.replace("{{chart:%s}}" % name, (charts / f"{name}.svg.html").read_text().strip())
        t = charts / f"{name}.table.md"
        if t.exists():
            src = src.replace("{{table:%s}}" % name, t.read_text().strip())
    src = src.replace("{{table:pronounce}}", pronounce_table())
    src = src.replace("{{numbers}}", numbers_section())
    src = src.replace("{{article}}", article_section())
    assert "{{" not in src, src[src.index("{{"):src.index("{{") + 40]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(src)
    print("wrote", OUT.relative_to(SITE), len(src.split()), "words")


if __name__ == "__main__":
    main()
