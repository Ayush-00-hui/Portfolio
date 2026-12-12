"""Generate compact procedural PBR & legend textures for builders_desk.glb."""

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(
    r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\desk_tex"
)


def make_walnut_textures() -> None:
    size = 512
    albedo = Image.new("RGB", (size, size))
    rough = Image.new("L", (size, size))
    apx = albedo.load()
    rpx = rough.load()

    # Smoked dark walnut: organic cathedral grain streaks along planks (no artificial regular ripples)
    for y in range(size):
        ny = y / size
        plank = int(ny * 4.0)
        plank_offset = (plank * 37.3 + 4.1) % 19.0
        seam_dist = min((ny * 4.0) % 1.0, 1.0 - (ny * 4.0) % 1.0)
        seam_factor = max(0.72, min(1.0, seam_dist * 48.0))
        for x in range(size):
            nx = x / size
            cathedral = (
                math.sin(nx * math.tau * 0.5 + plank_offset) * 0.18
                + math.sin(nx * math.tau * 1.0 + ny * 1.4 + plank_offset * 1.3) * 0.08
            )
            ring = math.sin((ny * 16.0 + cathedral + plank_offset) * math.pi)
            streak = math.sin(ny * 220.0 + math.sin(nx * math.tau * 2.0 + plank_offset) * 0.9)
            pore = 1.0 if ((x * 73 + y * 139) % 67) > 2 else 0.78

            grain = 0.54 + 0.16 * ring + 0.16 * streak
            t = max(0.0, min(1.0, grain * seam_factor * pore))
            # Smoked dark walnut tonal range (#1f140e .. #3a2518)
            r = int(31 + t * 29)
            g = int(20 + t * 18)
            b = int(14 + t * 12)
            apx[x, y] = (r, g, b)

            rv = int(108 + (1.0 - t) * 48)
            rpx[x, y] = max(86, min(168, rv))

    albedo.save(OUT_DIR / "walnut_albedo.jpg", quality=88, optimize=True)
    rough.save(OUT_DIR / "walnut_rough.jpg", quality=85, optimize=True)


def make_wool_mat_texture() -> None:
    size = 256
    im = Image.new("RGB", (size, size))
    px = im.load()
    for y in range(size):
        for x in range(size):
            weave = ((x + y) % 3 == 0) ^ ((x - y) % 5 == 0)
            n = ((x * 31 + y * 97) % 17) - 8
            base = 22 + (3 if weave else -2) + n // 3
            px[x, y] = (base, base + 2, base + 5)
    im.save(OUT_DIR / "wool_mat.jpg", quality=85, optimize=True)


def make_coffee_texture() -> None:
    size = 256
    im = Image.new("RGB", (size, size))
    px = im.load()
    c = size * 0.5
    for y in range(size):
        for x in range(size):
            dx = (x - c) / c
            dy = (y - c) / c
            rad = math.hypot(dx, dy)
            swirl = math.sin(math.atan2(dy, dx) * 3.0 + rad * 7.0) * 0.05
            r_eff = rad + swirl
            crema = max(0.0, min(1.0, (r_eff - 0.52) * 2.6)) * max(0.0, 1.0 - max(0.0, r_eff - 0.92) * 8.0)
            # Deep espresso center (#120905) fading to warm crema edge (#683e22)
            r = int(18 + crema * 86)
            g = int(9 + crema * 52)
            b = int(5 + crema * 28)
            px[x, y] = (r, g, b)
    im.save(OUT_DIR / "coffee_crema.jpg", quality=88, optimize=True)


def make_keycap_atlas() -> None:
    # 5 rows x 14 columns mapped directly by cell index (u in [c/14..(c+1)/14], v in [r/5..(r+1)/5])
    # Top row (r=0) -> top of image, Bottom row (r=4) -> bottom of image
    w, h = 1024, 384
    im = Image.new("RGB", (w, h), (30, 33, 38))
    draw = ImageDraw.Draw(im)

    try:
        font = ImageFont.truetype("arialbd.ttf", 18)
    except OSError:
        try:
            font = ImageFont.load_default(size=18)
        except TypeError:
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
            is_alpha = (1 <= r <= 3 and 1 <= c <= 10) or (r == 0 and 1 <= c <= 12)
            if is_accent:
                bg = (181, 155, 117)  # Restrained champagne bronze
                fg = (18, 18, 22)
            elif is_alpha:
                bg = (224, 221, 213)  # Warm ivory keycap
                fg = (32, 34, 38)
            else:
                bg = (32, 35, 41)     # Deep charcoal modifier
                fg = (182, 186, 194)

            draw.rectangle([x0, y0, x1, y1], fill=bg)
            # Subtle inner dish bevel border
            draw.rectangle([x0 + 4, y0 + 4, x1 - 4, y1 - 4], outline=(0, 0, 0) if not is_alpha else (196, 192, 184), width=1)

            lbl = rows_labels[r][c]
            if r == 4 and 3 <= c <= 8:
                if c == 5:
                    draw.line([(x0 + 18, (y0 + y1) // 2), (x1 + 20, (y0 + y1) // 2)], fill=(110, 114, 122), width=2)
                continue
            if r == 2 and c == 13:
                continue

            tx = x0 + 10
            ty = y0 + 10
            draw.text((tx, ty), lbl, fill=fg, font=font)

    im.save(OUT_DIR / "keycap_atlas.png", optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    make_walnut_textures()
    make_wool_mat_texture()
    make_coffee_texture()
    make_keycap_atlas()
    for p in sorted(OUT_DIR.iterdir()):
        print(f"Texture {p.name}: {p.stat().st_size} bytes")


if __name__ == "__main__":
    main()
