"""Build the PWA, Apple touch, and favicon icon set from icons/icon.png."""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "icons" / "icon.png"
OUT_BRAND = ROOT / "apps" / "web" / "public" / "brand"
OUT_PUBLIC = ROOT / "apps" / "web" / "public"


def sample_brand_bg(img: Image.Image) -> tuple[int, int, int]:
    # Sample deep navy near top-center inside the gold border
    w, h = img.size
    r, g, b, _ = img.getpixel((w // 2, round(h * 0.14)))
    return (r, g, b)


def main() -> None:
    src = Image.open(SRC).convert("RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)

    # Make exact square canvas around trimmed squircle
    side = max(src.size)
    square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    square.paste(src, ((side - src.width) // 2, (side - src.height) // 2), src)

    bg_rgb = sample_brand_bg(square)

    OUT_BRAND.mkdir(parents=True, exist_ok=True)
    OUT_PUBLIC.mkdir(parents=True, exist_ok=True)

    # 1. Standard "any" icons (transparent outside squircle)
    for size in (192, 512):
        square.resize((size, size), Image.Resampling.LANCZOS).save(
            OUT_BRAND / f"icon-{size}.png"
        )

    # 2. Maskable icon (512x512 opaque, logo scaled to 80% inside safe zone)
    mask_canvas = Image.new("RGBA", (512, 512), (*bg_rgb, 255))
    inner_size = round(512 * 0.80)
    inner = square.resize((inner_size, inner_size), Image.Resampling.LANCZOS)
    offset = (512 - inner_size) // 2
    mask_canvas.paste(inner, (offset, offset), inner)
    mask_canvas.convert("RGB").save(OUT_BRAND / "icon-maskable-512.png")

    # 3. Apple touch icon (180x180 opaque square, iOS adds its own rounding)
    apple_canvas = Image.new("RGBA", (180, 180), (*bg_rgb, 255))
    apple_inner_size = round(180 * 0.90)
    apple_inner = square.resize((apple_inner_size, apple_inner_size), Image.Resampling.LANCZOS)
    apple_offset = (180 - apple_inner_size) // 2
    apple_canvas.paste(apple_inner, (apple_offset, apple_offset), apple_inner)
    apple_canvas.convert("RGB").save(OUT_BRAND / "apple-touch-icon.png")

    # 4. Multi-size favicon.ico (16, 32, 48)
    square.save(
        OUT_PUBLIC / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    print(f"Built icons from {SRC} (bg={bg_rgb}) -> {OUT_BRAND} & {OUT_PUBLIC / 'favicon.ico'}")


if __name__ == "__main__":
    main()
