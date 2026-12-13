#!/usr/bin/env python3
"""Makes vidava-header-email.png, the header of every VIDAVA email as one picture (spec 07 section 14.17 in the wallet repo).

Made only from the two pictures already in the repository, with no typed text and no font file:
  - vidava-mark-email.png, the six bars, displayed 56 by 22;
  - vidava-wordmark-white.png, the word, displayed 93 by 18, 9 pixels after the mark, same vertical middle.
They sit on a solid ground of #0B0B0F with 12 pixels of ground left and right and 6 above and below:
displayed 182 by 34, exported at 3 times (546 by 102), corners rounded at 8 displayed pixels (24 exported),
transparent outside the corners.

Run from the repository root:  python3 scripts/make-header-email-image.py     (needs Pillow)
"""
from PIL import Image, ImageDraw

S = 3
GROUND = (11, 11, 15, 255)
PAD_X, PAD_Y, GAP = 12, 6, 9
MARK_W, MARK_H, WORD_W, WORD_H = 56, 22, 93, 18
W = PAD_X + MARK_W + GAP + WORD_W + PAD_X   # 182
H = PAD_Y + MARK_H + PAD_Y                  # 34
RADIUS = 8

mark = Image.open("vidava-mark-email.png").convert("RGBA").resize((MARK_W * S, MARK_H * S), Image.LANCZOS)
word = Image.open("vidava-wordmark-white.png").convert("RGBA").resize((WORD_W * S, WORD_H * S), Image.LANCZOS)

canvas = Image.new("RGBA", (W * S, H * S), GROUND)
canvas.alpha_composite(mark, (PAD_X * S, PAD_Y * S))
canvas.alpha_composite(word, ((PAD_X + MARK_W + GAP) * S, (H * S - word.height) // 2))

# Rounded corners, drawn 4 times larger and reduced so the edge is smooth; outside the corners it is transparent.
Q = 4
mask = Image.new("L", (W * S * Q, H * S * Q), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, W * S * Q - 1, H * S * Q - 1), radius=RADIUS * S * Q, fill=255)
mask = mask.resize((W * S, H * S), Image.LANCZOS)
canvas.putalpha(mask)
canvas.save("vidava-header-email.png", optimize=True)
print("vidava-header-email.png", canvas.size, canvas.mode)
