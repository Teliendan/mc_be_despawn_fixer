"""Build pack_icon.png for both Despawn Fixer packs in the workspace house style (tools/render/pack_icon.py;
spec: .claude/skills/bedrock-art/references/pack-icons.md).

The subject is the shipped Despawn Tool sprite, extruded as the game draws a held item and turned so its edge shows.
Nothing in it emits light, so there is no halo.

Run:  python -B mods/despawn_fixer/tools/make_pack_icon.py [--preview PATH] [--sheet PATH]
"""
import argparse
import sys
from pathlib import Path

from PIL import Image

MOD = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(MOD.parents[1] / 'tools' / 'render'))
import pack_icon as pi  # noqa: E402

SPRITE = MOD / 'despawn_fixer_rp/textures/tel/despawn_fixer/items/despawn_tool.png'
PACKS = ('despawn_fixer_bp', 'despawn_fixer_rp')
YAW = -28   # front turned to the lit (left) side; the right edge shows the board's thickness


def build():
    quads = pi.turned(pi.extruded_faces(Image.open(SPRITE)), YAW)
    scale = pi.fit_scale(quads, 0)
    camera = pi.Camera(0, scale).placed(pi.all_points(quads))
    img = pi.background(pi.ACCENTS['despawn_fixer'])
    left, _, right, _ = camera.box(pi.all_points(quads))
    base = camera.project((0, 0, 0))
    pi.shadow_ellipse(img, base[0], base[1], (right - left) * 0.45, scale * 2.2)
    pi.Canvas(img).draw(quads, camera)
    pi.check(img)
    return img


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--preview', metavar='PATH', help='write only this file, not the packs')
    ap.add_argument('--sheet', metavar='PATH', help='also write a review sheet (256/64/32 px)')
    args = ap.parse_args()
    img = build()
    targets = [Path(args.preview)] if args.preview else [MOD / p / 'pack_icon.png' for p in PACKS]
    for t in targets:
        t.parent.mkdir(parents=True, exist_ok=True)
        img.convert('RGB').save(t)
        print('wrote', t)
    if args.sheet:
        print('wrote', pi.review_sheet([('Despawn Fixer', img)], args.sheet))


if __name__ == '__main__':
    main()
