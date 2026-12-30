"""Rebuild read-only evidence boards and separately labelled design diagrams."""
import io
import json
import math
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFont, ImageOps

REPO = Path(__file__).resolve().parents[2]
ROOT = REPO / "docs/screenshots/GENESIS-QUALITY-AUDIT"
REFERENCE = "aa887fbea99bfdee5e7e08f001b9eaf22ac4761f"
DATA = json.loads(Path(__file__).with_name("scenes.json").read_text())
CASES = {case["name"]: case for case in DATA["cases"]}
BG, INK, SUB, GOLD = "#111b21", "#f2ebdc", "#b6c7c8", "#e8c58d"
BRIGHT, WARN, MUTE = "#b4dcc4", "#f2ba8f", "#aec4d0"
FONT_PATH = "/usr/share/fonts/truetype/dejavu/DejaVuSans{}.ttf"


def font(size, bold=False):
    return ImageFont.truetype(FONT_PATH.format("-Bold" if bold else ""), size)


def text(draw, point, value, size=20, color=INK, bold=False):
    draw.text(point, value, fill=color, font=font(size, bold), anchor="lt")


def board(title, subtitle, height, width=1420):
    image = Image.new("RGB", (width, height), BG)
    draw = ImageDraw.Draw(image)
    text(draw, (28, 24), title, 32, bold=True)
    text(draw, (28, 70), subtitle, 17, SUB)
    return image, draw


def raw(name):
    return Image.open(ROOT / "raw" / (name + ".png")).convert("RGB")


def concept(name):
    path = f"docs/design/AG-01/concepts/ag01-{name}.jpg"
    contents = subprocess.check_output(["git", "show", f"{REFERENCE}:{path}"], cwd=REPO)
    return Image.open(io.BytesIO(contents)).convert("RGB")


def place(image, item, x, y, width, height):
    item = ImageOps.contain(item, (width, height), Image.Resampling.LANCZOS)
    offset_x, offset_y = x + (width - item.width) // 2, y + (height - item.height) // 2
    image.paste(item, (offset_x, offset_y))
    return offset_x, offset_y, item.width, item.height


