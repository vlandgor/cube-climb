#!/usr/bin/env python3
"""Renders every icon and splash image from art.py.

Needs rsvg-convert (librsvg) and Pillow. Run from the repo root:  python3 tools/icons/make.py
Writes the Android launcher icons (adaptive + legacy + themed monochrome), the splash
images, the web favicon and the Play Store icon.
"""
import os, subprocess, tempfile, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import art

RES = "android/app/src/main/res"
DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
BG = (11, 14, 20)                                   # #0b0e14, the game's background

def render(svg, w, h=None):
    h = h or w
    with tempfile.NamedTemporaryFile("w", suffix=".svg", delete=False) as f:
        f.write(svg); path = f.name
    out = path + ".png"
    subprocess.run(["rsvg-convert", "-w", str(w), "-h", str(h), path, "-o", out], check=True)
    im = Image.open(out).convert("RGBA"); os.remove(path); os.remove(out)
    return im

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, optimize=True)

for d, k in DENS.items():
    # adaptive icon layers: 108dp
    s = round(108 * k)
    save(render(art.FG(), s), f"{RES}/mipmap-{d}/ic_launcher_foreground.png")
    save(render(art.BG(), s), f"{RES}/mipmap-{d}/ic_launcher_background.png")
    save(render(art.MONO(), s), f"{RES}/mipmap-{d}/ic_launcher_monochrome.png")
    # legacy icons for Android 7 and older launchers: 48dp, the visible 72dp of the canvas
    s = round(48 * k)
    save(render(art.FULL("squircle", view="0 0 108 108").replace('viewBox="0 0 108 108"', 'viewBox="18 18 72 72"'), s),
         f"{RES}/mipmap-{d}/ic_launcher.png")
    save(render(art.FULL("circle", view="0 0 108 108").replace('viewBox="0 0 108 108"', 'viewBox="18 18 72 72"'), s),
         f"{RES}/mipmap-{d}/ic_launcher_round.png")
    # Android 12+ splash icon: 288dp canvas, content inside the 192dp circle
    save(render(art.SPLASH(), round(288 * k)), f"{RES}/drawable-{d}/splash_icon.png")

# legacy splash (Android 11 and older): the game's background with the icon in the middle
SPLASH = {"port-mdpi": (320, 480), "port-hdpi": (480, 800), "port-xhdpi": (720, 1280),
          "port-xxhdpi": (960, 1600), "port-xxxhdpi": (1280, 1920),
          "land-mdpi": (480, 320), "land-hdpi": (800, 480), "land-xhdpi": (1280, 720),
          "land-xxhdpi": (1600, 960), "land-xxxhdpi": (1920, 1280), "": (480, 320)}
for q, (w, h) in SPLASH.items():
    im = Image.new("RGBA", (w, h), BG + (255,))
    s = round(min(w, h) * 0.9)
    fg = render(art.SPLASH(), s)
    im.alpha_composite(fg, ((w - s) // 2, (h - s) // 2))
    save(im.convert("RGB"), f"{RES}/drawable{'-' + q if q else ''}/splash.png")

# Play Store icon: 512x512, full bleed (Play rounds the corners itself)
full = art.FULL(None, view="18 18 72 72")
save(render(full, 512).convert("RGB"), "store/icon-512.png")
# Play Store feature graphic, 1024x500: the icon's scene (the cube leaping in a dark-zone spotlight)
# on the right, the name on the left. no other words, so one image serves every store language
def feature():
    def tile(cx, top, col, op, w=92, h=22):
        return f'<rect x="{cx-w/2}" y="{top}" width="{w}" height="{h}" rx="{h/2}" fill="{col}" opacity="{op}"/>'
    stars = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity="{a}"/>'
                    for x, y, r, a in ((60, 60, 2, .35), (980, 70, 2, .3), (520, 40, 1.6, .3),
                                       (880, 450, 2, .25), (420, 470, 1.6, .2), (300, 90, 1.5, .25)))
    tiles = (tile(560, 430, "#5ad1a8", .3) + tile(640, 370, "#5ad1a8", .55) + tile(720, 310, "#5ad1a8", .9)
             + tile(800, 250, "#7f8fae", .6) + tile(880, 190, "#7f8fae", .35) + tile(960, 130, "#7f8fae", .2)
             + tile(1040, 70, "#7f8fae", .1))
    font = 'font-family="Inter Display, Inter, Noto Sans, Roboto, DejaVu Sans, sans-serif" font-weight="900"'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="500" viewBox="0 0 1024 500">
<defs><radialGradient id="bg" cx="737" cy="200" r="563" gradientUnits="userSpaceOnUse" gradientTransform="translate(737 200) scale(1 .667) translate(-737 -200)">
<stop offset="0" stop-color="#2b3d70"/><stop offset=".55" stop-color="#0e1322"/><stop offset="1" stop-color="#05070b"/></radialGradient>
<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="16"/></filter></defs>
<rect width="1024" height="500" fill="#05070b"/><rect width="1024" height="500" fill="url(#bg)"/>{stars}{tiles}
<rect x="739" y="235" width="122" height="52" rx="26" fill="none" stroke="#5ad1a8" stroke-opacity=".7" stroke-width="5"/>
<path d="M722 304 Q722 230 726 190" fill="none" stroke="#cfe0ff" stroke-opacity=".45" stroke-width="7"
 stroke-linecap="round" stroke-dasharray="0.1 17"/>
<g transform="rotate(13 740 120)">
<rect x="684" y="64" width="112" height="112" rx="23" fill="#4b8bff" opacity=".6" filter="url(#glow)"/>
<rect x="684" y="64" width="112" height="112" rx="23" fill="#4b8bff"/>
<rect x="684" y="153.6" width="112" height="22.4" rx="11.2" fill="#000" opacity=".1"/>
<rect x="698" y="78" width="84" height="14" rx="7" fill="#fff" opacity=".88"/></g>
<text x="70" y="248" {font} font-size="112" fill="#f2f5fb" letter-spacing="-2">Cube</text>
<text x="70" y="354" {font} font-size="112" fill="#5ad1a8" letter-spacing="-2">Climb</text>
</svg>'''
save(render(feature(), 1024, 500).convert("RGB"), "store/feature-graphic-1024x500.png")

# web favicon
os.makedirs("public", exist_ok=True)
open("public/icon.svg", "w").write(art.FULL("squircle", view="18 18 72 72"))
print("icons and splash written")
