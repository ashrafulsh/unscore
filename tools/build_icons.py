from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "extension/icons"
PINK, BLUE, INK = "#ff6f96", "#2f5bff", "#1b2140"


def mark(staff, tile=None, lines=4, width=5):
    gap = 48 / lines
    background = f'<rect width="128" height="128" rx="28" fill="{tile}"/>' if tile else ""
    rows = "".join(
        f'<path d="M14 {38 + i * gap:g}H{100 - i * 4}" stroke="{staff}" stroke-width="{width}" stroke-linecap="round"/>'
        for i in range(lines)
    )
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">'
        '<defs><clipPath id="c"><rect x="38" y="42" width="80" height="50" rx="12"/></clipPath></defs>'
        f"{background}{rows}"
        '<g transform="rotate(-24 78 67)">'
        f'<rect x="30" y="36" width="94" height="62" rx="14" fill="{tile or "none"}"/>'
        f'<g clip-path="url(#c)"><path d="M38 42h42l-10 50H38z" fill="{PINK}"/><path d="M80 42h40v50H70z" fill="{BLUE}"/></g>'
        "</g></svg>"
    )


def player(active):
    staff = "" if active else "".join(f'<path d="M3 {7 + i * 4}h18"/>' for i in range(3))
    colors = (PINK, "#7b98ff") if active else ("#fff", "#fff")
    opacity = 1 if active else 0.55
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
        f'<g stroke="#fff" stroke-width="1.4" stroke-linecap="round">{staff}</g>'
        f'<g transform="rotate(-24 12 12)" opacity="{opacity}">'
        f'<path d="M6 7h6.5l-2 10H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" fill="{colors[0]}"/>'
        f'<path d="M13.6 7H18a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-6.4z" fill="{colors[1]}"/></g></svg>'
    )


(ICONS / "logo.svg").write_text(mark(INK, "#ffffff"))
(ICONS / "player-on.svg").write_text(player(True))
(ICONS / "player-off.svg").write_text(player(False))
(ROOT / "tools/icon-small.svg").write_text(mark(INK, "#ffffff", lines=3, width=9))
