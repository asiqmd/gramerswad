"""Export the গ্রামের স্বাদ logo files.

Run from the project root:  python3 tools/export_logos.py

Writes SVGs to brand/logo/ and the few files the website needs to assets/logo/
and assets/favicon.svg. The mark is pure geometry. The lockups set the name in
Noto Serif Bengali ExtraBold as live text, so they need that font installed to
look right; a designer should outline (vectorise) the name for final artwork.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOGO = ROOT / "brand" / "logo"
SITE_LOGO = ROOT / "assets" / "logo"

NAME = "গ্রামের স্বাদ"
TAGLINE = "গ্রামের বাড়ির খাঁটি স্বাদ"

GREEN = "#1D5A2C"
ORANGE = "#E2732F"
ORANGE_DK = "#B5541A"
LEAF = "#6BA539"
LEAF_LT = "#9CCB6B"
CREAM = "#F7F1E3"
WHITE = "#FFFFFF"
INK = "#1B1F16"

# Width of the name set in Noto Serif Bengali 800, as a multiple of font size.
# Measured in a browser with the Google font loaded.
WORD_RATIO = 4.39

# ---- mark geometry (200-unit artboard)
ROOF_BAND = ("M14 106 Q24 98 36 90 Q100 30 164 90 Q176 98 186 106 Q182 112 174 112 Q164 106 156 100 "
             "Q100 56 44 100 Q36 106 26 112 Q18 112 14 106 Z")
STEM = "M100 172 L100 112"
LEAF_L = "M100 134 C86 110 62 110 52 120 C64 140 88 142 100 134 Z"
LEAF_R = "M100 120 C112 96 140 94 150 104 C140 126 114 128 100 120 Z"
RIB_L = "M96 131 C84 124 72 121 62 121"
RIB_R = "M104 118 C116 111 128 106 140 105"
GROUND = "M54 174 Q100 160 146 174"
VB_SQ = (8, 27, 184, 184)
VB_TIGHT = (10, 52, 180, 132)

FULL = dict(roof=ORANGE, plant=GREEN, rib=WHITE, ground=ORANGE, word=GREEN, leaf=LEAF, tag=ORANGE_DK)
REVERSE = dict(roof=ORANGE, plant=CREAM, rib=GREEN, ground=ORANGE, word=CREAM, leaf=LEAF_LT, tag=ORANGE)
ON_ORANGE = dict(roof=CREAM, plant=CREAM, rib=ORANGE, ground=CREAM, word=CREAM, leaf=CREAM, tag=CREAM)
MONO_GREEN = dict(roof=GREEN, plant=GREEN, rib=CREAM, ground=GREEN, word=GREEN, leaf=GREEN, tag=GREEN)
MONO_INK = dict(roof=INK, plant=INK, rib=WHITE, ground=INK, word=INK, leaf=INK, tag=INK)
SETS = {"full": FULL, "reverse": REVERSE, "on-orange": ON_ORANGE, "mono-green": MONO_GREEN, "mono-ink": MONO_INK}

FONT = "'Noto Serif Bengali', 'Hind Siliguri', serif"
TAG_FONT = "'Anek Bangla', 'Hind Siliguri', sans-serif"


def _s(d, c, w):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def mark_paths(c):
    return (f'<path d="{ROOF_BAND}" fill="{c["roof"]}" stroke="{c["roof"]}" stroke-width="3" stroke-linejoin="round"/>'
            + _s(STEM, c["plant"], 12)
            + f'<path d="{LEAF_L}" fill="{c["plant"]}" stroke="{c["plant"]}" stroke-width="5" stroke-linejoin="round"/>'
            + f'<path d="{LEAF_R}" fill="{c["plant"]}" stroke="{c["plant"]}" stroke-width="5" stroke-linejoin="round"/>'
            + _s(RIB_L, c["rib"], 3.5) + _s(RIB_R, c["rib"], 3.5)
            + _s(GROUND, c["ground"], 12))


def nested_mark(x, y, w, c, square=False):
    vb = VB_SQ if square else VB_TIGHT
    h = w * vb[3] / vb[2]
    return f'<svg x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" viewBox="{" ".join(map(str, vb))}">{mark_paths(c)}</svg>', h


def leaf(x, y, w, color):
    s = w / 40
    rib = GREEN if color in (CREAM, WHITE) else WHITE
    return (f'<g transform="translate({x:.1f} {y:.1f}) scale({s:.4f})">'
            f'<path d="M2 21 C9 5 29 0 38 3 C33 17 15 25 2 21 Z" fill="{color}"/>'
            f'<path d="M7 19 C16 12 25 8 33 6" fill="none" stroke="{rib}" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/></g>')


def wordmark_parts(cx, top, fs, c, anchor="middle"):
    """Name + leaf. top = top of the 1.25 line box. Returns svg and the text's (left, right)."""
    tw = WORD_RATIO * fs
    left = cx - tw / 2 if anchor == "middle" else cx
    right = left + tw
    base = top + fs * 1.0
    svg = (f'<text x="{cx:.1f}" y="{base:.1f}" text-anchor="{"middle" if anchor == "middle" else "start"}" '
           f'font-family="{FONT}" font-weight="800" font-size="{fs}" textLength="{tw:.1f}" lengthAdjust="spacingAndGlyphs" '
           f'fill="{c["word"]}">{NAME}</text>'
           + leaf(right - 0.30 * fs, top + 0.087 * fs, 0.65 * fs, c["leaf"]))
    return svg, left, right


