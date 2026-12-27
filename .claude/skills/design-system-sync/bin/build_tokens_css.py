"""Compile the artifact's project/tokens.json into project/tokens.css.

Usage: python3 build_tokens_css.py <tokens.json> <out tokens.css>
Follows format.md "tokens.css as compiled". Line 1 must stay "/* <name> — generated from tokens.json */"
so the page takes the file over the next time someone saves.
shortcut: handles the families this system uses (color, shadow, spacing, radius, size, one type group);
add a family here before adding it to tokens.json.
"""
import json, re, sys

t = json.load(open(sys.argv[1]))
themes = [x['id'] for x in t['color']['themes']]


def cv(v):
    m = re.fullmatch(r'\{(.+)\}', v)
    return f'var(--{m.group(1)})' if m else v


L = [f"/* {t['name']} — generated from tokens.json */", f':root, [data-theme="{themes[0]}"] {{']
for c in t['color']['tokens']:
    L.append(f"  --{c['name']}: {cv(c['value'][themes[0]])}; /* {c['usage']} */")
for s in t.get('shadow', {}).get('tokens', []):
    L.append(f"  --{s['name']}: {s['value']}; /* {s['usage']} */")
L.append('}')
for th in themes[1:]:
    L.append(f'[data-theme="{th}"] {{')
    for c in t['color']['tokens']:
        v = c['value'].get(th)
        if v is not None:
            L.append(f"  --{c['name']}: {cv(v)};")
    L.append('}')
L.append(':root {')
for fam in ('spacing', 'radius', 'size'):
    for x in t.get(fam, {}).get('tokens', []):
        L.append(f"  --{x['name']}: {x['value']}; /* {x['usage']} */")
for k, v in t['type']['families'].items():
    L.append(f'  --font-{k}: {v};')
styles = [s for g in t['type']['groups'] for s in g['styles']]
for s in styles:
    lh = f"/{s['lineHeight']}" if 'lineHeight' in s else ''
    L.append(f"  --text-{s['name']}: {s['fontWeight']} {s['fontSize']}{lh} var(--font-sans); /* {s['usage']} */")
L.append('}')
for s in styles:
    L += [f".{s['name']} {{", '  font-family: var(--font-sans);', f"  font-size: {s['fontSize']};"]
    if 'lineHeight' in s:
        L.append(f"  line-height: {s['lineHeight']};")
    L += [f"  font-weight: {s['fontWeight']};", '  letter-spacing: 0;', '}']
assert '*/' not in ''.join(x.get('usage', '') for x in t['color']['tokens'] + styles), 'usage text would close a CSS comment'
open(sys.argv[2], 'w').write('\n'.join(L) + '\n')
print(len(L), 'lines')
