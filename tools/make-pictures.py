"""Makes the site's pictures of maps, rooms and pieces as WebP.

    python3 tools/make-pictures.py <roll20-map-maker checkout> <folder of exports>

The exports are PNGs named after the map or room: tools/make-showcase.mjs makes the app's own maps, and a pack's maps
and rooms are exported from the app with the pack installed. Only what content/ lists is made, and only where a source
is found: the script says what it left as it was. Needs Pillow.
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

app, exports = Path(sys.argv[1]), Path(sys.argv[2])
root = Path(__file__).resolve().parent.parent
out = root / 'public/img'


def make(sources, name, width, quality, trim=0):
    source = next((s for s in sources if s.exists()), None)
    if not source:
        return print('left as it was:', name)
    im = Image.open(source)
    im = im.convert('RGBA' if im.mode in ('P', 'RGBA', 'LA') else 'RGB')
    if trim:  # off every side, so that a room shows without the ground around it
        im = im.crop((trim, trim, im.width - trim, im.height - trim))
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    (out / name).parent.mkdir(parents=True, exist_ok=True)
    im.save(out / name, quality=quality, method=6)


jobs = []
content = json.loads((root / 'content/maps.json').read_text())
for m in content['maps']:
    for suffix, width, quality in (('', 1200, 78), ('-s', 640, 76)):
        jobs.append(([exports / f"{m['id']}.png"], f"maps/{m['id']}{suffix}.webp", width, quality))
for r in content['rooms']:
    jobs.append(([exports / f"{r['id']}.png", app / f"src/assets/rooms/{r['id']}.webp"], f"rooms/{r['id']}.webp", 560, 80))
for file in (root / 'content/art-packs').glob('*.json'):
    if file.name == 'later.json':
        continue
    pack = json.loads(file.read_text())
    # In the app's checkout, or in its private-packs/ where the private repository of packs is cloned.
    folders = [app / 'packs' / pack['id'], app / 'private-packs' / pack['id'] / 'pictures']
    for piece in (p for g in pack['groups'] for p in g['pieces']):
        jobs.append(([art / f"{piece['id']}{n}.webp" for art in folders for n in ('', '-1')], f"pieces/{pack['id']}/{piece['id']}.webp", 150, 78))
for room in ('tavern-bar', 'kitchen'):
    jobs.append(([app / f'src/assets/rooms/{room}.webp'], f'{room}.webp', 560, 82, 60))
jobs.append(([exports / 'editor.png'], 'editor.webp', 1600, 80))
with ThreadPoolExecutor(4) as pool:
    list(pool.map(lambda job: make(*job), jobs))
