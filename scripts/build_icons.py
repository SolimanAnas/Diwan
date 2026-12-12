"""Build the PWA, Apple touch, and favicon icon set from icons/diwan-logo.png."""

from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "icons" / "diwan-logo.png"
OUT_BRAND = ROOT / "apps" / "web" / "public" / "brand"
OUT_PUBLIC = ROOT / "apps" / "web" / "public"


def fullbleed(img: Image.Image, size: int, scale: float = 0.86) -> Image.Image:
    """Opaque `size` px icon for maskable / Apple use.

    The logo's own rounded corners are cropped away and its gradient is extended to the
    edges (blurred copy underneath, feathered copy on top), so no squircle outline shows.
    """
    w, h = img.size
    inset = round(w * 0.08)  # stay inside the rounded corners
    core = img.crop((inset, inset, w - inset, h - inset)).convert("RGB")
    bg = core.resize((size, size), Image.Resampling.LANCZOS)
    bg = bg.filter(ImageFilter.GaussianBlur(size * 0.06)).convert("RGBA")
    inner = round(size * scale)
    fg = core.resize((inner, inner), Image.Resampling.LANCZOS).convert("RGBA")
    feather = max(2, round(size * 0.04))
    mask = Image.new("L", (inner, inner), 0)
    mask.paste(255, (feather, feather, inner - feather, inner - feather))
    mask = mask.filter(ImageFilter.GaussianBlur(feather / 2))
    off = (size - inner) // 2
    bg.paste(fg, (off, off), mask)
    return bg


def main() -> None:
    src = Image.open(SRC).convert("RGBA")
    bbox = src.getbbox()
    if bbox:
        src = src.crop(bbox)

    # Make exact square canvas around trimmed squircle
    side = max(src.size)
    square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    square.paste(src, ((side - src.width) // 2, (side - src.height) // 2), src)

    OUT_BRAND.mkdir(parents=True, exist_ok=True)
    OUT_PUBLIC.mkdir(parents=True, exist_ok=True)

    # 1. Standard "any" icons (transparent outside squircle)
    for size in (192, 512):
        square.resize((size, size), Image.Resampling.LANCZOS).save(
            OUT_BRAND / f"icon-{size}.png"
        )

    # 2. Maskable icon (512x512 opaque, subject kept inside the safe zone)
    fullbleed(square, 512).convert("RGB").save(OUT_BRAND / "icon-maskable-512.png")

    # 3. Apple touch icon (180x180 opaque square, iOS adds its own rounding)
    fullbleed(square, 180).convert("RGB").save(OUT_BRAND / "apple-touch-icon.png")

    # 4. Multi-size favicon.ico (16, 32, 48)
    square.save(
        OUT_PUBLIC / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    print(f"Built icons from {SRC} -> {OUT_BRAND} & {OUT_PUBLIC / 'favicon.ico'}")


if __name__ == "__main__":
    main()
