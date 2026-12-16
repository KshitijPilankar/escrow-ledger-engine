#!/usr/bin/env python3
"""
WCAG contrast gate for src/main/resources/static/css/tokens.css.

Usage:  python docs/tools/check_contrast.py            # prints a markdown table, exit 1 on any failure
        python docs/tools/check_contrast.py --raw-hex  # also lists raw colours found outside tokens.css

Rules:  text pairs need >= 4.5:1, UI pairs (focus ring, control border, step markers) need >= 3:1.
        Translucent colours (rgb(r g b / a)) are composited over the stated background first.
        Standard library only. Reads the file, never writes.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TOKENS = ROOT / "src/main/resources/static/css/tokens.css"

css = TOKENS.read_text(encoding="utf-8")
decls = {}
for name, value in re.findall(r"(--[a-z0-9-]+):\s*([^;]+);", css):
    decls.setdefault(name, value.strip())  # first declaration wins (primitives, then semantic)


def resolve(value, seen=()):
    m = re.fullmatch(r"var\((--[a-z0-9-]+)\)", value.strip())
    if m:
        ref = m.group(1)
        if ref in seen or ref not in decls:
            raise KeyError(ref)
        return resolve(decls[ref], seen + (ref,))
    return value.strip()


def parse(value, backdrop=None):
    v = resolve(value)
    m = re.fullmatch(r"#([0-9a-fA-F]{6})", v)
    if m:
        h = m.group(1)
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
    m = re.fullmatch(r"rgb\((\d+)\s+(\d+)\s+(\d+)\s*/\s*([\d.]+)\)", v)
    if m:
        r, g, b, a = int(m[1]), int(m[2]), int(m[3]), float(m[4])
        bg = backdrop or (255, 255, 255)
        return tuple(round(a * c + (1 - a) * k) for c, k in zip((r, g, b), bg))
    raise ValueError(f"cannot parse {value!r} -> {v!r}")


def lum(rgb):
    def ch(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(fg, bg):
    a, b = lum(fg), lum(bg)
    hi, lo = max(a, b), min(a, b)
    return (hi + 0.05) / (lo + 0.05)


def tok(name):
    return f"var({name})"


SURFACES = ["--color-canvas", "--color-surface-1", "--color-surface-2", "--color-surface-3"]
STATUSES = ["pending-funding", "funded", "submitted", "disputed", "released",
            "refunded", "cancelled", "draft", "active", "completed"]

pairs = []  # (group, fg token, bg token, minimum, note)

for fg in ["--color-text-strong", "--color-text", "--color-text-muted"]:
    for bg in SURFACES:
        pairs.append(("Text on surfaces", fg, bg, 4.5, ""))
for bg in ["--color-surface-1", "--color-canvas", "--color-brand-tint", "--color-surface-2"]:
    pairs.append(("Links", "--color-link", bg, 4.5, ""))
pairs.append(("Links", "--color-link-hover", "--color-surface-1", 4.5, "hover"))
pairs.append(("Brand ink", "--color-brand-ink", "--color-brand-tint", 4.5, "eyebrow / tag text"))
pairs.append(("Brand ink", "--color-brand-ink", "--color-brand-tint-strong", 4.5, ""))

for state in ["", "-hover", "-pressed"]:
    for job in ["primary", "settle", "danger"]:
        pairs.append(("Text on buttons", "--color-action-fg", f"--color-action-{job}{state}", 4.5, f"{job}{state or ''}"))
for state in ["", "-hover", "-pressed"]:
    pairs.append(("Text on buttons", "--color-text-strong", f"--color-action-neutral{state}", 4.5, f"neutral{state or ''}"))
pairs.append(("Text on buttons", "--color-text-muted", "--color-surface-2", 4.5, "disabled"))

for fg in ["--color-money-in", "--color-money-out"]:
    for bg in ["--color-surface-1", "--color-canvas", "--color-surface-2"]:
        pairs.append(("Signed money", fg, bg, 4.5, ""))

for s in STATUSES:
    pairs.append(("Pill text on pill fill", f"--status-{s}-fg", f"--status-{s}-bg", 4.5, s))
for s in ["pending-funding", "funded", "submitted", "disputed", "released", "refunded"]:
    pairs.append(("Pill text on card", f"--status-{s}-fg", "--color-surface-1", 4.5, f"{s} on white"))

pairs.append(("Dev chrome", "--color-dev-fg", "--color-dev-bg", 4.5, "dev bar text"))
pairs.append(("Dev chrome", "--color-dev-active-fg", "--color-dev-active-bg", 4.5, "active role"))

pairs.append(("Step markers", "--color-step-done-fg", "--color-step-done", 4.5, "tick on done"))
pairs.append(("Step markers", "--color-step-final-fg", "--color-step-final", 4.5, "tick on Released"))
pairs.append(("Step labels", "--color-step-branch-fg", "--color-surface-1", 4.5, "Disputed branch text"))

# UI components, >= 3:1
for bg in ["--color-surface-1", "--color-canvas", "--color-surface-2"]:
    pairs.append(("Focus ring", "--color-focus", bg, 3.0, ""))
for bg in ["--color-surface-1", "--color-canvas"]:
    pairs.append(("Form control border", "--color-border-control", bg, 3.0, ""))
pairs.append(("Step markers", "--color-step-todo", "--color-surface-1", 3.0, "upcoming ring"))
pairs.append(("Step markers", "--color-step-done", "--color-surface-1", 3.0, "done fill"))
pairs.append(("Step markers", "--color-step-final", "--color-surface-1", 3.0, "Released fill"))

# v2.1 inverse surface: the navy landing footer.
for fg in ["--color-inverse-text-strong", "--color-inverse-text", "--color-inverse-text-muted", "--color-inverse-link-hover"]:
    for bg in ["--color-inverse-bg", "--color-inverse-surface"]:
        pairs.append(("Navy footer", fg, bg, 4.5, ""))
pairs.append(("Navy footer", "--color-inverse-focus", "--color-inverse-bg", 3.0, "focus ring"))

# Translucent hairline over the surface it sits on is decorative: reported, not gated.
INFO = [("Hairline border (decorative, exempt)", "--color-border", "--color-surface-1"),
        ("Strong hairline (decorative, exempt)", "--color-border-strong", "--color-surface-1")]

# Hero wash endpoints: heading and body text must pass on both ends of the gradient.
for bg in ["--color-hero-from", "--color-hero-to", "--color-band", "--color-media-bg"]:
    pairs.append(("Marketing washes", "--color-text-strong", bg, 4.5, f"heading on {bg[8:]}"))
    pairs.append(("Marketing washes", "--color-text", bg, 4.5, f"body on {bg[8:]}"))
    pairs.append(("Marketing washes", "--color-text-muted", bg, 4.5, f"muted on {bg[8:]}"))

rows, fails = [], 0
for group, fg, bg, need, note in pairs:
    try:
        bgc = parse(tok(bg))
        fgc = parse(tok(fg), backdrop=bgc)
    except (KeyError, ValueError) as exc:
        rows.append((group, fg, bg, need, None, f"MISSING {exc}"))
        fails += 1
        continue
    r = ratio(fgc, bgc)
    ok = r >= need
    fails += 0 if ok else 1
    rows.append((group, fg, bg, need, r, note if ok else f"FAIL {note}"))

print("| Group | Foreground | Background | Ratio | Needs | Result |")
print("|---|---|---|---|---|---|")
for group, fg, bg, need, r, note in rows:
    shown = "n/a" if r is None else f"{r:.2f}"
    verdict = "pass" if r is not None and r >= need else "FAIL"
    extra = f" ({note})" if note and not note.startswith("FAIL") else ""
    print(f"| {group}{extra} | `{fg}` | `{bg}` | {shown} | {need} | {verdict} |")

print()
print("Decorative (exempt, shown for the record):")
for label, fg, bg in INFO:
    bgc = parse(tok(bg))
    print(f"- {label}: {ratio(parse(tok(fg), backdrop=bgc), bgc):.2f}:1")

lowest = {}
for group, fg, bg, need, r, note in rows:
    if r is not None:
        lowest[group] = min(lowest.get(group, 99), r)
print()
print("Lowest ratio per group:")
for g, v in lowest.items():
    print(f"- {g}: {v:.2f}")
print()
print(f"{len(rows)} pairs, {fails} failure(s)")

if "--raw-hex" in sys.argv:
    print("\nRaw colour literals outside tokens.css (src/main):")
    pat = re.compile(r"#[0-9a-fA-F]{3,8}\b|\brgb\(|\bslate-\d")
    for p in sorted((ROOT / "src/main").rglob("*")):
        if p.is_file() and p.suffix in {".css", ".js", ".jsp", ".jspf"} and p != TOKENS:
            hits = [i + 1 for i, line in enumerate(p.read_text(encoding="utf-8", errors="ignore").splitlines()) if pat.search(line)]
            if hits:
                print(f"- {p.relative_to(ROOT)}: lines {hits[:12]}")

sys.exit(1 if fails else 0)