def evidence():
    image, d = board("Faaliyet | Gerçek oyun, aynı kare eşleri",
                     "Yoğun fikstür · ag02-land · 863×360 · HUD %100 · saat 0", 1244)
    for row, (zoom, title, note) in enumerate([
        ("near", "Yakın", "1 kaldı · 11 kenar reddi · modül durumları ayrılamıyor"),
        ("mid", "Orta", "3 kaldı · 9 kenar reddi · üç işlev tek sektöre sıkıştı"),
        ("far", "Uzak", "0 etiket · grupta toplam veya listede taşma bilgisi yok"),
    ]):
        y = 112 + row * 336
        text(d, (28, y), f"{title}     {note}", 19, INK, True)
        for i, switch in enumerate(["off", "on"]):
            name = f"dense-863-100-{zoom}-{switch}"
            x = 28 + i * 694
            ox, oy, w, h = place(image, raw(name), x, y + 29, 665, 278)
            text(d, (x + 8, y + 312), f"Faaliyet {switch.upper()}", 15, GOLD)
            if switch == "on":
                for bx, by, bw, bh in CASES[name]["boxes"]:
                    px, py = ox + bx * w / 863, oy + by * h / 360
                    d.rectangle((px - 2, py - 2, px + bw * w / 863 + 2, py + bh * h / 360 + 2),
                                outline="#ffb286", width=2)
    text(d, (28, 1168), "Çerçeveler gerçekten çizilen kutuları gösterir. Bu fixture’da kutu-kutu geometrik kesişim 0.", 18, GOLD)
    text(d, (28, 1199), "Kullanıcı bildirimindeki örtüşme sınıfı ayrıdır. Burada kanıtlanan sorun, bağlam sıkışması ve sessiz elemedir.", 16, SUB)
    image.save(ROOT / "boards/activity-evidence.png", optimize=True)

    image, d = board("AG-01 sanat hedefi | Güncel GENESIS",
                     "Sol: onaylı illüstrasyon    Sağ: gerçek oyun, ilgili işlev ve en yakın bakış eşlendi", 1618)
    pairs = [
        ("four-bases-comparison", "art-silicon-mechanical", "Dört bazda özgün hacim / silisyum mekaniği"),
        ("surface-refinement-carbon-water", "art-axial", "Karbon/su kara / temel, temas ve rölyef"),
        ("land-subsea-day-night", "art-foreign-boron-water", "Sualtı / taşıyıcı, ışık ve derinlik"),
        ("bio-lens-hardware-sheet", "art-boron-organic", "Biyo optik / model ile parça ölçeği"),
        ("bilim2-observation-ui-863x360", "yersecc-y7-moon-part-863x360", "Gözlem / gerçek kısmi görüş"),
        ("research-tree-refinement", "land-science", "Üç ağaç / okunabilir rota ve odak"),
    ]
    for i, (ref, frame, label) in enumerate(pairs):
        y = 111 + i * 244
        text(d, (29, y), label, 21, bold=True)
        place(image, concept(ref), 28, y + 33, 662, 189)
        place(image, raw(frame), 723, y + 33, 662, 189)
    text(d, (28, 1580), "AG illüstrasyonları oyun rasteri değildir. Sağda sanat/gözlem fixture’ı ve gerçek doğal bilim ekranı ayrı kayıtlıdır.", 16, SUB)
    image.save(ROOT / "boards/ag01-vs-current.jpg", quality=91, optimize=True)

    image, d = board("Güncel malzeme ve modül ölçeği",
                     "Gerçek renderer · ortak arazide sanat fixture’ı · koşullar scenes.json içinde", 1236)
    bases = [("carbon", "Karbon"), ("silicon", "Silisyum"), ("boron", "Bor"), ("carbonSilicon", "Melez")]
    for i, (key, label) in enumerate(bases):
        y = 111 + i * 208
        text(d, (29, y), label, 19, bold=True)
        for column, mode in enumerate(["mechanical", "organic"]):
            x = 28 + column * 700
            crop = raw(f"art-{key}-{mode}").crop((235, 84, 628, 290))
            place(image, crop, x, y + 25, 655, 160)
            text(d, (x + 8, y + 175), ["MEKANİK", "BİYOORGANİK"][column], 15, GOLD)
    for i, count in enumerate([1, 3, 5, 10, 15]):
        x = 28 + i * 276
        place(image, raw(f"growth-{count}").crop((305, 85, 570, 275)), x, 990, 264, 176)
        text(d, (x + 8, 1174), f"{count} modül", 18, GOLD)
    image.save(ROOT / "boards/art-matrix.jpg", quality=92, optimize=True)


def card(d, box, fill="#192a32", outline="#48606b", radius=12):
    d.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=2)


def glyph(d, p, kind, col=GOLD):
    x, y = p
    def line(points):
        d.line([(x + a, y + b) for a, b in points], fill=col, width=2, joint="curve")
    if kind == "Maden":
        line([(-9, 9), (7, -7)]); line([(-10, -5), (-3, -9), (5, -8), (10, -4)])
    elif kind == "Gözlemevi":
        d.arc((x-9, y-10, x+10, y+6), 10, 180, fill=col, width=2)
        line([(-2, 4), (5, 9), (-5, 9)]); line([(1,-3),(7,-9)])
    elif kind == "Tarım":
        line([(0,9),(0,-9)]); line([(-7,-7),(0,-3),(7,-7)]); line([(-8,0),(0,4),(8,0)])
    elif kind == "Enerji":
        line([(3,-10),(-7,1),(0,1),(-2,10),(8,-2),(1,-2),(3,-10)])
    elif kind == "Lojistik":
        line([(-8,-6),(8,-6),(8,7),(-8,7),(-8,-6),(0,-2),(8,-6)]); line([(0,-2),(0,7)])
    elif kind == "Yaşam":
        line([(-9,-1),(0,-9),(9,-1),(7,-1),(7,8),(-7,8),(-7,-1)])
    elif kind == "Sanayi":
        d.arc((x-8,y-8,x+8,y+8),0,360,fill=col,width=3)
        line([(-10,-10),(10,10)]); line([(10,-10),(-10,10)])
    else:
        line([(-7,7),(-5,-3),(0,-9),(5,-3),(7,7),(-7,7)])


