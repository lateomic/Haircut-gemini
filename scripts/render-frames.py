#!/usr/bin/env python3
"""Studio frames for the Gemini scroll hero. Pure #000 background."""

import math
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
FRAMES = os.path.join(ROOT, "shopify-theme", "assets", "frames")
IMAGES = os.path.join(ROOT, "shopify-theme", "assets", "images")

W, H = 1440, 810
FONT_MED = "/usr/share/fonts/truetype/macos/Inter-Medium.ttf"
FONT_SEMI = "/usr/share/fonts/truetype/macos/Inter-SemiBold.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"

COPPER = (200, 121, 65)
COPPER_HOT = (255, 120, 40)
COPPER_DEEP = (122, 62, 28)
SILVER = (226, 222, 214)
SILVER_DIM = (168, 164, 156)
INK = (18, 18, 20)


def font(path, size):
    return ImageFont.truetype(path, size)


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def mix(c1, c2, t):
    return tuple(int(lerp(a, b, t)) for a, b in zip(c1, c2))


def vgradient(size, top, bottom):
    w, h = size
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        c = mix(top, bottom, t)
        for x in range(w):
            px[x, y] = c
    return img


def tracked(draw, text, xy, fnt, fill, tracking):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + tracking
    return x


def capsule_mask(size, box, radius):
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius=radius, fill=255)
    return mask


