"""Rebuild img/paper.webp, the page texture, from img/paper-source.jpg.

    python tools/make-paper.py [darkening]

`darkening` is the only dial, as a fraction: how much the texture dims the
cream on average. 0.04 is what ships. Raise it for a more creased sheet, but
it is a real cost, because multiply can only ever darken the brand colour.
Everything else in here exists to spend that budget well.

Needs Pillow. After running it, bump CACHE in sw.js.
"""

import os
import sys
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(HERE, "img", "paper-source.jpg")
DST = os.path.join(HERE, "img", "paper.webp")

W, H = 1080, 1920
DARKENING = float(sys.argv[1]) if len(sys.argv) > 1 else 0.04

im = Image.open(SRC).convert("L").resize((W, H), Image.LANCZOS)

# Desaturated above, because the texture must not fight the cream's hue. The
# cream carries the colour; this only carries the light.

# Flatten the page-scale gradient. The sheet was photographed lit unevenly and
# its bottom third came out darker, which a viewport-fixed layer turns into a
# permanently dingy strip under the nav bar. The radius has to stay this wide,
# about a third of the image: narrow it and it strips the crumple's own light
# and shade too, leaving the creases as sharp grey streaks that read as smudges
# rather than folds. That was tried and it looked worse than no photo at all.
flat = [a - b for a, b in zip(im.getdata(),
        im.filter(ImageFilter.GaussianBlur(260 * (W / 720.0))).getdata())]

# Clip the top quartile to pure white. Under multiply anything brighter than
# white does nothing, so every value up there is budget spent on nothing.
srt = sorted(flat)
floor = srt[int(len(srt) * 0.004)]        # deepest crease
white = srt[int(len(srt) * 0.75)]         # everything above this is pure white
shade = [1.0 - max(0.0, min(1.0, (v - floor) / (white - floor))) for v in flat]

# Scale so the mean lands exactly on the requested darkening, whatever the
# photograph happened to contain.
depth = DARKENING / (sum(shade) / len(shade))
px = [max(0, min(255, int(round(255 * (1 - depth * s))))) for s in shade]

out = Image.new("L", (W, H))
out.putdata(px)
out.save(DST, "WEBP", quality=80, method=6)

mean = sum(px) / len(px)
fifth = W * H // 5
top = sum(px[:fifth]) / fifth
bottom = sum(px[-fifth:]) / fifth
print("%s  %dx%d  %d KB" % (os.path.relpath(DST, HERE), W, H, os.path.getsize(DST) // 1024))
print("mean darkening %.2f%%   deepest crease %d/255" % ((1 - mean / 255) * 100, min(px)))
print("top vs bottom fifth: %.1f vs %.1f (gap %.1f, want under about 3)"
      % (top, bottom, top - bottom))
