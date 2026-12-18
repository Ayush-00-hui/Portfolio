"""Generate procedural PBR materials and engraved typographic plates for The Achievement Vault."""

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(
    r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch\vault_tex"
)

FONT_SANS = r"C:\Windows\Fonts\bahnschrift.ttf"
FONT_BOLD = r"C:\Windows\Fonts\arialbd.ttf"


def load_font(path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def make_brushed_metal_maps() -> None:
    size = 512
    silver_r = Image.new("L", (size, size))
    bronze_r = Image.new("L", (size, size))
    metal_b = Image.new("L", (size, size))
    sr_px = silver_r.load()
    br_px = bronze_r.load()
    mb_px = metal_b.load()

    for y in range(size):
        row_seed = math.sin(y * 1.37) * 0.45 + math.sin(y * 4.91) * 0.30 + math.sin(y * 13.7) * 0.25
        for x in range(size):
            fine = ((x * 29 + y * 137) % 31) / 31.0
            wave = math.sin(x * 0.045 + y * 2.15) * 0.5 + 0.5
            streak = 0.5 + 0.34 * row_seed + 0.16 * (wave - 0.5) + 0.08 * (fine - 0.5)
            streak = max(0.0, min(1.0, streak))
            sr_px[x, y] = int(52 + streak * 54)   # ~0.20..0.41 roughness for brushed silver
            br_px[x, y] = int(68 + streak * 64)   # ~0.27..0.52 roughness for antique bronze
            mb_px[x, y] = int(112 + streak * 32)  # crisp fine anisotropic micro-groove

    silver_r.save(OUT_DIR / "brushed_silver_rough.jpg", quality=88, optimize=True)
    bronze_r.save(OUT_DIR / "brushed_bronze_rough.jpg", quality=88, optimize=True)
    metal_b.save(OUT_DIR / "brushed_bump.jpg", quality=88, optimize=True)


def make_basalt_obsidian_maps() -> None:
    size = 512
    albedo = Image.new("RGB", (size, size))
    rough = Image.new("L", (size, size))
    apx = albedo.load()
    rpx = rough.load()

    for y in range(size):
        ny = y / size
        for x in range(size):
            nx = x / size
            vein = math.sin((nx * 3.0 + ny * 2.1 + math.sin(ny * 7.2) * 0.25) * math.pi)
            grain = ((x * 59 + y * 113 + (x ^ y) * 17) % 41) / 41.0
            mineral = 0.5 + 0.22 * vein + 0.28 * (grain - 0.5)
            mineral = max(0.0, min(1.0, mineral))
            c = int(18 + mineral * 18)
            apx[x, y] = (c, c + 1, c + 3)
            rpx[x, y] = int(158 + (1.0 - mineral) * 58)  # honed matte dark stone

    albedo.save(OUT_DIR / "basalt_albedo.jpg", quality=88, optimize=True)
    rough.save(OUT_DIR / "basalt_rough.jpg", quality=85, optimize=True)


def make_walnut_maps() -> None:
    size = 512
    albedo = Image.new("RGB", (size, size))
    rough = Image.new("L", (size, size))
    apx = albedo.load()
    rpx = rough.load()

    for y in range(size):
        ny = y / size
        plank = int(ny * 3.0)
        offset = (plank * 23.7 + 1.9) % 13.0
        for x in range(size):
            nx = x / size
            cathedral = math.sin(nx * math.tau * 0.6 + offset) * 0.16 + math.sin(nx * math.tau + ny * 1.8) * 0.07
            ring = math.sin((ny * 14.0 + cathedral + offset) * math.pi)
            streak = math.sin(ny * 195.0 + math.sin(nx * math.tau * 2.0) * 0.8)
            t = max(0.0, min(1.0, 0.55 + 0.18 * ring + 0.14 * streak))
            apx[x, y] = (int(28 + t * 26), int(18 + t * 16), int(13 + t * 11))
            rpx[x, y] = int(110 + (1.0 - t) * 44)

    albedo.save(OUT_DIR / "walnut_albedo.jpg", quality=88, optimize=True)
    rough.save(OUT_DIR / "walnut_rough.jpg", quality=85, optimize=True)


def draw_engraved_plate(
    filename: str,
    eyebrow: str,
    title: str,
    subtitle: str,
    bg_rgb: tuple[int, int, int],
    border_rgb: tuple[int, int, int],
    text_rgb: tuple[int, int, int],
    accent_rgb: tuple[int, int, int],
) -> None:
    w, h = 1024, 384
    albedo = Image.new("RGB", (w, h), bg_rgb)
    bump = Image.new("L", (w, h), 148)
    ad = ImageDraw.Draw(albedo)
    bd = ImageDraw.Draw(bump)

    # Subtle brushed background horizontal texture
    for row in range(0, h, 2):
        delta = ((row * 37) % 9) - 4
        c = (
            max(0, min(255, bg_rgb[0] + delta)),
            max(0, min(255, bg_rgb[1] + delta)),
            max(0, min(255, bg_rgb[2] + delta)),
        )
        ad.line([(0, row), (w, row)], fill=c)

    # Precision chamfered frame & corner fasteners
    ad.rectangle([18, 18, w - 19, h - 19], outline=border_rgb, width=4)
    ad.rectangle([30, 30, w - 31, h - 31], outline=accent_rgb, width=1)
    bd.rectangle([18, 18, w - 19, h - 19], outline=85, width=4)

    for cx, cy in [(46, 46), (w - 47, 46), (46, h - 47), (w - 47, h - 47)]:
        ad.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=accent_rgb, outline=border_rgb, width=1)
        bd.ellipse([cx - 7, cy - 7, cx + 7, cy + 7], fill=215)

    f_eye = load_font(FONT_SANS, 34)
    f_title = load_font(FONT_BOLD, 66)
    f_sub = load_font(FONT_SANS, 34)

    ad.text((w // 2, 84), eyebrow.upper(), font=f_eye, fill=accent_rgb, anchor="mm")
    bd.text((w // 2, 84), eyebrow.upper(), font=f_eye, fill=76, anchor="mm")

    ad.text((w // 2, 188), title, font=f_title, fill=text_rgb, anchor="mm")
    bd.text((w // 2, 188), title, font=f_title, fill=64, anchor="mm")

    ad.line([(130, 254), (w - 130, 254)], fill=border_rgb, width=3)
    ad.text((w // 2, 304), subtitle, font=f_sub, fill=text_rgb, anchor="mm")
    bd.text((w // 2, 304), subtitle, font=f_sub, fill=82, anchor="mm")

    albedo.save(OUT_DIR / f"{filename}_albedo.png", optimize=True)
    bump.save(OUT_DIR / f"{filename}_bump.jpg", quality=90, optimize=True)


def make_medallion_face() -> None:
    size = 1024
    albedo = Image.new("RGB", (size, size), (28, 30, 36))
    bump = Image.new("L", (size, size), 152)
    ad = ImageDraw.Draw(albedo)
    bd = ImageDraw.Draw(bump)
    c = size // 2

    # Concentric guilloche calibration rings
    for r, w, col, bval in [
        (468, 8, (186, 150, 98), 210),
        (430, 3, (96, 102, 114), 100),
        (366, 4, (186, 150, 98), 196),
        (230, 2, (124, 128, 138), 115),
    ]:
        ad.ellipse([c - r, c - r, c + r, c + r], outline=col, width=w)
        bd.ellipse([c - r, c - r, c + r, c + r], outline=bval, width=w)

    # Radial precision tick marks
    for deg in range(0, 360, 5):
        ang = math.radians(deg)
        r0 = 382 if deg % 15 == 0 else 402
        r1 = 422
        x0, y0 = c + math.cos(ang) * r0, c + math.sin(ang) * r0
        x1, y1 = c + math.cos(ang) * r1, c + math.sin(ang) * r1
        col = (206, 168, 114) if deg % 30 == 0 else (84, 88, 98)
        ad.line([(x0, y0), (x1, y1)], fill=col, width=4 if deg % 30 == 0 else 2)
        bd.line([(x0, y0), (x1, y1)], fill=72, width=3)

    # Central architectural diamond emblem
    pts = [(c, c - 92), (c + 92, c), (c, c + 92), (c - 92, c)]
    ad.polygon(pts, outline=(198, 160, 108), width=4)
    bd.polygon(pts, outline=216, width=4)

    f_top = load_font(FONT_BOLD, 52)
    f_mid = load_font(FONT_BOLD, 68)
    f_bot = load_font(FONT_SANS, 38)
    ad.text((c, c - 178), "SIH 2025", font=f_top, fill=(228, 190, 134), anchor="mm")
    ad.text((c, c + 6), "FINALIST", font=f_mid, fill=(246, 244, 238), anchor="mm")
    ad.text((c, c + 178), "INTERNAL ROUND · PIET", font=f_bot, fill=(200, 202, 210), anchor="mm")

    bd.text((c, c - 178), "SIH 2025", font=f_top, fill=70, anchor="mm")
    bd.text((c, c + 6), "FINALIST", font=f_mid, fill=65, anchor="mm")
    bd.text((c, c + 178), "INTERNAL ROUND · PIET", font=f_bot, fill=80, anchor="mm")

    albedo.save(OUT_DIR / "sih_medallion_albedo.png", optimize=True)
    bump.save(OUT_DIR / "sih_medallion_bump.jpg", quality=90, optimize=True)


def make_oracle_stele_art() -> None:
    w, h = 512, 680
    im = Image.new("RGB", (w, h), (16, 19, 24))
    d = ImageDraw.Draw(im)
    bronze = (206, 170, 114)
    silver = (212, 216, 224)
    dim = (48, 54, 64)

    # Architectural neural circuit crest embedded in dark smoked crystal glass
    d.rectangle([22, 22, w - 23, h - 23], outline=bronze, width=3)
    d.rectangle([34, 34, w - 35, h - 35], outline=dim, width=1)
    cx, cy = w // 2, 238
    nodes = []
    for k in range(6):
        a = math.radians(k * 60 - 30)
        nodes.append((cx + math.cos(a) * 112, cy + math.sin(a) * 112))
    for i in range(6):
        d.line([nodes[i], nodes[(i + 1) % 6]], fill=bronze, width=3)
        d.line([(cx, cy), nodes[i]], fill=(104, 88, 64), width=2)
    for nx, ny in nodes:
        d.ellipse([nx - 9, ny - 9, nx + 9, ny + 9], fill=silver, outline=bronze, width=2)
    d.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=bronze, outline=silver, width=3)

    f_hdr = load_font(FONT_SANS, 28)
    f_big = load_font(FONT_BOLD, 46)
    f_sub = load_font(FONT_SANS, 24)
    d.text((cx, 428), "ORACLE UNIVERSITY", font=f_hdr, fill=bronze, anchor="mm")
    d.text((cx, 486), "OCI AI", font=f_big, fill=silver, anchor="mm")
    d.text((cx, 538), "FOUNDATIONS", font=f_big, fill=silver, anchor="mm")
    d.line([(96, 580), (w - 96, 580)], fill=dim, width=2)
    d.text((cx, 616), "CERTIFIED ASSOCIATE · 2025", font=f_sub, fill=(180, 184, 192), anchor="mm")

    im.save(OUT_DIR / "oracle_stele_art.png", optimize=True)


def make_workstation_screen_and_shield() -> None:
    # Micro monitor telemetry graphic for ML & DevOps Workstation
    w, h = 640, 384
    scr = Image.new("RGB", (w, h), (11, 14, 20))
    sd = ImageDraw.Draw(scr)
    sd.rectangle([14, 14, w - 15, h - 15], outline=(48, 56, 68), width=2)
    # Subtle grid
    for gx in range(48, w - 32, 48):
        sd.line([(gx, 48), (gx, h - 42)], fill=(22, 27, 36), width=1)
    for gy in range(48, h - 32, 42):
        sd.line([(36, gy), (w - 36, gy)], fill=(22, 27, 36), width=1)
    # Smooth exponential loss decay curve
    pts = []
    for i in range(60):
        t = i / 59.0
        px = 52 + t * (w - 104)
        py = (h - 68) - (1.0 - math.exp(-3.6 * t)) * 185 + math.sin(t * 18.0) * (1.0 - t) * 7.0
        pts.append((px, py))
    sd.line(pts, fill=(196, 154, 98), width=5)
    # Pipeline status bar at bottom
    f = load_font(FONT_SANS, 22)
    sd.text((54, 42), "TRAINING LOSS // CI PIPELINE GREEN", font=f, fill=(166, 174, 186))
    for i in range(4):
        bx = 54 + i * 135
        sd.rectangle([bx, h - 54, bx + 112, h - 34], fill=(32, 54, 44), outline=(88, 168, 126), width=1)
    scr.save(OUT_DIR / "ml_monitor_screen.jpg", quality=90, optimize=True)

    # Security shield subtle geometric circuit bump map
    sz = 512
    sbump = Image.new("L", (sz, sz), 140)
    sbd = ImageDraw.Draw(sbump)
    cx = sz // 2
    for offset in range(40, 220, 34):
        sbd.polygon(
            [(cx, cx - offset), (cx + offset, cx - offset // 4), (cx + offset * 0.72, cx + offset), (cx, cx + offset * 1.15), (cx - offset * 0.72, cx + offset), (cx - offset, cx - offset // 4)],
            outline=74,
            width=4,
        )
    sbd.line([(cx, 32), (cx, sz - 32)], fill=68, width=5)
    sbd.line([(48, cx - 24), (sz - 48, cx - 24)], fill=84, width=3)
    sbump.save(OUT_DIR / "security_shield_bump.jpg", quality=90, optimize=True)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    make_brushed_metal_maps()
    make_basalt_obsidian_maps()
    make_walnut_maps()
    make_medallion_face()
    make_oracle_stele_art()
    make_workstation_screen_and_shield()

    # Crisp museum plates (albedo PNG for zero JPEG text bleed + high contrast)
    draw_engraved_plate(
        "plate_pixel_forge",
        eyebrow="IGNITE AI 2K26 · PIET",
        title="2ND POSITION",
        subtitle="PIXEL FORGE · OCTOBER 2026",
        bg_rgb=(210, 214, 222),
        border_rgb=(88, 94, 104),
        text_rgb=(16, 18, 22),
        accent_rgb=(42, 46, 54),
    )
    draw_engraved_plate(
        "plate_sih",
        eyebrow="SMART INDIA HACKATHON 2025",
        title="INTERNAL FINALIST",
        subtitle="PIET · SEPTEMBER 2025",
        bg_rgb=(28, 30, 36),
        border_rgb=(156, 124, 82),
        text_rgb=(234, 230, 222),
        accent_rgb=(188, 152, 104),
    )
    draw_engraved_plate(
        "plate_oracle",
        eyebrow="ORACLE UNIVERSITY · 2025 – 2027",
        title="OCI AI FOUNDATIONS",
        subtitle="CERTIFIED ASSOCIATE · OCT 2025",
        bg_rgb=(24, 27, 32),
        border_rgb=(170, 174, 184),
        text_rgb=(235, 236, 238),
        accent_rgb=(186, 152, 106),
    )
    draw_engraved_plate(
        "plate_ml_devops",
        eyebrow="CERTED TECHNOLOGIES · 2026",
        title="ML & DEVOPS TRAINING",
        subtitle="JUNE – AUGUST 2026 · ISSUED SEP 2026",
        bg_rgb=(31, 25, 21),
        border_rgb=(162, 128, 86),
        text_rgb=(232, 228, 220),
        accent_rgb=(194, 152, 98),
    )
    draw_engraved_plate(
        "plate_genai_security",
        eyebrow="GOOGLE CLOUD & H2S · JAN 2026",
        title="GEN AI ACADEMY 2.0",
        subtitle="SECURITY TRACK · COMPLETION",
        bg_rgb=(24, 29, 36),
        border_rgb=(140, 158, 182),
        text_rgb=(230, 236, 244),
        accent_rgb=(164, 182, 206),
    )
    draw_engraved_plate(
        "plate_genai_data",
        eyebrow="GOOGLE CLOUD & H2S · JAN 2026",
        title="GEN AI ACADEMY 2.0",
        subtitle="DATA TRACK · COMPLETION",
        bg_rgb=(24, 28, 31),
        border_rgb=(178, 146, 98),
        text_rgb=(234, 232, 226),
        accent_rgb=(186, 154, 106),
    )
    print(f"Generated all vault textures cleanly in {OUT_DIR}")


if __name__ == "__main__":
    main()
