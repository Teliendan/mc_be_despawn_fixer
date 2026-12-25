"""Despawn Tool item icon: a wooden talking board (top view) with two arcs of letters and an ivory planchette.

    python -B mods/despawn_fixer/tools/make_icon.py

Writes despawn_fixer_rp/textures/tel/despawn_fixer/items/despawn_tool.png (16x16). Light from the top-left.
Review: .claude/skills/bedrock-art/scripts/icon_sheet.py <sheet.png> <icon> --ref <vanilla book_writable.png ...>.
"""
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "despawn_fixer_rp" / "textures" / "tel" / "despawn_fixer" / "items" / "despawn_tool.png"

# Character grid, row 0 at the top. Legend below.
GRID = [
    "................",
    "................",
    "..OOOOOOOOOOOO..",
    ".OHHHHHHHHHHHLO.",
    ".OHLkgkgkgkgLMO.",
    ".OLkLLLLLLLLkMO.",
    ".OkLMgMLMMgMDkO.",
    ".OLLMMMrrMMgMDO.",
    ".OLgMMrpprMMMDO.",
    ".OMLMrpcbqrMgDO.",
    ".OgMMrpbbqrMMDO.",
    ".ODDDrppqqrDDDO.",
    "..OOOOrrrrOOOO..",
    "................",
    "................",
    "................",
]
PALETTE = {
    "O": (74, 47, 23),      # board outline
    "H": (214, 165, 104),   # board highlight row
    "L": (196, 145, 86),    # wood light
    "M": (165, 116, 62),    # wood mid
    "g": (146, 101, 52),    # grain streak
    "D": (128, 87, 42),     # wood shade (right and bottom)
    "k": (46, 28, 12),      # inked letters
    "p": (238, 227, 200),   # planchette light
    "q": (203, 187, 150),   # planchette shade
    "r": (110, 90, 62),     # planchette outline (dark warm, not black)
    "c": (165, 232, 224),   # lens glint
    "b": (88, 170, 166),    # lens
}


def build():
    assert len(GRID) == 16 and all(len(row) == 16 for row in GRID), "grid must be 16x16"
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(GRID):
        for x, ch in enumerate(row):
            if ch != ".":
                img.putpixel((x, y), PALETTE[ch] + (255,))
    return img


if __name__ == "__main__":
    OUT.parent.mkdir(parents=True, exist_ok=True)
    build().save(OUT)
    print("wrote", OUT)
