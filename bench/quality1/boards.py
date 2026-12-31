"""Annotated comparison of original viewport pixels and measured tap centers."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

BENCH = Path(__file__).resolve().parent
ROOT = BENCH.parents[1] / "docs/screenshots/GENESIS-QUALITY-1"
FONTS = "/usr/share/fonts/truetype/dejavu/DejaVuSans{}.ttf"
SOURCES = (
    ("before", BENCH / "baseline/panel.json", "#ef9d88", "Taban · kart dokunuşu yakaladı"),
    ("after", BENCH / "panel-broad.json", "#9fd5ae", "Aday · kapatma erişilebilir"),
)

def font(size, bold=False):
    return ImageFont.truetype(FONTS.format("-Bold" if bold else ""), size)

board = Image.new("RGB", (903, 937), "#111a21")
draw = ImageDraw.Draw(board)
draw.text((20, 20), "Ekonomi kapatma · k1-sea", font=font(27, True), fill="#f1e8d8")
draw.text((20, 58), "Gerçek oyun · 863×360 · HUD %120 · 3.000 · sucul biyoorganik",
          font=font(17), fill="#c8d3d0")
for i, (phase, data, hue, title) in enumerate(SOURCES):
    stats = json.loads(data.read_text())
    run = next(q for q in stats["tests"] if q["width"] == 863 and q["hud"] == 120)
    y = 95 + i * 416
    draw.text((20, y), title, font=font(19, True), fill=hue)
    image = Image.open(ROOT / phase / "economy-863-hud120.png").convert("RGB")
    board.paste(image, (20, y + 32))
    hit = run["hit"]["points"][0]
    x, tap_y = 20 + hit["x"], y + 32 + hit["y"]
    draw.ellipse((x-15, tap_y-15, x+15, tap_y+15), outline=hue, width=3)
    draw.line((x+15, tap_y, x+53, tap_y), fill=hue, width=2)
    mark = f'{hit["owner"]} · ({round(hit["x"])}, {round(hit["y"])})'
    draw.rounded_rectangle((x+52, tap_y-12, x+236, tap_y+13), radius=3, fill="#111a21")
    draw.text((x+58, tap_y-9), mark, font=font(13), fill=hue)
draw.text((20, 914), "Halka, Playwright tap öncesi document.elementFromPoint merkezini işaretler.", font=font(14), fill="#c8d3d0")
board.save(ROOT / "economy-hit-compare.png", optimize=True)
