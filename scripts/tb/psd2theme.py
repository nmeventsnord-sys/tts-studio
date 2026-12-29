"""PSD TemplatesBooth -> format de thème Time To Smile (fond PNG à trous transparents + textes éditables)."""
import json, re, sys
from PIL import Image
from psd_tools import PSDImage

def family(ps):
    base = re.sub(r'-(Regular|Bold|Italic|Light|Medium|SemiBold|Black|Thin|ExtraBold|BoldItalic)$', '', ps)
    return re.sub(r'(?<=[a-z])(?=[A-Z])', ' ', base)

def hexcol(style):
    try:
        v = style['FillColor']['Values']; a, r, g, b = [float(x) for x in v]
        return '#%02x%02x%02x' % (round(r*255), round(g*255), round(b*255))
    except Exception: return '#1a1410'

def convert_psd(path, out_png):
    psd = PSDImage.open(path); W, H = psd.size
    holes, texts, pixels = [], [], []
    def walk(layers, ctx):
        for l in layers:
            if not l.visible: continue
            if l.is_group(): walk(l, l.name if l.name in ('Bg', 'Photo', 'Overlay') else ctx); continue
            if ctx == 'Photo': holes.append(l.bbox); continue
            if l.kind == 'type': texts.append(l); continue
            pixels.append((ctx, l))
    walk(psd, None)
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for ctx, l in [p for p in pixels if p[0] == 'Bg']:
        canvas.alpha_composite(l.composite().convert('RGBA'), (l.left, l.top))
    for (x0, y0, x1, y1) in holes:  # trous photo transparents
        canvas.paste((0, 0, 0, 0), (x0, y0, x1, y1))
    for ctx, l in [p for p in pixels if p[0] != 'Bg']:
        canvas.alpha_composite(l.composite().convert('RGBA'), (l.left, l.top))
    if out_png.endswith('.webp'): canvas.save(out_png, 'WEBP', quality=88, method=5)
    else: canvas.save(out_png, optimize=True)
    defs = []
    for l in texts:
        st = l.engine_dict['StyleRun']['RunArray'][0]['StyleSheet']['StyleSheetData']
        scale = float(l.transform[3]) if l.transform else 1.0
        fonts = [str(f['Name']).strip("'") for f in l.resource_dict['FontSet']]
        ps = fonts[int(st.get('Font', 0))]
        txt = l.text.strip()
        role = 'other'
        if re.search(r'templatesbooth', txt, re.I): txt = '#VotreHashtag'
        if re.search(r'\d{2}[./]\d{2}|\d{4}', txt): role = 'date'
        x0, y0, x1, y1 = l.bbox
        defs.append({'t': txt, 'x': round((x0 + x1) / 2 / W, 4), 'y': round((y0 + y1) / 2 / H, 4),
                     'sz': round(float(st.get('FontSize', 40)) * scale), 'c': hexcol(st), 'f': family(ps),
                     'ls': int(st.get('Tracking', 0)), 'r': role})
    return {'w': W, 'h': H, 'holes': [[a, b, c - a, d - b] for a, b, c, d in holes], 'def': defs,
            'fonts': sorted({d['f'] for d in defs})}

if __name__ == '__main__':
    print(json.dumps(convert_psd(sys.argv[1], sys.argv[2]), ensure_ascii=False, indent=1))
