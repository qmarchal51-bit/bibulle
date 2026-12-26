"""Génère de petits livres de test (CBZ, CBR, PDF) dans tests/out."""
import os, shutil, subprocess, zipfile, colorsys, zlib
from PIL import Image, ImageDraw, ImageFont
out = os.path.join(os.path.dirname(__file__), 'out'); shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
def page(title, n, hue, size=(1000, 1500)):
    c = lambda l, s=.55: tuple(int(255*x) for x in colorsys.hls_to_rgb(hue, l, s))
    im = Image.new('RGB', size, c(.92)); d = ImageDraw.Draw(im); w, h = size
    if n == 0:
        im.paste(c(.35), (0, 0, w, h)); d.ellipse((w*.15, h*.35, w*.85, h*.82), fill=c(.6, .8)); d.polygon([(w*.5,h*.42),(w*.3,h*.75),(w*.7,h*.75)], fill=c(.2))
        d.multiline_text((60, 80), title.replace(' ', '\n'), font=ImageFont.load_default(130), fill='white')
    else:
        for k, box in enumerate([(40,40,w-40,h*.34),(40,h*.36,w*.48,h*.66),(w*.5,h*.36,w-40,h*.66),(40,h*.68,w-40,h-40)]):
            d.rectangle(box, fill=c(.45+.1*k), outline='black', width=6)
        d.text((w*.42, h*.45), str(n+1), font=ImageFont.load_default(200), fill='black')
    return im
def pages(t, n, hue, d, wide=()):
    os.makedirs(d); r = []
    for i in range(n):
        f = f'{d}/page{i+1}.jpg'; page(t, i, hue, (2000, 1500) if i in wide else (1000, 1500)).save(f, quality=85); r.append(f)
    return r
def cbz(name, t, n, hue, info=None, wide=()):
    with zipfile.ZipFile(f'{out}/{name}', 'w', zipfile.ZIP_DEFLATED) as z:
        for f in pages(t, n, hue, f'{out}/tmp', wide): z.write(f, 'x/'+os.path.basename(f))
        if info: z.writestr('ComicInfo.xml', info)
    shutil.rmtree(f'{out}/tmp')
def cbr(name, t, n, hue, *opt):
    pages(t, n, hue, f'{out}/tmp'); subprocess.check_call(['rar', 'a', '-idq', '-ep', *opt, f'{out}/a.rar', f'{out}/tmp/*.jpg'.replace('*.jpg','')]); os.rename(f'{out}/a.rar', f'{out}/{name}'); shutil.rmtree(f'{out}/tmp')
cbz('Le Phare - T01 - Marée basse (2019).cbz', 'Le Phare', 12, .55, wide=(5,))
cbz('Phare (Le) T02.cbz', 'Le Phare II', 5, .6)
cbz('le phare tome 3.cbz', 'Le Phare III', 5, .65)
cbz('Kitsune v01 (Digital).cbz', 'Kitsune', 8, .02, '<ComicInfo><Series>Kitsune no Mori</Series><Number>1</Number><Writer>A. Mori</Writer><Manga>YesAndRightToLeft</Manga><Summary>Un renard veille sur la forêt.</Summary></ComicInfo>')
cbr('Captain Orbit 001 (2015).cbr', 'Captain Orbit', 6, .78)
cbr('Captain Orbit 002.cbr', 'Captain Orbit 2', 6, .85, '-s')
os.rename(f'{out}/le phare tome 3.cbz', f'{out}/le phare tome 3.cbr')  # ZIP mal nommé
for i, t in enumerate(['Rouge Désert', 'Sable Noir', 'Tempête', 'Vertige', 'Zénith']): cbz(f'{t}.cbz', t, 3, (i*.21) % 1)
ims = [page('Carnets', i, .3) for i in range(4)]; ims[0].save(f'{out}/Carnets de voyage.pdf', save_all=True, append_images=ims[1:])
open(f'{out}/Abîmé 01.cbz', 'wb').write(b'PK\x03\x04' + os.urandom(5000))