def draw_tool(kind="gemini"):
    """Return an RGBA sprite of one instrument, origin at the top-left."""
    tall = kind == "gemini"
    sw, sh = (760, 1680) if tall else (760, 1180)
    img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    cx = sw // 2
    body_w = 292 if tall else 268
    body_top = 210 if tall else 150
    body_bot = 1240 if tall else 980
    radius = body_w // 2
    box = (cx - body_w // 2, body_top, cx + body_w // 2, body_bot)

    # Soft ground shadow for the standing tool.
    if tall:
        shadow = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow)
        sd.ellipse((cx - 210, body_bot + 70, cx + 210, body_bot + 150), fill=(0, 0, 0, 150))
        shadow = shadow.filter(ImageFilter.GaussianBlur(18))
        img.alpha_composite(shadow)

    # Dock
    if tall:
        dock = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        dd = ImageDraw.Draw(dock)
        dd.rounded_rectangle((cx - 210, body_bot - 30, cx + 210, body_bot + 150), radius=70, fill=(16, 14, 13, 255))
        dd.rounded_rectangle((cx - 176, body_bot - 8, cx + 176, body_bot + 108), radius=54, fill=(28, 18, 12, 255))
        glow = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse((cx - 130, body_bot + 10, cx + 130, body_bot + 90), fill=(255, 90, 0, 90))
        glow = glow.filter(ImageFilter.GaussianBlur(16))
        dock.alpha_composite(glow)
        dd.arc((cx - 168, body_bot + 18, cx + 168, body_bot + 96), 200, 340, fill=COPPER, width=3)
        img.alpha_composite(dock)

    # Body gradient inside a capsule.
    grad = vgradient((sw, sh), (72, 68, 64), (32, 32, 34)).convert("RGBA")
    mask = capsule_mask((sw, sh), box, radius)
    body = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    body.paste(grad, (0, 0))
    body.putalpha(mask)
    # Left rim light
    rim = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    rd = ImageDraw.Draw(rim)
    rd.rounded_rectangle((box[0] + 10, box[1] + 30, box[0] + 28, box[3] - 80), radius=8, fill=(255, 236, 214, 28))
    rim.putalpha(Image.eval(rim.getchannel("A"), lambda a: a))
    body.alpha_composite(rim)
    img.alpha_composite(body)
    draw = ImageDraw.Draw(img)

    # Blade
    blade_top = body_top - 78
    draw.rounded_rectangle((cx - 168, blade_top, cx + 168, body_top + 36), radius=10, fill=(32, 32, 34, 255))
    draw.rectangle((cx - 150, blade_top + 8, cx + 150, blade_top + 22), fill=(70, 68, 66, 255))
    tooth_y = blade_top - 16
    for i in range(-11, 12):
        tx = cx + i * 12
        draw.rectangle((tx, tooth_y, tx + 6, blade_top + 6), fill=(58, 56, 54, 255))
    draw.rectangle((cx - 120, body_top - 8, cx + 120, body_top + 18), fill=(24, 24, 26, 255))

    # GEMINI
    f_gem = font(FONT_SEMI, 28)
    label = "GEMINI" if tall else "GEMINI ONE"
    tw = draw.textlength(label, font=f_gem)
    tracked(draw, label, (cx - tw / 2 - (len(label) - 1) * 1.2, body_top + 48), f_gem, SILVER_DIM, 2.4)

    # Window
    win = (cx - 118, body_top + 108, cx + 118, body_top + 490)
    draw.rounded_rectangle((win[0] - 10, win[1] - 10, win[2] + 10, win[3] + 10), radius=78, fill=COPPER + (255,))
    draw.rounded_rectangle(win, radius=70, fill=(12, 11, 11, 255))
    # Inner silver plate
    plate = (win[0] + 16, win[1] + 28, win[2] - 16, win[1] + 214)
    draw.rounded_rectangle(plate, radius=8, fill=SILVER + (255,))
    # Diagonal vents on the plate
    vents = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vents)
    for i in range(-8, 10):
        x = plate[0] + 20 + i * 16
        vd.line((x, plate[1] + 8, x + 46, plate[1] + 62), fill=(24, 24, 26, 230), width=7)
    vmask = Image.new("L", (sw, sh), 0)
    ImageDraw.Draw(vmask).rounded_rectangle((plate[0], plate[1], plate[2], plate[1] + 70), radius=6, fill=255)
    vents.putalpha(vmask)
    img.alpha_composite(vents)
    draw = ImageDraw.Draw(img)
    f_hc = font(FONT_BOLD, 28)
    word = "HAIRCUT"
    # manual tracking, centered
    tracking = 3
    widths = [draw.textlength(ch, font=f_hc) for ch in word]
    total = sum(widths) + tracking * (len(word) - 1)
    x = cx - total / 2
    y = plate[1] + 92
    for ch, cw in zip(word, widths):
        draw.text((x, y), ch, font=f_hc, fill=(20, 20, 22, 255))
        x += cw + tracking

    # Copper coil
    coil = (win[0] + 28, win[3] - 148, win[2] - 28, win[3] - 28)
    draw.rounded_rectangle(coil, radius=18, fill=(92, 44, 18, 255))
    for i in range(7):
        yy = coil[1] + 14 + i * 15
        shade = COPPER_HOT if i % 2 == 0 else COPPER
        draw.arc((coil[0] + 8, yy, coil[2] - 8, yy + 22), 200, 340, fill=shade + (255,), width=4)
    draw.rectangle((coil[0] + 18, coil[1] + 36, coil[2] - 18, coil[1] + 48), fill=(255, 176, 90, 180))

    # Power button
    br = 46
    by = body_top + 560
    glow = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((cx - br - 18, by - br - 18, cx + br + 18, by + br + 18), fill=(255, 90, 0, 70))
    glow = glow.filter(ImageFilter.GaussianBlur(10))
    img.alpha_composite(glow)
    draw = ImageDraw.Draw(img)
    draw.ellipse((cx - br, by - br, cx + br, by + br), fill=(24, 22, 22, 255), outline=COPPER, width=4)
    draw.arc((cx - 16, by - 18, cx + 16, by + 14), 200, 520, fill=SILVER + (255,), width=3)
    draw.line((cx, by - 16, cx, by - 2), fill=SILVER + (255,), width=3)

    f_small = font(FONT_MED, 18)
    small = "HAIRCUT"
    swid = sum(draw.textlength(ch, font=f_small) for ch in small) + 2 * (len(small) - 1)
    tracked(draw, small, (cx - swid / 2, by + 70), f_small, (150, 142, 132, 255), 2)

    # CLASSIC lever — viewer left, as in the macro frames.
    lever = (box[0] - 54, body_top + 250, box[0] + 8, body_top + 390)
    draw.rounded_rectangle(lever, radius=16, fill=(20, 18, 18, 255), outline=COPPER, width=3)
    f_lev = font(FONT_SEMI, 16)
    # Vertical CLASSIC
    letters = "CLASSIC"
    ly = lever[1] + 18
    for ch in letters:
        cw = draw.textlength(ch, font=f_lev)
        draw.text((lever[0] + (lever[2] - lever[0] - cw) / 2, ly), ch, font=f_lev, fill=COPPER + (255,))
        ly += 18

    return img


def plate_from_sprite(sprite):
    pad = 900
    plate = Image.new("RGB", (sprite.width + pad * 2, sprite.height + pad * 2), (0, 0, 0))
    plate.paste(sprite, (pad, pad), sprite)
    return plate, pad