def marker(d, x, y, kind, status, selected=False):
    d.ellipse((x-22,y-22,x+22,y+22), fill="#17272e", outline=GOLD, width=3 if selected else 2)
    glyph(d,(x,y),kind)
    d.ellipse((x+11,y-25,x+28,y-8), fill="#111b21", outline=status[1], width=2)
    text(d,(x+15,y-24),status[0],12,status[1],True)


def landscape(d, x, y, width, height, night=False):
    sky = "#263a49" if not night else "#141f32"
    d.rectangle((x,y,x+width,y+height),fill=sky)
    top = y+int(height*.67)
    for i, c in enumerate((["#364d50", "#455c57", "#55654e"] if not night else ["#222d42", "#2b3a48", "#37474d"])):
        points=[(x+j,top-25+i*14+round(37*((j-width*.49)/(width*.55))**2+8*math.sin(j*.024+i))) for j in range(0,width+1,4)]
        d.polygon(points+[(x+width,y+height),(x,y+height)],fill=c)


ACTIVE, STOP, WORK, ALERT = ("✓",BRIGHT), ("Ⅱ",MUTE), ("◷",GOLD), ("!",WARN)


def proposals():
    im,d=board("ÖNERİ MOCKUP — uygulanmadı", "Faaliyet / yakın · 863×360 örnek kompozisyon · sayılar ve durumlar temsili", 620, 1040)
    landscape(d,28,115,984,380)
    text(d,(46,129),"Home   /   Yüzey",18,GOLD,True);text(d,(850,129),"Faaliyet  AÇIK",17,GOLD,True)
    marks=[
        (137,274,181,392,"Tarım",ACTIVE),(240,243,268,371,"Enerji",STOP),
        (356,222,366,353,"Maden",ACTIVE),(476,214,471,353,"Sanayi",ALERT),
        (583,233,563,359,"Gözlemevi",WORK),(653,286,627,381,"Lojistik",ALERT),
    ]
    for x,y,ax,ay,role,status in marks:
        d.line([(x,y),(ax,ay)],fill="#d1bda0",width=2)
        d.ellipse((ax-5,ay-5,ax+5,ay+5),fill="#f3d79f")
        d.polygon([(ax-17,ay+10),(ax-12,ay-3),(ax+14,ay-3),(ax+20,ay+10)],fill="#929c83",outline="#405250")
        marker(d,x,y,role,status,selected=role=="Maden")
    card(d,(690,204,984,389))
    text(d,(708,220),"Maden kompleksi",21,INK,True)
    text(d,(708,260),"✓  Bakır +3 t/sa",20,BRIGHT)
    text(d,(708,294),"Son tamamlanan saat",15,SUB)
    text(d,(708,322),"Plan ≈ +2 t/sa   ·   Yeraltı",15,SUB)
    text(d,(708,354),"2 modül   ›   İşlev ayrıntısı",16,GOLD,True)
    text(d,(30,519),"✓  Çalışıyor     Ⅱ  Kapalı     ◷  İnşa     !  Engel / bekliyor",20,INK)
    text(d,(30,562),"İşlev dairede, durum köşede. Dokunma hedefi en az 44 CSS px. İşaretler panel alanına giremez.",15,SUB)
    im.save(ROOT/"mockups/activity-near.png", optimize=True)

    im,d=board("ÖNERİ MOCKUP — uygulanmadı", "Faaliyet / uzak · 640×360 örnek kompozisyon · sayaçlar temsili", 620, 1040)
    landscape(d,28,115,984,376,True)
    text(d,(46,129),"Home   /   Sektörler",18,GOLD,True);text(d,(850,129),"Faaliyet  AÇIK",17,GOLD,True)
    for x,y,ay,a,b,n in [(171,259,376,"Tarım","Yaşam",8),(402,202,355,"Maden","Enerji",7),(649,246,370,"Sanayi","Lojistik",9)]:
        d.line([(x+30,y+78),(x+30,ay)],fill=GOLD,width=2)
        d.ellipse((x+25,ay-5,x+35,ay+5),fill=GOLD)
        card(d,(x-54,y,x+137,y+78),outline=GOLD if x==402 else "#607e85")
        glyph(d,(x-31,y+24),a);glyph(d,(x+22,y+24),b)
        text(d,(x-17,y+15),"3",16,INK);text(d,(x+36,y+15),"2",16,INK)
        text(d,(x-38,y+48),f"{n} toplam   +{n-5} diğer",15,SUB,True)
    marker(d,456,324,"Gözlemevi",WORK,True)
    card(d,(757,362,984,467))
    text(d,(772,377),"Sektör 2 · 7 yapı",15,INK,True)
    text(d,(772,402),"Gözlemevi seçili",15,GOLD)
    text(d,(772,429),"Diğer işlevleri aç  ›",15,SUB)
    text(d,(30,519),"7 toplam = 3 maden + 2 enerji + 2 diğer. Seçili gözlemevi, ‘diğer’ grubuna dahildir.",18,INK)
    text(d,(30,562),"Panel daraltırsa sayaç, yakın güvenli yuvaya taşınır; dokununca gruptaki yapıların listesi açılır.",15,SUB)
    im.save(ROOT/"mockups/activity-far.png", optimize=True)

    im,d=board("ÖNERİ MOCKUP — uygulanmadı",
               "AG-03 ilk dilim · aynı doğal karbon/su arazisinde iki işlev, iki üretim kimliği", 1250)
    pairs = [
        ("Gündüz · Faaliyet OFF", False, False),
        ("Gündüz · Faaliyet ON", False, True),
        ("Gece · Faaliyet OFF", True, False),
        ("Gece · Faaliyet ON", True, True),
    ]
    for i,(label,night,on) in enumerate(pairs):
        x=28+(i%2)*699
        row=(i//2)*482
        text(d,(x,120+row),label,23,INK,True)
        landscape(d,x,160+row,665,392,night)
        for j,(role,organic) in enumerate([("Maden",False),("Gözlemevi",False),("Maden",True),("Gözlemevi",True)]):
            a=x+65+j*160
            y=421+row
            edge="#35433f" if not night else "#49585b"
            base="#839080" if not organic else "#827460"
            light="#e0b878" if not organic else "#b2d1b2"
            d.ellipse((a-47,y-4,a+48,y+17), fill="#2c3836")
            if organic:
                d.rounded_rectangle((a-40,y-40,a+40,y+4),radius=24,fill=base,outline=edge,width=2)
                for rib in (-27,-12,4,20):
                    d.arc((a+rib-13,y-33,a+rib+14,y+3),235,355,fill="#a69980",width=2)
            else:
                d.polygon([(a-45,y+1),(a-37,y-34),(a-13,y-45),(a+27,y-38),(a+43,y-16),(a+42,y+1)],fill=base,outline=edge)
                d.line([(a-32,y-19),(a-8,y-34),(a+31,y-29)],fill="#a8ad94",width=2)
            d.rounded_rectangle((a-17,y-22,a+13,y-17),radius=2,fill=light if j!=2 else "#46545a")
            if role=="Gözlemevi":
                d.line([(a,y-38),(a+9,y-65)],fill=base,width=6)
                d.arc((a-16,y-96,a+43,y-52),20,160,fill=light,width=4)
            else:
                d.line([(a-2,y-34),(a-2,y-83),(a+11,y-80),(a+11,y-43)],fill=edge,width=5)
            if on:
                d.line([(a,y-86),(a,265+row)],fill=GOLD,width=1)
                marker(d,a,249+row,role,ACTIVE if j!=2 else STOP)
            text(d,(a-56,470+row),role,16,INK,True)
            text(d,(a-56,500+row),"Biyoorganik" if organic else "Mekanik",15,SUB)
    text(d,(28,1064),"Maden: sondaj hareketi yalnız gerçek kazıda. Duran biyomadende ışık söner.",20,GOLD)
    text(d,(28,1099),"Gözlemevi: optik hareket yalnız hedef takibinde. Gerçek menzil ve görünür yay değişmez.",20,INK)
    text(d,(28,1135),"Orta LOD: siluet + tek pencere izi. Uzak LOD: statik yapı silueti ve Faaliyet grubu.",18,SUB)
    text(d,(28,1170),"Gece zemin ve silüet seçilebilir kalır. Çizim, simülasyon ve kapsam doğrulaması sonraki işe aittir.",18,SUB)
    im.save(ROOT/"mockups/ag03-slice.png", optimize=True)


if __name__ == "__main__":
    evidence()
    proposals()
