"""Generate procedural PBR textures for the futuristic Midnight Studio Builder's Desk."""

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(
    r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\desk_tex"
)


def make_obsidian_carbon_textures() -> None:
    size = 1024
    y_idx, x_idx = np.mgrid[0:size, 0:size]
    ny = y_idx / float(size)
    nx = x_idx / float(size)

    # Diagonal 2x2 twill technical carbon weave + brushed obsidian graphite micro-anodizing
    cell = 12
    u = np.floor(x_idx / cell).astype(np.int32)
    v = np.floor(y_idx / cell).astype(np.int32)
    twill = ((u + v) % 4) < 2
    strand_x = np.sin((x_idx % cell) / cell * math.pi)
    strand_y = np.sin((y_idx % cell) / cell * math.pi)
    weave = np.where(twill, strand_x * 0.65 + 0.35, strand_y * 0.45 + 0.25)

    # Subtle architectural seam lines across deep graphite slate (#0b0d12 .. #171a22)
    seam = np.where((np.abs(ny - 0.5) < 0.0025) | (np.abs(nx - 0.5) < 0.0020), 0.55, 1.0)
    micro = (np.mod(x_idx * 47 + y_idx * 101, 29) - 14.0) * 0.08
    val = np.clip((11.0 + weave * 11.0 + micro) * seam, 6, 30)

    r = val.astype(np.uint8)
    g = np.clip(val * 1.05 + 1.0, 0, 255).astype(np.uint8)
    b = np.clip(val * 1.18 + 3.0, 0, 255).astype(np.uint8)
    albedo = Image.fromarray(np.stack([r, g, b], axis=-1), mode="RGB")

    # Satin anodized clearcoat variation (~0.24..0.46)
    rv = np.clip((98.0 - weave * 34.0), 56, 128).astype(np.uint8)
    rough = Image.fromarray(rv, mode="L")

    albedo.save(OUT_DIR / "walnut_albedo.jpg", quality=92, optimize=True)
    rough.save(OUT_DIR / "walnut_rough.jpg", quality=88, optimize=True)


def make_leather_mat_texture() -> None:
    size = 512
    y_idx, x_idx = np.mgrid[0:size, 0:size]
    weave = np.sin(x_idx * 0.52) * np.cos(y_idx * 0.52) * 2.5
    grain_n = np.mod(x_idx * 37 + y_idx * 89 + (x_idx ^ y_idx) * 13, 19) - 9.0
    base = np.clip(15.0 + weave + grain_n * 0.24, 9, 26)
    rgb = np.stack([base, base + 1.5, base + 4.0], axis=-1).astype(np.uint8)
    im = Image.fromarray(rgb, mode="RGB")

    # Crisp bronze/slate futuristic hex-corner & perimeter stitch framing
    draw = ImageDraw.Draw(im)
    m = 10
    stitch_col = (181, 155, 117)
    for x in range(m, size - m, 14):
        draw.line([(x, m), (x + 8, m)], fill=stitch_col, width=2)
        draw.line([(x, size - m), (x + 8, size - m)], fill=stitch_col, width=2)
    for y in range(m, size - m, 14):
        draw.line([(m, y), (m, y + 8)], fill=stitch_col, width=2)
        draw.line([(size - m, y), (size - m, y + 8)], fill=stitch_col, width=2)

    im.save(OUT_DIR / "wool_mat.jpg", quality=90, optimize=True)


def make_coffee_texture() -> None:
    size = 256
    y_idx, x_idx = np.mgrid[0:size, 0:size]
    c = size * 0.5
    dx = (x_idx - c) / c
    dy = (y_idx - c) / c
    rad = np.hypot(dx, dy)
    ang = np.arctan2(dy, dx)
    swirl = np.sin(ang * 3.0 + rad * 7.5) * 0.045
    r_eff = rad + swirl
    crema = np.clip((r_eff - 0.50) * 2.5, 0.0, 1.0) * np.clip(1.0 - np.maximum(0.0, r_eff - 0.90) * 7.0, 0.0, 1.0)
    rosetta = np.exp(-((dx * 2.2) ** 2 + (dy * 1.9 + np.abs(dx) * 0.35 - 0.10) ** 2) * 5.2) * 0.85
    rosetta_rib = rosetta * (0.65 + 0.35 * np.sin(dy * 24.0))

    r = np.clip(22.0 + crema * 96.0 + rosetta_rib * 165.0, 0, 255).astype(np.uint8)
    g = np.clip(12.0 + crema * 58.0 + rosetta_rib * 135.0, 0, 255).astype(np.uint8)
    b = np.clip(7.0 + crema * 30.0 + rosetta_rib * 95.0, 0, 255).astype(np.uint8)
    im = Image.fromarray(np.stack([r, g, b], axis=-1), mode="RGB")
    im.save(OUT_DIR / "coffee_crema.jpg", quality=90, optimize=True)