def render_view(plate, pad, sprite, t, size=(W, H)):
    ow, oh = size
    s = smooth(t)
    # Ease the zoom so the macro arrives cleanly, with a slight lateral drift.
    zoom = lerp(0.46, 2.05, s ** 1.08)
    # Window center: body_top 210 + (108+490)/2 = 509
    window_y = pad + 509
    anchor_x = pad + sprite.width / 2 + lerp(18, 0, s)
    anchor_y = lerp(pad + sprite.height * 0.47, window_y, s ** 0.9)
    crop_w = ow / zoom
    crop_h = oh / zoom
    left = anchor_x - crop_w / 2
    top = anchor_y - crop_h / 2
    angle = lerp(3.2, 0.0, s)
    if abs(angle) > 0.05:
        rotated = plate.rotate(angle, resample=Image.Resampling.BICUBIC, center=(anchor_x, anchor_y), fillcolor=(0, 0, 0))
    else:
        rotated = plate
    crop = rotated.crop((left, top, left + crop_w, top + crop_h))
    return crop.resize((ow, oh), Image.Resampling.LANCZOS)


def save_logo():
    img = Image.new("RGB", (1400, 1400), (0, 0, 0))
    draw = ImageDraw.Draw(img)
    # Geometric HC monogram: black faces, copper rim.
    def outlined_round(box, radius, rim=10):
        draw.rounded_rectangle(box, radius=radius, fill=COPPER)
        inner = (box[0] + rim, box[1] + rim, box[2] - rim, box[3] - rim)
        draw.rounded_rectangle(inner, radius=max(4, radius - rim), fill=(8, 8, 8))

    # H left stem, right stem, bar — shifted left so the C can wrap
    outlined_round((430, 280, 530, 860), 18, 8)
    outlined_round((690, 280, 790, 860), 18, 8)
    outlined_round((500, 520, 730, 620), 16, 8)
    # C
    draw.arc((560, 250, 1040, 900), start=300, end=60, fill=COPPER, width=34)
    draw.arc((590, 286, 1000, 864), start=305, end=55, fill=(8, 8, 8), width=18)
    f = font(FONT_SEMI, 78)
    word = "HAIRCUT"
    tracking = 18
    widths = [draw.textlength(ch, font=f) for ch in word]
    total = sum(widths) + tracking * (len(word) - 1)
    x = (1400 - total) / 2
    y = 980
    for ch, cw in zip(word, widths):
        # copper fill with a darker core for a soft metallic read
        draw.text((x, y), ch, font=f, fill=COPPER)
        x += cw + tracking
    img.save(os.path.join(IMAGES, "logo-haircut.jpg"), quality=92)


def save_duo(sprite, one):
    img = Image.new("RGB", (1600, 2000), (0, 0, 0))
    # Studio floor wash — stays near black so it sits in the page.
    floor = Image.new("RGB", (1600, 2000), (0, 0, 0))
    fd = ImageDraw.Draw(floor)
    fd.ellipse((80, 980, 1520, 1760), fill=(18, 14, 12))
    floor = floor.filter(ImageFilter.GaussianBlur(40))
    img.paste(floor, (0, 0))
    standing = sprite.resize((int(sprite.width * 0.86), int(sprite.height * 0.86)), Image.Resampling.LANCZOS)
    img.paste(standing, (470, 40), standing)
    small = one.resize((int(one.width * 0.48), int(one.height * 0.48)), Image.Resampling.LANCZOS)
    img.paste(small, (160, 1120), small)
    img.save(os.path.join(IMAGES, "gemini-duo.jpg"), quality=92)


def save_motor(plate, pad, sprite):
    # Tight frontal macro of the opened motor: plate, engraving, coil.
    view = render_view(plate, pad, sprite, 0.92, size=(1400, 1750))
    view.save(os.path.join(IMAGES, "moteur-demonte.jpg"), quality=92)


def main():
    os.makedirs(FRAMES, exist_ok=True)
    os.makedirs(IMAGES, exist_ok=True)
    sprite = draw_tool("gemini")
    one = draw_tool("one")
    plate, pad = plate_from_sprite(sprite)
    count = 121
    for i in range(count):
        t = i / (count - 1)
        frame = render_view(plate, pad, sprite, t)
        path = os.path.join(FRAMES, f"frame_{i + 1:03d}.webp")
        frame.save(path, "WEBP", quality=82, method=4)
        if i in (0, 54, 102, 120) or i % 30 == 0:
            print(path, frame.size)
    frame1 = Image.open(os.path.join(FRAMES, "frame_001.webp")).convert("RGB")
    frame1.save(os.path.join(IMAGES, "hero-poster.png"))
    save_logo()
    save_duo(sprite, one)
    save_motor(plate, pad, sprite)
    print("done", count)


if __name__ == "__main__":
    main()
