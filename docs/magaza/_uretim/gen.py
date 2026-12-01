import json, sys
K = sys.argv[1]; RAW = K.replace('/kom', '/cek/raw')
FR = json.load(open(K + '/frames.json'))
STATUS_SVG = '''<svg class="sig" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>
<svg class="wifi" viewBox="0 0 16 12"><path d="M8 2.3c2.3 0 4.4.9 6 2.4l1.1-1.2A10.2 10.2 0 0 0 8 .6 10.2 10.2 0 0 0 .9 3.5L2 4.7a8.6 8.6 0 0 1 6-2.4zm0 3.3c1.4 0 2.7.5 3.7 1.4l1.1-1.2A7.3 7.3 0 0 0 8 3.9c-1.9 0-3.6.7-4.8 1.9L4.3 7A5.6 5.6 0 0 1 8 5.6zm0 3.3c.6 0 1.1.2 1.5.5L8 11l-1.5-1.6c.4-.3.9-.5 1.5-.5z"/></svg>
<span class="bat"><i></i></span>'''
CSS = open(K + '/stil.css').read()
for dev in ['phone', 'ipad', 'play']:
  for f in FR:
    if dev == 'ipad' and not f.get('ipad'): continue
    shot = f"file://{RAW}/{f['id']}{'-ipad' if dev=='ipad' else ''}.png"
    cls = 'phone play' if dev=='play' else dev
    _=""
    extra = ''
    for o in f.get('ekler', []):
      if dev == 'ipad' and o.get('phoneOnly'): continue
      if o['t'] == 'img': extra += f'<img class="ek {o.get("c","")}" src="{K}/{o["src"]}" style="{o["st"]}">'
      if o['t'] == 'crop':
        x,y,w,h = o['r']; sc = o.get('s', 2.6); k=900/440
        L = 210 + (x+w/2)*k - w*sc/2; T = 902 + (y+h/2)*k - h*sc/2
        o['st'] = f'left:{L:.1f}px;top:{T:.1f}px'
        extra += f'<div class="crop" style="{o["st"]};width:{w*sc}px;height:{h*sc}px;background-image:url({shot});background-size:{440*sc}px auto;background-position:-{x*sc}px -{(y)*sc}px;border-radius:{o.get("br",28)*sc}px"></div>'
      if o['t'] == 'html': extra += o['h']
    h = f'''<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>{CSS}</style></head>
<body class="{cls} {f.get('tema','')}"><div class="bg"><b class="g1"></b><b class="g2"></b><b class="g3"></b><div class="grid"></div><div class="beam"></div></div>
<header><img class="logo" src="{K}/obihub-logo-beyaz.svg"><h1>{f['b']}</h1><p>{f['a']}</p></header>
<div class="stage"><div class="dev"><div class="scr"><div class="sb"><span class="tm">9:41{'<em>Sal 1 Ara</em>' if dev=='ipad' else ''}</span>{'<span class="isl"></span>' if dev!='ipad' else ''}<span class="ic">{STATUS_SVG}</span></div><img class="shot" src="{shot}">{'<div class=scrim></div>' if 'class="crop"' in extra else ''}</div></div>
{extra}</div></body></html>'''
    open(f"{K}/out-{dev}-{f['id']}.html", 'w').write(h)
