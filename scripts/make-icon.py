"""Generate the Mojian application icon (PNG + multi-resolution ICO)."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
SIZE = 512
SCALE = 1
W = SIZE * SCALE


def s(value: float) -> int:
    return int(round(value * SCALE))


def linear_gradient(size: tuple[int, int], start: tuple[int, int, int], end: tuple[int, int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGB", size)
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            t = (x * 0.45 + y * 0.55) / max(1, width * 0.45 + height * 0.55)
            pixels[x, y] = tuple(int(start[i] + (end[i] - start[i]) * t) for i in range(3))
    return image


gradient = linear_gradient((W, W), (199, 104, 68), (131, 54, 31)).convert("RGBA")
mask = Image.new("L", (W, W), 0)
draw_mask = ImageDraw.Draw(mask)
draw_mask.rounded_rectangle((s(8), s(8), s(504), s(504)), radius=s(140), fill=255)
icon = Image.new("RGBA", (W, W), (0, 0, 0, 0))
icon.paste(gradient, (0, 0), mask)

draw = ImageDraw.Draw(icon)

# Soft inner highlight around the rounded square edge.
highlight = Image.new("RGBA", (W, W), (0, 0, 0, 0))
hd = ImageDraw.Draw(highlight)
hd.rounded_rectangle((s(10), s(10), s(502), s(502)), radius=s(138), outline=(255, 255, 255, 48), width=s(5))
icon = Image.alpha_composite(icon, highlight)
draw = ImageDraw.Draw(icon)

# Paper sheet with a folded top-right corner, mirroring the in-app brand mark.
draw.rounded_rectangle((112, 104, 356, 398), radius=s(34), fill=(255, 248, 237, 255))
draw.polygon([(286, 122), (354, 198), (286, 198)], fill=(255, 248, 237, 255))
draw.rounded_rectangle((286, 112, 360, 202), radius=s(22), fill=(255, 248, 237, 255))
draw.polygon([(306, 132), (344, 174), (306, 174)], fill=(235, 199, 166, 255))
draw.rectangle((276, 194, 354, 202), fill=(255, 248, 237, 255))
draw.rounded_rectangle((112, 104, 356, 398), radius=s(34), outline=(120, 55, 31, 22), width=s(3))

# Handwritten "ink" strokes in the brand terracotta.
ink = (165, 75, 42, 255)
for y, width in ((246, 17), (302, 17), (358, 17)):
    draw.line([(176, y + 14), (212, y - 6), (250, y + 14), (290, y - 6)], fill=ink, width=s(width), joint="curve")
    for point in ((176, y + 14), (212, y - 6), (250, y + 14), (290, y - 6)):
        draw.ellipse((point[0] - s(8.5), point[1] - s(8.5), point[0] + s(8.5), point[1] + s(8.5)), fill=ink)

icon = icon.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
BUILD.mkdir(parents=True, exist_ok=True)
icon.save(BUILD / "icon.png")
icon.save(BUILD / "icon.ico", format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

# A 256px PNG is handy for READMEs and store-like surfaces.
icon.resize((256, 256), Image.Resampling.LANCZOS).save(BUILD / "icon-256.png")
print(f"Wrote {BUILD / 'icon.ico'}")
