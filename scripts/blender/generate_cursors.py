"""Generate crisp 32x32 45-degree diagonal pixel-art Minecraft torch cursors.

Oriented like a conventional mouse pointer:
- Upper-left flame tip (hotspot precisely at 3, 3 in 32x32)
- Classic white / yellow / orange / ember flame + charcoal collar
- Shaded oak wooden handle extending diagonally toward bottom-right
- Crisp nearest-neighbor 2x scale from clean-room 16x16 sprite (zero blur)
"""

from pathlib import Path
from PIL import Image

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "cursors"


def build_diagonal_torch(variant: int) -> list[list[str]]:
    # 16x16 transparent grid, flame upper-left around (1..4, 1..4), oak handle bottom-right along x == y
    g = [["." for _ in range(16)] for _ in range(16)]

    # Pixel coordinates dictionary
    px: dict[tuple[int, int], str] = {}

    # Shaded oak wooden handle running diagonally from (5,5) to (13,13)
    handle_pattern = ["L", "M", "D", "M", "L", "D", "M", "L", "D"]
    for i, d in enumerate(range(5, 14)):
        tone_main = handle_pattern[i]
        tone_side_a = "L" if i % 2 == 0 else "M"
        tone_side_b = "D" if i % 3 == 0 else "M"
        px[(d, d)] = tone_main
        if d < 13:
            px[(d + 1, d)] = tone_side_a
            px[(d, d + 1)] = tone_side_b

    # Charcoal collar just below ember
    px[(4, 4)] = "C"
    px[(5, 4)] = "C"
    px[(4, 5)] = "C"

    # Flame (variant 0 vs subtle variant 1 flicker)
    if variant == 0:
        flame = {
            (1, 1): "W",
            (2, 1): "W", (1, 2): "W",
            (2, 2): "Y",
            (3, 1): "Y", (1, 3): "Y",
            (3, 2): "Y", (2, 3): "Y",
            (3, 3): "O",
            (4, 2): "O", (2, 4): "O",
            (4, 3): "R", (3, 4): "R",
        }
    else:
        flame = {
            (1, 1): "Y",
            (2, 1): "W", (1, 2): "W",
            (2, 2): "W",
            (3, 1): "O", (1, 3): "Y",
            (3, 2): "Y", (2, 3): "Y",
            (3, 3): "O",
            (4, 2): "O", (2, 4): "R",
            (4, 3): "Y", (3, 4): "O",
        }

    px.update(flame)

    # Crisp 1px dark perimeter outline around all filled pixels
    for (x, y) in list(px.keys()):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < 16 and 0 <= ny < 16 and (nx, ny) not in px:
                g[ny][nx] = "K"

    for (x, y), code in px.items():
        g[y][x] = code

    return g


NORMAL_PALETTE = {
    "K": (24, 21, 20, 255),
    "W": (255, 252, 228, 255),
    "Y": (253, 224, 71, 255),
    "O": (249, 115, 22, 255),
    "R": (204, 78, 16, 255),
    "C": (48, 40, 35, 255),
    "L": (164, 114, 63, 255),
    "M": (124, 79, 38, 255),
    "D": (86, 54, 24, 255),
}

BRIGHT_PALETTE = {
    "K": (56, 38, 20, 255),
    "W": (255, 255, 250, 255),
    "Y": (255, 245, 134, 255),
    "O": (253, 158, 56, 255),
    "R": (245, 112, 26, 255),
    "C": (62, 50, 40, 255),
    "L": (174, 124, 72, 255),
    "M": (134, 88, 44, 255),
    "D": (94, 60, 28, 255),
}


def render_torch(grid: list[list[str]], palette: dict[str, tuple[int, int, int, int]]) -> Image.Image:
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = im.load()
    for y in range(16):
        for x in range(16):
            ch = grid[y][x]
            if ch != ".":
                px[x, y] = palette[ch]
    return im.resize((32, 32), Image.Resampling.NEAREST)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for old in OUT_DIR.glob("arrow-*.png"):
        old.unlink()

    g0 = build_diagonal_torch(0)
    g1 = build_diagonal_torch(1)

    outputs = {
        "torch-0.png": render_torch(g0, NORMAL_PALETTE),
        "torch-1.png": render_torch(g1, NORMAL_PALETTE),
        "torch-bright-0.png": render_torch(g0, BRIGHT_PALETTE),
        "torch-bright-1.png": render_torch(g1, BRIGHT_PALETTE),
    }
    for name, img in outputs.items():
        p = OUT_DIR / name
        img.save(p, format="PNG", optimize=True)
        print(f"Wrote {p} ({p.stat().st_size} bytes)")

    preview_dir = Path(
        r"C:\Users\AYUSH\.gemini\antigravity\brain\d65f2f86-557a-4f8a-a9e5-22686bc855fa\scratch"
    )
    preview_dir.mkdir(parents=True, exist_ok=True)
    sheet = Image.new("RGBA", (4 * 128 + 40, 276), (9, 10, 12, 255))
    light_bg = Image.new("RGBA", (4 * 128 + 40, 138), (232, 230, 224, 255))
    sheet.paste(light_bg, (0, 138))
    for i, (_, img) in enumerate(outputs.items()):
        z = img.resize((96, 96), Image.Resampling.NEAREST)
        x = 20 + i * 128 + 16
        sheet.paste(z, (x, 20), z)
        sheet.paste(z, (x, 158), z)
    preview_path = preview_dir / "torch_preview.png"
    sheet.save(preview_path)
    print(f"Wrote {preview_path}")


if __name__ == "__main__":
    main()
