"""Pack Photoshop TemplatesBooth (zip « <pack>-photoshop.zip ») -> thème Time To Smile.

Usage : python3 pack2theme.py <zip> <post_id> <titre> <dossier_sortie>
Garde les PSD RGB principaux (2x6 = marque-page double, 4x6 = portrait 10×15, 6x4 = paysage 10×15),
ignore CMYK, Single Strip et 5x5 (carré). Écrit <sortie>/<post>/<clé>.webp + theme.json.
"""
import json, os, re, sys, zipfile, io
sys.path.insert(0, os.path.dirname(__file__))
from psd2theme import convert_psd

ORDRE = {'2x6': 0, '4x6': 1, '6x4': 2}
LIB = {'2x6': 'Marque-page', '4x6': 'Portrait 10×15', '6x4': 'Paysage 10×15'}


def main(zpath, post, titre, out):
    os.makedirs(os.path.join(out, post), exist_ok=True)
    z = zipfile.ZipFile(zpath)
    noms = [n for n in z.namelist() if re.search(r'/RGB/(2x6|4x6|6x4) \d+\.psd$', n)]
    noms.sort(key=lambda n: (ORDRE[re.search(r'(2x6|4x6|6x4)', n).group(1)], n))
    fmts, fonts = {}, set()
    for n in noms:
        kind, num = re.search(r'(2x6|4x6|6x4) (\d+)\.psd$', n).groups()
        key = f'tb{kind.replace("x", "")}-{num}'
        try:
            d = convert_psd(io.BytesIO(z.read(n)), os.path.join(out, post, key + '.webp'))
        except Exception as e:  # un PSD illisible n'arrête pas le pack
            print('ERREUR', n, e, file=sys.stderr); continue
        nb = len(d['holes'])
        fmts[key] = {'w': d['w'], 'h': d['h'], 'holes': d['holes'], 'def': d['def'], 'src': f'{key}.webp',
                     'lbl': f"{LIB[kind]} · {nb} photo{'s' if nb > 1 else ''}",
                     'dim': '2×6 · imprimé en double' if kind == '2x6' else ('4×6' if kind == '4x6' else '6×4')}
        fonts |= set(d['fonts'])
    json.dump({'post': post, 'titre': titre, 'fmts': fmts, 'fonts': sorted(fonts)},
              open(os.path.join(out, post, 'theme.json'), 'w'), ensure_ascii=False)
    print(post, len(fmts), 'formats', sorted(fonts))


if __name__ == '__main__':
    main(*sys.argv[1:5])
