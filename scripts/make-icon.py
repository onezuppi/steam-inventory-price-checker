"""Draws the application icon. Run: python scripts/make-icon.py (needs Pillow)."""
from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 1024
BACKGROUND = "#141311"
INK = "#ebe7dc"
GAIN = "#8fbf7f"


def draw() -> Image.Image:
    image = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    pen = ImageDraw.Draw(image)
    pen.rounded_rectangle((32, 32, SIZE - 32, SIZE - 32), radius=200, fill=BACKGROUND)
    # Three rising bars: the value of an inventory over time.
    for index, (top, color) in enumerate(((600, INK), (440, INK), (240, GAIN))):
        left = 208 + index * 228
        pen.rounded_rectangle((left, top, left + 152, 808), radius=36, fill=color)
    return image


if __name__ == "__main__":
    target = Path(__file__).resolve().parent.parent / "assets" / "icon.ico"
    sizes = [(side, side) for side in (16, 24, 32, 48, 64, 128, 256)]
    draw().save(target, sizes=sizes)
    print(f"written {target}")