def make_keycap_atlas() -> None:
    w, h = 1024, 384
    im = Image.new("RGB", (w, h), (16, 19, 24))
    draw = ImageDraw.Draw(im)

    try:
        font = ImageFont.truetype("arialbd.ttf", 19)
    except OSError:
        font = ImageFont.load_default()
    rows_labels = [
        ["ESC", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "BKSP"],
        ["TAB", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]", "\\"],
        ["CAPS", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", "ENTER", "ENTER"],
        ["SHFT", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", "SHFT", "UP", "DEL"],
        ["CTRL", "FN", "ALT", "SPACE", "SPACE", "SPACE", "SPACE", "SPACE", "SPACE", "ALT", "LFT", "DN", "RGT", "MENU"],
    ]

    cw = w / 14.0
    ch = h / 5.0
    for r in range(5):
        for c in range(14):
            x0, y0 = int(c * cw), int(r * ch)
            x1, y1 = int((c + 1) * cw), int((r + 1) * ch)

            is_accent = (r == 0 and c == 0) or (r == 2 and c in (12, 13))
            is_wasd = (r == 1 and c == 2) or (r == 2 and c in (1, 2, 3))
            is_alpha = (1 <= r <= 3 and 1 <= c <= 10) or (r == 0 and 1 <= c <= 12)
            if is_accent:
                bg = (188, 155, 108)  # Champagne bronze accent caps
                fg = (14, 16, 20)
            elif is_wasd:
                bg = (28, 62, 52)     # Tactile WASD emerald gaming keys!
                fg = (96, 242, 162)
            elif is_alpha:
                bg = (34, 38, 46)     # Stealth gunmetal obsidian alpha caps
                fg = (232, 234, 240)
            else:
                bg = (20, 23, 29)     # Ultra-dark charcoal modifiers
                fg = (176, 184, 198)

            draw.rectangle([x0, y0, x1, y1], fill=bg)
            draw.rectangle([x0 + 4, y0 + 4, x1 - 4, y1 - 4], outline=(62, 68, 80) if not is_wasd else (74, 222, 128), width=1)

            lbl = rows_labels[r][c]
            if r == 4 and 3 <= c <= 8:
                if c == 5:
                    draw.line([(x0 + 18, (y0 + y1) // 2), (x1 + 20, (y0 + y1) // 2)], fill=(74, 222, 128), width=3)
                continue
            if r == 2 and c == 13:
                continue

            draw.text((x0 + 10, y0 + 10), lbl, fill=fg, font=font)

    im.save(OUT_DIR / "keycap_atlas.png", optimize=True)


def make_notebook_spread() -> None:
    w, h = 1024, 768
    im = Image.new("RGB", (w, h), (222, 217, 206))
    draw = ImageDraw.Draw(im)

    try:
        font_hdr = ImageFont.truetype("consolab.ttf", 22)
        font_sm = ImageFont.truetype("consola.ttf", 16)
    except OSError:
        font_hdr = ImageFont.load_default()
        font_sm = ImageFont.load_default()

    for dx in range(-18, 19):
        shade = int(222 - (18 - abs(dx)) * 3.8)
        draw.line([(w // 2 + dx, 0), (w // 2 + dx, h)], fill=(shade, shade - 5, shade - 12), width=1)
    draw.line([(w // 2, 0), (w // 2, h)], fill=(80, 75, 68), width=3)

    for gx in range(36, w - 24, 24):
        if abs(gx - w // 2) < 22:
            continue
        for gy in range(42, h - 30, 24):
            draw.ellipse([gx - 1, gy - 1, gx + 1, gy + 1], fill=(172, 166, 154))

    ink = (28, 32, 38)
    muted = (86, 84, 78)
    bronze = (148, 114, 70)
    emerald = (38, 128, 76)

    draw.text((48, 44), "01 // TERRITORY LOOP", fill=ink, font=font_hdr)
    draw.line([(48, 76), (450, 76)], fill=bronze, width=2)
    poly = [(95, 290), (145, 165), (275, 140), (390, 225), (345, 365), (175, 385)]
    draw.polygon(poly, outline=emerald, width=4)
    for px, py in poly:
        draw.ellipse([px - 6, py - 6, px + 6, py + 6], fill=ink)
    draw.text((52, 435), "KALMAN_V2 + ST_CONTAINS", fill=muted, font=font_sm)
    draw.text((52, 465), "AREA_THRESHOLD >= 120m^2", fill=muted, font=font_sm)
    draw.text((52, 515), "POSTGIS :: POLYGON CLAIMED", fill=emerald, font=font_sm)

    rx = w // 2 + 44
    draw.text((rx, 44), "02 // ULPIN & GAME ENGINE", fill=ink, font=font_hdr)
    draw.line([(rx, 76), (w - 48, 76)], fill=bronze, width=2)
    for lv in range(3):
        oy = 155 + lv * 66
        pts = [(rx + 185, oy), (rx + 335, oy + 44), (rx + 185, oy + 88), (rx + 35, oy + 44)]
        draw.polygon(pts, outline=bronze if lv == 1 else ink, width=3)
    draw.rounded_rectangle([rx + 45, 515, rx + 260, 665], radius=24, outline=ink, width=4)
    draw.rounded_rectangle([rx + 72, 542, rx + 233, 638], radius=14, fill=(24, 28, 34))
    draw.ellipse([rx + 106, 570, rx + 130, 594], fill=(74, 222, 128))
    draw.ellipse([rx + 175, 570, rx + 199, 594], fill=(74, 222, 128))

    im.save(OUT_DIR / "notebook_spread.png", optimize=True)


def make_pc_grille_texture() -> None:
    size = 512
    im = Image.new("RGB", (size, size), (42, 46, 56))
    draw = ImageDraw.Draw(im)
    step = 18
    for y in range(12, size - 12, step):
        offset = (step // 2) if ((y // step) % 2 == 1) else 0
        for x in range(12 + offset, size - 12, step):
            draw.ellipse([x - 5, y - 5, x + 5, y + 5], fill=(7, 8, 12))
            draw.arc([x - 5, y - 5, x + 5, y + 5], start=210, end=330, fill=(76, 82, 96), width=1)
    im.save(OUT_DIR / "pc_grille.png", optimize=True)


def make_game_switch_face() -> None:
    w, h = 512, 256
    im = Image.new("RGB", (w, h), (16, 19, 25))
    d = ImageDraw.Draw(im)
    try:
        f_hdr = ImageFont.truetype("consolab.ttf", 28)
        f_sub = ImageFont.truetype("consola.ttf", 20)
    except OSError:
        f_hdr = ImageFont.load_default()
        f_sub = ImageFont.load_default()
    d.rectangle([10, 10, w - 11, h - 11], outline=(181, 155, 117), width=3)
    d.text((w // 2, 54), "ARCADE // PLAY MODE", font=f_hdr, fill=(74, 222, 128), anchor="mm")
    d.text((w // 2, 196), "CLICK TO TOGGLE BOT", font=f_sub, fill=(214, 212, 206), anchor="mm")
    im.save(OUT_DIR / "game_switch_face.png", optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    make_obsidian_carbon_textures()
    make_leather_mat_texture()
    make_coffee_texture()
    make_keycap_atlas()
    make_notebook_spread()
    make_pc_grille_texture()
    make_game_switch_face()
    for p in sorted(OUT_DIR.iterdir()):
        print(f"Texture {p.name}: {p.stat().st_size} bytes")


if __name__ == "__main__":
    main()
