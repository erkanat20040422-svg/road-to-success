"""
Таблица ширин глифов Ark Pixel 10px для переноса строк в коде (T-08).

Читает woff2 из web/public/fonts/ark-pixel/, берёт ширины (hmtx) символов из нужных блоков Unicode
и пишет web/src/ui/text/glyphWidths.ts. Результат коммитится; скрипт запускают заново только
при замене файла шрифта или когда понадобятся символы из новых блоков (RANGES ниже).

Нужен fonttools с brotli. В package.json ничего не добавляем, ставим во временный venv вне репо:

    python3 -m venv /tmp/glyph-venv
    /tmp/glyph-venv/bin/pip install fonttools brotli
    /tmp/glyph-venv/bin/python -I web/dev/glyph-widths.py
    npx --prefix web prettier --write web/src/ui/text/glyphWidths.ts

Запуск из корня репозитория. Скрипт проверяет, что шрифт лежит на сетке 1 px = 100 единиц из 1000
и все ширины целые. Кернинг в шрифте есть (GPOS kern, пары по −1 px), но игра выключает его
в CSS (`font-kerning: none` в web/src/styles/base.css), поэтому в таблицу он не входит.
"""

import hashlib
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / "web/public/fonts/ark-pixel/ark-pixel-10px-proportional-latin.otf.woff2"
OUT = ROOT / "web/src/ui/text/glyphWidths.ts"

# Блоки Unicode, которые нужны игре: латиница и кириллица (с казахскими буквами), пунктуация,
# валюты (₸), №, стрелки, геометрические фигуры (▶ ▼), значки (★ ✓ ✕). Иероглифы не берём.
RANGES = [
    (0x0020, 0x007E),  # ASCII
    (0x00A0, 0x017F),  # Latin-1, Latin Extended-A
    (0x0400, 0x04FF),  # кириллица
    (0x2010, 0x205E),  # общая пунктуация: – — ‘ ’ « » … • ‰
    (0x20A0, 0x20BF),  # валюты: ₸ ₽ €
    (0x2100, 0x214F),  # буквоподобные: № ™
    (0x2190, 0x21FF),  # стрелки
    (0x2500, 0x25FF),  # рамки и геометрические фигуры: ▶ ▼ ■ □
    (0x2600, 0x27BF),  # значки: ★ ☆ ✓ ✕
]

PIXEL = 100  # единиц на пиксель при UPM 1000: родной кегль 10 px


def ts_string(chars: str) -> str:
    """Строковый литерал TS; непечатаемые символы (NBSP, мягкий перенос) — экранами \\uXXXX."""
    out = []
    for ch in chars:
        if ch in "\\'":
            out.append("\\" + ch)
        elif ch.isprintable() and ch != " " and ch != " ":
            out.append(ch)
        else:
            out.append(f"\\u{ord(ch):04x}")
    return "'" + "".join(out) + "'"


def main() -> int:
    font_bytes = FONT.read_bytes()
    font = TTFont(FONT)
    upm = font["head"].unitsPerEm
    if upm != 1000:
        print(f"ожидался UPM 1000, а он {upm}", file=sys.stderr)
        return 1

    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    groups: dict[int, list[str]] = {}
    off_grid = []
    for lo, hi in RANGES:
        for cp in range(lo, hi + 1):
            name = cmap.get(cp)
            if name is None:
                continue
            advance = hmtx[name][0]
            if advance % PIXEL:
                off_grid.append((hex(cp), advance))
                continue
            groups.setdefault(advance // PIXEL, []).append(chr(cp))

    if off_grid:
        print(f"ширины не на сетке {PIXEL}: {off_grid[:10]}", file=sys.stderr)
        return 1

    kern_pairs = 0
    if "GPOS" in font:
        table = font["GPOS"].table
        for lookup in table.LookupList.Lookup:
            if lookup.LookupType != 2:
                continue
            for sub in lookup.SubTable:
                if sub.Format == 1:
                    kern_pairs += sum(len(ps.PairValueRecord) for ps in sub.PairSet)

    total = sum(len(chars) for chars in groups.values())
    sha = hashlib.sha256(font_bytes).hexdigest()
    lines = [
        "// Сгенерировано web/dev/glyph-widths.py — не править руками.",
        f"// Шрифт: {FONT.name}, SHA-256 {sha[:16]}…",
        f"// Символов: {total}. Кернинг шрифта ({kern_pairs} пар в GPOS) выключен в CSS"
        " (font-kerning: none) и не учитывается.",
        "",
        "/** Ширина символа в логических px → все символы этой ширины (Ark Pixel 10px). */",
        "export const GLYPH_WIDTH_GROUPS: Readonly<Record<number, string>> = {",
    ]
    for width in sorted(groups):
        lines.append(f"  {width}: {ts_string(''.join(groups[width]))},")
    lines += ["};", ""]
    OUT.write_text("\n".join(lines), encoding="utf-8")

    print(f"{OUT.relative_to(ROOT)}: {total} символов, ширины {sorted(groups)} px")
    print(f"кернинг: {kern_pairs} пар в GPOS (в игре выключен: font-kerning: none)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
