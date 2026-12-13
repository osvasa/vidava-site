#!/usr/bin/env python3
"""Makes img/share.png, the picture shown when the home page is shared (1200 x 630).

Made only from files already in the repository, with no typed text and no font file:
  - the last frame of vidava-logo-animated.gif, cropped to the mark and drawn 520 px wide;
  - the mark alone, centered in both directions on the ground #0B0B0F, RGB, no transparency.
    No wordmark and no text.

Run from the repository root:  python3 scripts/make-share-image.py     (needs Pillow)
"""
from PIL import Image, ImageChops, ImageSequence

W, H, GROUND, WIDTH = 1200, 630, (11, 11, 15), 520

# The mark: the last frame of the logo file; its ground is black, so the mark is cropped by what is not black.
gif = Image.open("vidava-logo-animated.gif")
frames = [f.convert("RGB") for f in ImageSequence.Iterator(gif)]
last = frames[-1]
box = last.convert("L").point(lambda v: 255 if v > 8 else 0).getbbox()
mark = last.crop(box)
mark = mark.resize((WIDTH, round(mark.height * WIDTH / mark.width)), Image.LANCZOS)

top = (H - mark.height) // 2
left = (W - WIDTH) // 2
canvas = Image.new("RGB", (W, H), GROUND)

# The mark sits on the ground with its black replaced by the ground (lighter of the two, per channel).
region = canvas.crop((left, top, left + WIDTH, top + mark.height))
canvas.paste(ImageChops.lighter(region, mark), (left, top))
canvas.save("img/share.png", optimize=True)
print("img/share.png", canvas.size, canvas.mode, "mark", mark.size)
