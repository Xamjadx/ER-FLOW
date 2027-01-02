#!/usr/bin/env python3
"""
Generate all production icons, adaptive icons, splash screens, PWA icons,
and Google Play / Apple App Store graphic assets for ER-Flow Triage.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SCRIPT_DIR = Path(__file__).resolve().parent
MOBILE_DIR = SCRIPT_DIR.parent
REPO_ROOT = MOBILE_DIR.parent
SOURCE_LOGO = MOBILE_DIR / "resources" / "icon-source.png"

NAVY = (15, 23, 42)        # #0f172a
NAVY_DARK = (11, 17, 32)   # #0b1120
CYAN = (14, 165, 233)      # #0ea5e9
CORAL = (239, 68, 68)      # #ef4444
WHITE = (255, 255, 255)


def load_trimmed_logo() -> Image.Image:
    """Load master logo and trim outer near-white/transparent whitespace."""
    img = Image.open(SOURCE_LOGO).convert("RGBA")
    # Convert near-white background pixels to transparent for clean compositing
    px = img.getdata()
    cleaned = []
    for r, g, b, a in px:
        if a < 10 or (r > 248 and g > 248 and b > 248 and a > 240):
            cleaned.append((255, 255, 255, 0))
        else:
            cleaned.append((r, g, b, a))
    img.putdata(cleaned)
    bbox = img.getbbox()
    if bbox:
        img = img.crop(bbox)
    return img


def make_square_icon(logo: Image.Image, size: int, pad_ratio: float = 0.14, bg=WHITE, alpha: bool = False) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (*bg, 255 if not alpha else 0))
    inner = int(size * (1.0 - 2 * pad_ratio))
    lcopy = logo.copy()
    lcopy.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    ox = (size - lcopy.width) // 2
    oy = (size - lcopy.height) // 2
    canvas.alpha_composite(lcopy, (ox, oy))
    return canvas if alpha else canvas.convert("RGB")


def make_round_icon(logo: Image.Image, size: int, pad_ratio: float = 0.16) -> Image.Image:
    sq = make_square_icon(logo, size, pad_ratio=pad_ratio, bg=WHITE, alpha=False).convert("RGBA")
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(sq, (0, 0), mask)
    return out


def make_splash(logo: Image.Image, width: int, height: int) -> Image.Image:
    """Create sleek clinical navy splash screen with glowing centered logo badge."""
    base = Image.new("RGBA", (width, height), (*NAVY, 255))
    short_side = min(width, height)

    # Subtle radial glow behind emblem
    glow_size = int(short_side * 0.62)
    glow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    gx0 = (width - glow_size) // 2
    gy0 = (height - glow_size) // 2
    gdraw.ellipse((gx0, gy0, gx0 + glow_size, gy0 + glow_size), fill=(56, 189, 248, 55))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(12, short_side // 14)))
    base.alpha_composite(glow)

    # White rounded square emblem card
    card_size = int(short_side * 0.38)
    radius = max(16, int(card_size * 0.22))
    cx0 = (width - card_size) // 2
    cy0 = (height - card_size) // 2

    card_layer = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    cdraw = ImageDraw.Draw(card_layer)
    cdraw.rounded_rectangle(
        (cx0, cy0, cx0 + card_size, cy0 + card_size),
        radius=radius,
        fill=(255, 255, 255, 255),
        outline=(56, 189, 248, 120),
        width=max(2, short_side // 260),
    )
    base.alpha_composite(card_layer)

    # Logo centered inside card
    inner = int(card_size * 0.78)
    lcopy = logo.copy()
    lcopy.thumbnail((inner, inner), Image.Resampling.LANCZOS)
    lx = (width - lcopy.width) // 2
    ly = (height - lcopy.height) // 2
    base.alpha_composite(lcopy, (lx, ly))

    return base.convert("RGB")


def make_feature_graphic(logo: Image.Image) -> Image.Image:
    """Create 1024x500 Google Play feature graphic banner."""
    w, h = 1024, 500
    img = Image.new("RGBA", (w, h), (*NAVY, 255))
    draw = ImageDraw.Draw(img)

    # Subtle diagonal gradient overlay
    for y in range(h):
        t = y / float(h)
        r = int(NAVY[0] * (1 - t) + NAVY_DARK[0] * t)
        g = int(NAVY[1] * (1 - t) + NAVY_DARK[1] * t)
        b = int(NAVY[2] * (1 - t) + NAVY_DARK[2] * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b, 255))

    # Ambient cyan/coral accents
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    gdraw.ellipse((-60, -60, 440, 440), fill=(14, 165, 233, 55))
    gdraw.ellipse((680, 140, 1120, 560), fill=(239, 68, 68, 35))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=60))
    img.alpha_composite(glow)

    # Subtle ECG wave across background
    ecg = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    edraw = ImageDraw.Draw(ecg)
    pts = [
        (0, 395), (410, 395), (440, 395), (460, 365), (480, 420),
        (500, 315), (522, 445), (544, 382), (570, 395), (690, 395),
        (710, 375), (728, 412), (748, 338), (768, 435), (788, 388),
        (812, 395), (1024, 395)
    ]
    edraw.line(pts, fill=(56, 189, 248, 95), width=4)
    img.alpha_composite(ecg)

    # Left white logo badge
    card = 300
    cx0, cy0 = 86, (h - card) // 2
    cdraw = ImageDraw.Draw(img)
    cdraw.rounded_rectangle(
        (cx0, cy0, cx0 + card, cy0 + card),
        radius=56,
        fill=(255, 255, 255, 255),
        outline=(56, 189, 248, 160),
        width=4,
    )
    lcopy = logo.copy()
    lcopy.thumbnail((236, 236), Image.Resampling.LANCZOS)
    img.alpha_composite(lcopy, (cx0 + (card - lcopy.width) // 2, cy0 + (card - lcopy.height) // 2))

    # Crisp typography on right
    font_paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    reg_paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    font_bold = next((p for p in font_paths if Path(p).exists()), None)
    font_reg = next((p for p in reg_paths if Path(p).exists()), None)

    f_title = ImageFont.truetype(font_bold, 58) if font_bold else ImageFont.load_default()
    f_sub = ImageFont.truetype(font_reg, 25) if font_reg else ImageFont.load_default()
    f_feats = ImageFont.truetype(font_reg, 20) if font_reg else ImageFont.load_default()
    f_pill = ImageFont.truetype(font_bold, 19) if font_bold else ImageFont.load_default()

    tx = 420
    draw = ImageDraw.Draw(img)
    draw.text((tx, 126), "ER-Flow Triage", font=f_title, fill=(255, 255, 255, 255))
    draw.text((tx, 206), "Smart Emergency Room Command", font=f_sub, fill=(186, 230, 253, 255))
    draw.text((tx, 250), "NEWS2  •  13 Calculators  •  Lab OCR  •  QR Handover", font=f_feats, fill=(203, 213, 225, 255))

    # Pill badges
    pills = [("Zero-PHI Privacy", (14, 165, 233, 55), (125, 211, 252, 255)),
             ("Offline + Cloud Sync", (16, 185, 129, 55), (110, 231, 183, 255))]
    px = tx
    py = 308
    for label, bg_c, border_c in pills:
        bbox = draw.textbbox((0, 0), label, font=f_pill)
        pw = (bbox[2] - bbox[0]) + 32
        ph = 40
        draw.rounded_rectangle((px, py, px + pw, py + ph), radius=20, fill=bg_c, outline=border_c, width=2)
        draw.text((px + 16, py + 8), label, font=f_pill, fill=(255, 255, 255, 255))
        px += pw + 14

    return img.convert("RGB")


def main():
    if not SOURCE_LOGO.exists():
        raise FileNotFoundError(f"Missing master logo at {SOURCE_LOGO}")
    logo = load_trimmed_logo()

    # 1. Web & PWA assets
    web_assets = REPO_ROOT / "assets"
    web_assets.mkdir(parents=True, exist_ok=True)
    make_square_icon(logo, 180, pad_ratio=0.12, bg=WHITE, alpha=False).save(web_assets / "apple-touch-icon.png", "PNG", optimize=True)
    make_square_icon(logo, 192, pad_ratio=0.12, bg=WHITE, alpha=False).save(web_assets / "icon-192.png", "PNG", optimize=True)
    make_square_icon(logo, 512, pad_ratio=0.12, bg=WHITE, alpha=False).save(web_assets / "icon-512.png", "PNG", optimize=True)
    make_square_icon(logo, 512, pad_ratio=0.22, bg=WHITE, alpha=False).save(web_assets / "icon-512-maskable.png", "PNG", optimize=True)

    # 2. Android launcher icons (standard, round, adaptive foreground)
    android_res = MOBILE_DIR / "android" / "app" / "src" / "main" / "res"
    android_mipmaps = {
        "mipmap-mdpi": (48, 108),
        "mipmap-hdpi": (72, 162),
        "mipmap-xhdpi": (96, 216),
        "mipmap-xxhdpi": (144, 324),
        "mipmap-xxxhdpi": (192, 432),
    }
    for folder, (legacy_px, fg_px) in android_mipmaps.items():
        d = android_res / folder
        d.mkdir(parents=True, exist_ok=True)
        make_square_icon(logo, legacy_px, pad_ratio=0.12, bg=WHITE, alpha=False).save(d / "ic_launcher.png", "PNG", optimize=True)
        make_round_icon(logo, legacy_px, pad_ratio=0.16).save(d / "ic_launcher_round.png", "PNG", optimize=True)
        # Adaptive foreground uses 66/108 (~61%) safe zone; 0.225 padding leaves 55% inner box -> zero clipping!
        make_square_icon(logo, fg_px, pad_ratio=0.225, bg=WHITE, alpha=True).save(d / "ic_launcher_foreground.png", "PNG", optimize=True)

    # 3. Android splash screens (portrait + landscape + default)
    android_splashes = {
        "drawable": (480, 320),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    for folder, (w, h) in android_splashes.items():
        d = android_res / folder
        d.mkdir(parents=True, exist_ok=True)
        make_splash(logo, w, h).save(d / "splash.png", "PNG", optimize=True)

    # 4. iOS AppIcon (1024x1024 RGB NO ALPHA!) + Splash (2732x2732)
    ios_assets = MOBILE_DIR / "ios" / "App" / "App" / "Assets.xcassets"
    ios_icon = make_square_icon(logo, 1024, pad_ratio=0.13, bg=WHITE, alpha=False)
    ios_icon.save(ios_assets / "AppIcon.appiconset" / "AppIcon-512@2x.png", "PNG", optimize=True)

    ios_splash = make_splash(logo, 2732, 2732)
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        ios_splash.save(ios_assets / "Splash.imageset" / name, "PNG", optimize=True)

    # 5. Store Listing Ready Graphics
    store_dir = MOBILE_DIR / "store-assets"
    store_dir.mkdir(parents=True, exist_ok=True)
    ios_icon.save(store_dir / "app-store-icon-1024x1024.png", "PNG", optimize=True)
    make_square_icon(logo, 512, pad_ratio=0.13, bg=WHITE, alpha=False).save(
        store_dir / "google-play-icon-512x512.png", "PNG", optimize=True
    )
    make_feature_graphic(logo).save(
        store_dir / "google-play-feature-graphic-1024x500.png", "PNG", optimize=True
    )

    print("Generated all Web, Android, iOS, and Store assets successfully!")


if __name__ == "__main__":
    main()
