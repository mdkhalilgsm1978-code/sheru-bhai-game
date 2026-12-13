#!/usr/bin/env python3
"""Build single-file SheruBhai-Play.html with all assets inlined."""
import base64, json, pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
WWW = ROOT / 'www'
def datauri(p):
    mime = {'webp': 'image/webp', 'png': 'image/png', 'mp3': 'audio/mpeg'}[p.suffix.lstrip('.')]
    return f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()
assets = {p.stem: datauri(p) for p in sorted((WWW/'assets').glob('*.webp'))}
chant = WWW/'assets'/'sheru-chant.mp3'
if chant.exists():
    assets['sheru-chant'] = datauri(chant)
html = (WWW/'index.html').read_text()
css = (WWW/'css/style.css').read_text()
css = css.replace('url("../assets/home-bg.webp")', f'url("{assets["home-bg"]}")')
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n'+css+'\n</style>')
html = html.replace('href="assets/icon-512.png"', 'href="'+datauri(WWW/'assets/icon-512.png')+'"')
inject = '<script>window.SB_ASSETS=' + json.dumps(assets) + ';</script>\n'
for m in re.findall(r'<script src="(js/[^"]+)"></script>', html):
    code = (WWW/m).read_text()
    block = (inject if m == 'js/assets.js' else '') + '<script>\n'+code+'\n</script>'
    html = html.replace(f'<script src="{m}"></script>', block)
out = pathlib.Path.home()/'workspace/your_files/SheruBhai-Play.html'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(html)
print('bundle', out, out.stat().st_size, 'assets', len(assets))
