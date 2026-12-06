# Cube Climb icon art, as SVG on the 108x108 adaptive-icon canvas.
# The design is drawn on a 512 grid (the full visible icon) and mapped onto the 72-unit visible
# area of the canvas (18..90). Everything that must survive any launcher mask sits inside the
# r=33 safe circle. Design: "The Leap — Dark zone": the cube mid-jump under a spotlight, the
# visited tile it left, the dim tile it will land on.
# Colours are the game's own: cube #4b8bff, visited tile #5ad1a8, tile ahead #7f8fae.

MAP = 'translate(18 18) scale(0.140625)'          # 512 design units -> 72 canvas units
SHRINK = 'translate(256 262) scale(.94) translate(-256 -256)'   # pull the scene into the safe circle

def scene(mono=False):
    """The cube has jumped off a visited tile and is heading for the next one."""
    g = lambda c: "#fff" if mono else c
    o = lambda v: 1 if mono else v
    out = []
    out.append(f'<rect x="70" y="384" width="160" height="38" rx="19" fill="{g("#5ad1a8")}" opacity="{o(.55)}"/>')
    out.append(f'<rect x="298" y="300" width="160" height="38" rx="19" fill="{g("#7f8fae")}" opacity="{o(.5)}"/>')
    out.append(f'<path d="M150 378 Q152 270 212 236" fill="none" stroke="{g("#cfe0ff")}" stroke-opacity="{o(.35)}" '
               'stroke-width="10" stroke-linecap="round" stroke-dasharray="0.1 24"/>')
    out.append('<g transform="rotate(13 284 152)">')
    if not mono:                                   # the cube's own light
        out.append('<rect x="196" y="64" width="176" height="176" rx="36" fill="#4b8bff" opacity=".55" filter="url(#glow)"/>')
    out.append(f'<rect x="196" y="64" width="176" height="176" rx="36" fill="{g("#4b8bff")}"/>')
    if not mono:
        out.append('<rect x="196" y="204" width="176" height="36" rx="18" fill="#000" opacity=".1"/>')
        out.append('<rect x="218" y="86" width="132" height="22" rx="11" fill="#fff" opacity=".88"/>')
    out.append('</g>')
    return f'<g transform="{MAP}"><g transform="{SHRINK}">' + "".join(out) + '</g></g>'

def background():
    """Dark zone: near-black with a soft spotlight around the cube, and a few faint stars.
    Drawn over the whole 108 canvas so no launcher mask ever shows an edge."""
    stars = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff" opacity="{a}"/>'
                    for x, y, r, a in ((80, 90, 2.5, .4), (450, 420, 2, .3), (430, 70, 2, .35)))
    return ('<radialGradient id="bg" cx=".55" cy=".32" r=".62">'
            '<stop offset="0" stop-color="#2b3d70"/><stop offset=".55" stop-color="#0e1322"/>'
            '<stop offset="1" stop-color="#05070b"/></radialGradient>'
            f'<g transform="{MAP}"><rect x="-131" y="-131" width="774" height="774" fill="#05070b"/>'
            '<rect x="-131" y="-131" width="774" height="774" fill="url(#bg)"/>' + stars + '</g>')

GLOW = '<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter>'

def svg(body, view="0 0 108 108", size=108, clip=None):
    c = GLOW
    if clip == "circle":
        c += '<clipPath id="c"><circle cx="54" cy="54" r="36"/></clipPath>'
        body = f'<g clip-path="url(#c)">{body}</g>'
    elif clip == "squircle":
        c += '<clipPath id="c"><rect x="18" y="18" width="72" height="72" rx="15"/></clipPath>'
        body = f'<g clip-path="url(#c)">{body}</g>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" width="{size}" height="{size}">'
            f'<defs>{c}</defs>{body}</svg>')

FG = lambda: svg(scene())
# the splash shows the icon without a mask behind it, so trim it to the circle Android 12 uses
SPLASH = lambda: svg('<clipPath id="s"><circle cx="54" cy="54" r="34"/></clipPath>'
                     '<g clip-path="url(#s)">' + scene() + '</g>')
BG = lambda: svg(background())
MONO = lambda: svg(scene(mono=True))
FULL = lambda clip=None, view="18 18 72 72": svg(background() + scene(), view=view, clip=clip)
