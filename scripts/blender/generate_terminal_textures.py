"""Generate high-resolution (2048x1024) crisp deck legends and rich PBR textures for transmission_terminal.glb."""

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(
    r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\term_tex"
)
FONT_SANS = r"C:\Windows\Fonts\bahnschrift.ttf"
FONT_BOLD = r"C:\Windows\Fonts\arialbd.ttf"


def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Crisp 2048x1024 deck faceplate PNG so oblique-angle labels remain razor sharp in WebGL
    w, h = 2048, 1024
    deck_albedo = Image.new("RGB", (w, h), (18, 20, 25))
    ad = ImageDraw.Draw(deck_albedo)

    # Subtle satin brushed horizontal finish
    for row in range(0, h, 2):
        d = ((row * 31) % 7) - 3
        ad.line([(0, row), (w, row)], fill=(max(12, 18 + d), max(14, 20 + d), max(19, 25 + d)))

    # Chamfered hairline brass border & instrument group brackets
    ad.rectangle([26, 26, w - 27, h - 27], outline=(186, 150, 98), width=4)
    ad.rectangle([42, 42, w - 43, h - 43], outline=(58, 62, 72), width=2)

    # Corner machined micro-fasteners
    for fx, fy in [(68, 68), (w - 69, 68), (68, h - 69), (w - 69, h - 69)]:
        ad.ellipse([fx - 9, fy - 9, fx + 9, fy + 9], fill=(154, 158, 166), outline=(88, 92, 100), width=2)

    f_hdr = load_font(FONT_SANS, 44)
    f_lbl = load_font(FONT_BOLD, 34)
    f_sub = load_font(FONT_BOLD, 30)

    # Left bay header + clear high-contrast switch labels aligned directly under (-0.61, -0.45, -0.29)
    # 1.54m width maps x in [-0.77..+0.77] -> [0..2048]
    def x_to_px(x_m: float) -> int:
        return int(((x_m + 0.77) / 1.54) * w)

    # Clean switch index ticks & high-contrast ivory labels
    for sx_m, num, txt in [(-0.61, "01", "HIRE"), (-0.45, "02", "COLLAB"), (-0.29, "03", "HELLO")]:
        px = x_to_px(sx_m)
        ad.text((px, 765), txt, font=f_lbl, fill=(242, 238, 230), anchor="mm")
        ad.text((px, 818), num, font=f_sub, fill=(196, 154, 98), anchor="mm")
        ad.line([(px - 52, 728), (px + 52, 728)], fill=(120, 104, 78), width=3)

    # Bottom-left instrument title cleanly separated on lower margin
    ad.text((96, 916), "COMMS TERMINAL // MK-IV", font=f_hdr, fill=(208, 168, 112), anchor="lm")

    # Center rotary channel calibration ring around dial (x = +0.02m)
    cx = x_to_px(0.02)
    cy = 580
    for deg in range(-60, 61, 15):
        ang = math.radians(deg - 90)
        is_major = deg in (-45, 0, 45)
        r0 = 186 if is_major else 198
        r1 = 236 if is_major else 222
        x0, y0 = cx + math.cos(ang) * r0, cy + math.sin(ang) * r0
        x1, y1 = cx + math.cos(ang) * r1, cy + math.sin(ang) * r1
        col = (220, 178, 118) if is_major else (92, 96, 106)
        ad.line([(x0, y0), (x1, y1)], fill=col, width=7 if is_major else 3)

    ad.text((cx, 916), "MODE DIAL", font=f_sub, fill=(214, 210, 200), anchor="mm")

    # Right bay button legends cleanly centered under (0.30, 0.42, 0.54, 0.66)
    for bx_m, txt in [(0.30, "MAIL"), (0.42, "COPY"), (0.54, "CARD"), (0.66, "HOME")]:
        px = x_to_px(bx_m)
        ad.text((px, 765), txt, font=f_lbl, fill=(242, 238, 230), anchor="mm")
        ad.line([(px - 44, 728), (px + 44, 728)], fill=(120, 104, 78), width=3)

    ad.text((x_to_px(0.48), 916), "DIRECT ACTIONS", font=f_sub, fill=(176, 178, 184), anchor="mm")

    # Save deck plate as PNG for lossless text crispness inside GLB
    deck_albedo.save(OUT_DIR / "terminal_deck_albedo.png", optimize=True)

    # Rich high-resolution smoked walnut grain (1024x1024)
    wsz = 1024
    walnut = Image.new("RGB", (wsz, wsz))
    wpx = walnut.load()
    for y in range(wsz):
        ny = y / wsz
        for x in range(wsz):
            nx = x / wsz
            cath = math.sin(nx * math.tau * 0.7) * 0.14 + math.sin(nx * math.tau * 1.4 + ny * 2.0) * 0.06
            ring = math.sin((ny * 18.0 + cath) * math.pi)
            streak = math.sin(ny * 260.0 + math.sin(nx * math.tau * 2.0) * 0.9)
            t = max(0.0, min(1.0, 0.54 + 0.20 * ring + 0.14 * streak))
            wpx[x, y] = (int(34 + t * 32), int(21 + t * 20), int(14 + t * 13))
    walnut.save(OUT_DIR / "walnut_fine.jpg", quality=92, optimize=True)

    # Subtle satin anodized aluminum chassis map
    csz = 256
    grain = Image.new("RGB", (csz, csz), (22, 24, 29))
    gpx = grain.load()
    for y in range(csz):
        for x in range(csz):
            n = ((x * 29 + y * 83 + (x ^ y) * 11) % 9) - 4
            v = 22 + n // 2
            gpx[x, y] = (v, v + 2, v + 5)
    grain.save(OUT_DIR / "chassis_albedo.jpg", quality=92, optimize=True)

    print(f"Generated high-res terminal textures in {OUT_DIR}")


if __name__ == "__main__":
    main()