def doc(w, h, body, label, bg=None):
    rect = f'<rect width="{w:.0f}" height="{h:.0f}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}" '
            f'role="img" aria-label="{label}">{rect}{body}</svg>\n')


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def mark_file(c, square):
    vb = VB_SQ if square else VB_TIGHT
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(map(str, vb))}" width="{vb[2] * 2}" height="{vb[3] * 2}" '
            f'role="img" aria-label="{NAME} মার্ক">{mark_paths(c)}</svg>\n')


def stacked(c, tag=False, bg=None):
    mw, fs, gap, pad = 300, 92, 18, 40
    tw = WORD_RATIO * fs
    w = max(mw, tw + 0.7 * fs) + 2 * pad
    m, mh = nested_mark((w - mw) / 2, pad, mw, c)
    top = pad + mh + gap
    word, _, _ = wordmark_parts(w / 2, top, fs, c)
    h = top + 1.25 * fs
    t = ""
    if tag:
        tfs = 34
        t = (f'<text x="{w / 2:.1f}" y="{h + tfs * 0.95:.1f}" text-anchor="middle" font-family="{TAG_FONT}" font-weight="700" '
             f'font-size="{tfs}" fill="{c["tag"]}">{TAGLINE}</text>')
        h += tfs * 1.4
    return doc(w, h + pad, m + word + t, f"{NAME} লোগো", bg)


def horizontal(c, tag=False, bg=None):
    mw, fs, gap, pad = 150, 54, 20, 30
    tw = WORD_RATIO * fs
    m, mh = nested_mark(pad, pad, mw, c)
    tx = pad + mw + gap
    block_h = 1.25 * fs + (19 * 1.45 + 4 if tag else 0)
    top = pad + (mh - block_h) / 2
    word, _, right = wordmark_parts(tx, top, fs, c, anchor="start")
    t = ""
    if tag:
        t = (f'<text x="{tx:.1f}" y="{top + 1.25 * fs + 4 + 19:.1f}" font-family="{TAG_FONT}" font-weight="700" '
             f'font-size="19" fill="{c["tag"]}">{TAGLINE}</text>')
    w = right + 0.35 * fs + pad
    return doc(w, mh + 2 * pad, m + word + t, f"{NAME} লোগো", bg)


def wordmark_only(c, bg=None):
    fs, pad = 92, 30
    tw = WORD_RATIO * fs
    w = tw + 0.7 * fs + 2 * pad
    word, _, _ = wordmark_parts(w / 2, pad, fs, c)
    return doc(w, 1.25 * fs + 2 * pad, word, NAME, bg)


def app_icon(circle=False, bg=GREEN, c=REVERSE):
    shape = (f'<circle cx="100" cy="100" r="100" fill="{bg}"/>' if circle
             else f'<rect width="200" height="200" rx="44" fill="{bg}"/>')
    m, _ = nested_mark(24, 22, 152, c, square=True)
    return doc(200, 200, shape + m, f"{NAME} আইকন")


def seal():
    ring = "M110,110 m-83,0 a83,83 0 1,1 166,0 a83,83 0 1,1 -166,0"
    m, _ = nested_mark(58, 58, 104, FULL, square=True)
    body = (f'<circle cx="110" cy="110" r="106" fill="{GREEN}"/><circle cx="110" cy="110" r="64" fill="{CREAM}"/>'
            f'<defs><path id="ring" d="{ring}"/></defs>'
            f'<text font-family="{TAG_FONT}" font-size="16" font-weight="700" fill="{CREAM}">'
            f'<textPath href="#ring" textLength="508" lengthAdjust="spacing">{NAME}  •  খাঁটি ও প্রাকৃতিক  •  {NAME}  •  খাঁটি ও প্রাকৃতিক  •</textPath></text>'
            + m)
    return doc(220, 220, body, f"{NAME} সিল")


def main():
    for key, c in SETS.items():
        write(LOGO / "mark" / f"mark-{key}.svg", mark_file(c, square=False))
        write(LOGO / "mark" / f"mark-{key}-square.svg", mark_file(c, square=True))
    for key in ("full", "reverse", "mono-green", "mono-ink", "on-orange"):
        c = SETS[key]
        write(LOGO / "lockup" / f"logo-stacked-{key}.svg", stacked(c))
        write(LOGO / "lockup" / f"logo-stacked-tagline-{key}.svg", stacked(c, tag=True))
        write(LOGO / "lockup" / f"logo-horizontal-{key}.svg", horizontal(c))
        write(LOGO / "lockup" / f"logo-horizontal-tagline-{key}.svg", horizontal(c, tag=True))
        write(LOGO / "lockup" / f"wordmark-{key}.svg", wordmark_only(c))
    write(LOGO / "icon" / "app-icon.svg", app_icon())
    write(LOGO / "icon" / "profile-circle.svg", app_icon(circle=True, bg=CREAM, c=FULL))
    write(LOGO / "icon" / "seal.svg", seal())

    # what the website uses
    write(SITE_LOGO / "mark-full.svg", mark_file(FULL, square=False))
    write(SITE_LOGO / "mark-reverse.svg", mark_file(REVERSE, square=False))
    write(SITE_LOGO / "mark-mono-green.svg", mark_file(MONO_GREEN, square=False))
    write(SITE_LOGO / "seal.svg", seal())
    write(ROOT / "assets" / "favicon.svg", app_icon())
    for fname, color in (("leaf.svg", LEAF), ("leaf-light.svg", LEAF_LT)):
        write(SITE_LOGO / fname, doc(40, 24, leaf(0, 0, 40, color), "", None).replace(' role="img" aria-label=""', ' aria-hidden="true"'))
    print("logo files written to", LOGO.relative_to(ROOT), "and", SITE_LOGO.relative_to(ROOT))


if __name__ == "__main__":
    main()
