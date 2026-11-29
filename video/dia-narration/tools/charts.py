"""Inline SVG charts for the article, drawn from the same results as the film.

    python tools/charts.py   # writes tools/charts/*.svg.html (pasted into the article)

Colours: teal #00907F (speech kept, Dia), orange #E4572E (cut), text in
currentColor so the charts follow the site's light and dark modes. Each mark
has a <title> for hover, and each chart is followed by its numbers as a table.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "tools" / "charts"
OUT.mkdir(exist_ok=True)
D = json.loads((ROOT / "film" / "assets" / "data.js").read_text().removeprefix("window.DATA = ").rstrip(";\n"))
TEAL, ORANGE = "#00907F", "#E4572E"
FONT = 'font-family="inherit"'


def svg(w, h, body, label):
    return (f'<svg viewBox="0 0 {w} {h}" role="img" aria-label="{label}" '
            f'style="width:100%;height:auto;display:block;margin:1.5rem 0;color:inherit" {FONT}>{body}</svg>')


def text(x, y, s, size=13, anchor="start", weight=400, opacity=1.0):
    # Inline style, not presentation attributes: the site's Markdown renderer
    # drops attributes like text-anchor and fill-opacity.
    return (f'<text x="{x}" y="{y}" fill="currentColor" style="font-size:{size}px;text-anchor:{anchor};'
            f'font-weight:{weight};fill-opacity:{opacity}">{s}</text>')


def bar(x, y, w, h, color, tip, outline=False):
    if outline:
        return (f'<rect x="{x}" y="{y}" width="{max(w, 1):.1f}" height="{h}" rx="3" fill="none" stroke="currentColor" '
                f'style="stroke-opacity:0.45;stroke-width:1.5;stroke-dasharray:4 3"><title>{tip}</title></rect>')
    return f'<rect x="{x}" y="{y}" width="{max(w, 1):.1f}" height="{h}" rx="3" fill="{color}"><title>{tip}</title></rect>'


def axis(x0, x1, y, top, maxv, step, unit="s"):
    out = []
    v = 0.0
    while v <= maxv + 1e-6:
        x = x0 + (x1 - x0) * v / maxv
        out.append(f'<line x1="{x:.1f}" x2="{x:.1f}" y1="{top}" y2="{y}" stroke="currentColor" style="stroke-opacity:0.12"/>')
        out.append(text(x, y + 16, f"{v:g} {unit}" if v else "0", 11, "middle", opacity=0.65))
        v += step
    return "".join(out)


def speed():
    e = D["engines"]
    rows = [("Magpie · Mia", "magpie-mia", "#555"), ("Magpie · Jason", "magpie-jason", "#555"),
            ("Kokoro (CPU)", "kokoro", "#555"), ("Dia 1.6B, cloned", "dia-cloned", TEAL)]
    W, L, R, top, rh = 760, 150, 700, 30, 46
    maxv = 12
    sx = lambda v: L + (R - L) * min(v, maxv) / maxv  # noqa: E731
    body = [text(L, 18, "time to make it (solid) against the length of the speech (dashed)", 12, opacity=0.7)]
    for i, (name, k, col) in enumerate(rows):
        y = top + i * rh
        v = e[k]
        body.append(text(L - 10, y + 20, name, 13, "end", 600))
        body.append(bar(L, y + 2, sx(v["audio"]) - L, 28, None, f"{name}: {v['audio']:.1f} s of speech", outline=True))
        body.append(bar(L, y + 8, sx(v["t_tts"]) - L, 16, TEAL if k == "dia-cloned" else "currentColor",
                        f"{name}: {v['t_tts']:.1f} s to make"))
        body.append(text(sx(max(v["t_tts"], v["audio"])) + 8, y + 21, f"{v['t_tts']:.1f} s for {v['audio']:.1f} s", 12, weight=600))
    H = top + len(rows) * rh + 26
    body.append(axis(L, R, H - 22, top - 4, maxv, 2))
    table = ("| Model | Median time to make | Median speech | Real-time factor | Median score |\n|---|---|---|---|---|\n" +
             "\n".join(f"| {n} | {e[k]['t_tts']:.2f} s | {e[k]['audio']:.2f} s | {e[k]['rtf']:.2f} | {e[k]['score']} |"
                       for n, k, _ in rows))
    return svg(W, H, "".join(body).replace('fill="None"', 'fill="currentColor"'), "Time to voice a line, by model"), table


def seeds():
    t = D["seeds"]["takes"]
    W, L, R, top, rh = 760, 70, 560, 28, 26
    maxv = 21
    sx = lambda v: L + (R - L) * v / maxv  # noqa: E731
    body = [text(L, 16, "each take as voiced: speech kept (teal) and what the cuts removed (orange)", 12, opacity=0.7)]
    for i, k in enumerate(t):
        y = top + i * rh
        cut = k["audio"] - k["kept"]
        body.append(text(L - 10, y + 15, f"take {i + 1}", 12, "end", opacity=0.8))
        body.append(bar(L, y + 3, sx(k["kept"]) - L, 16, TEAL, f"take {i + 1}: {k['kept']:.1f} s kept"))
        body.append(bar(sx(k["kept"]) + 2, y + 3, sx(k["audio"]) - sx(k["kept"]) - 2, 16, ORANGE,
                        f"take {i + 1}: {cut:.1f} s cut"))
        body.append(text(sx(k["audio"]) + 8, y + 16, f"{k['audio']:.1f} s → {k['kept']:.1f} s · score {k['score']}", 11.5))
    H = top + len(t) * rh + 28
    body.append(axis(L, R, H - 22, top - 4, maxv, 4))
    table = ("| Take | Seed | Time to make | Voiced | Kept | Lead-in | Pauses | Tail | Stray sound | Judge |\n|---|---|---|---|---|---|---|---|---|---|\n" +
             "\n".join(f"| {i + 1} | {k['seed']} | {k['t']:.1f} s | {k['audio']:.1f} s | {k['kept']:.1f} s | {k['removed']['head']:.2f} | "
                       f"{k['removed']['middle']:.2f} | {max(0, k['removed']['tail']):.2f} | {k['removed']['tail_artifact']:.2f} | {k['score']} |"
                       for i, k in enumerate(t)))
    return svg(W, H, "".join(body), "Twelve takes of one line: length before and after cutting"), table


def stages():
    s = D["engines"]["stages"]
    parts = [("Dia voices it", s["voice"], TEAL), ("Studio Voice", s["clean"], "currentColor"),
             ("Nemotron ASR", s["hear"], "currentColor"), ("judge", s["judge"], "currentColor")]
    W, L, R = 760, 20, 740
    total = sum(p[1] for p in parts)
    x = L
    body = [text(L, 16, f"one ~7 s line through the loop: {total:.1f} s, median", 12, opacity=0.7)]
    for name, v, col in parts:
        w = (R - L) * v / total
        op = "" if col == TEAL else ' style="fill-opacity:0.55"'
        body.append(f'<rect x="{x:.1f}" y="28" width="{w - 2:.1f}" height="26" rx="3" fill="{col}"{op}><title>{name}: {v:.2f} s</title></rect>')
        body.append(text(x + 2, 74, name, 12, weight=600))
        body.append(text(x + 2, 90, f"{v:.1f} s", 12, opacity=0.75))
        x += w
    return svg(W, 100, "".join(body), "Where the time goes for one take"), None


def main():
    for name, fn in [("speed", speed), ("seeds", seeds), ("stages", stages)]:
        chart, table = fn()
        (OUT / f"{name}.svg.html").write_text(chart + "\n")
        if table:
            (OUT / f"{name}.table.md").write_text(table + "\n")
        print("wrote", name)


if __name__ == "__main__":
    main()
