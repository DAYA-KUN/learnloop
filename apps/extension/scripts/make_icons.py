from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    import subprocess, sys
    subprocess.check_call([sys.executable, "-m", "pip", "install", "pillow"])
    from PIL import Image, ImageDraw, ImageFont

out = Path(__file__).resolve().parents[1] / "public"
out.mkdir(exist_ok=True)

for size in (16, 48, 128):
    img = Image.new("RGBA", (size, size), (79, 70, 229, 255))
    draw = ImageDraw.Draw(img)
    margin = max(1, size // 10)
    draw.rounded_rectangle(
        (margin, margin, size - margin, size - margin),
        radius=max(2, size // 5),
        fill=(79, 70, 229, 255),
    )
    text = "LL"
    font_size = max(8, size // 2)
    try:
        font = ImageFont.truetype("arial.ttf", font_size)
    except Exception:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((size - tw) / 2, (size - th) / 2 - size * 0.05), text, fill="white", font=font)
    img.save(out / f"icon{size}.png")
print("icons ok")
