"""Build components/bundle.css for the Salad Bowl design system artifact from apps/web CSS, and list the app icons.

Usage: python3 build_css.py <apps/web/src> <out bundle.css> <out icons.json>
Class names become "<Module>-<class>"; `composes` is dropped (previews put both classes in the HTML).
Tokens are re-declared on .sb, and the 820px rules also apply inside .sb-narrow.
shortcut: MODS and the token regexes follow today's file layout; update them when a module or tokens.css changes shape.
"""
import os, re, sys, json
SRC, OUT, ICONS_OUT = sys.argv[1], sys.argv[2], sys.argv[3]
MODS = [('Ui','common/ui'),('Field','common/Field'),('Select','common/Select'),('Seg','common/Segmented'),
 ('Tabs','common/Tabs'),('Opt','common/OptionButton'),('Ov','common/Overlay'),('Bs','common/BottomSheet'),
 ('Dtp','common/DateTimePicker'),('Mp','common/MonthPicker'),('Step','common/Stepper'),('Money','common/MoneyField'),
 ('Cl','common/CardList'),('Dt','common/DataTable'),('Up','imports/UploadForm'),('Day','transactions/TransactionDayHeader'),
 ('Help','common/HelpButton'),('App','app/AppLayout')]
NARROW = '(max-width: 820px)'

def strip_comments(s): return re.sub(r'/\*.*?\*/', '', s, flags=re.S)

def parse(s):
    """[(prelude, body)] where body is str (decls) or list (nested)"""
    out, i, n = [], 0, len(s)
    while i < n:
        j = s.find('{', i)
        if j < 0: break
        prelude = s[i:j].strip()
        depth, k = 1, j + 1
        while depth:
            if s[k] == '{': depth += 1
            elif s[k] == '}': depth -= 1
            k += 1
        inner = s[j+1:k-1]
        if prelude.startswith(('@media', '@supports')): out.append((prelude, parse(inner)))
        else: out.append((prelude, inner))
        i = k
    return out

def rename_sel(sel, mod):
    return re.sub(r'\.(?=[A-Za-z_])([A-Za-z_][\w-]*)', lambda m: f'.{mod}-{m.group(1)}', sel)

def decls(body):
    parts = [d.strip() for d in body.split(';') if d.strip() and not d.strip().startswith('composes')]
    return '; '.join(parts) + ';' if parts else ''

def emit(rules, mod, prefix=''):
    lines = []
    for pre, body in rules:
        if isinstance(body, list):
            inner = emit(body, mod, prefix)
            lines.append(f'{pre} {{\n' + '\n'.join('  ' + l for l in inner) + '\n}')
            if pre == f'@media {NARROW}':
                lines += emit(body, mod, '.sb-narrow ')
        elif pre.startswith('@keyframes'):
            lines.append(f'{pre} {{ {body.strip()} }}')
        else:
            d = decls(body)
            if not d: continue
            sel = ', '.join(prefix + rename_sel(p.strip(), mod) for p in pre.split(','))
            lines.append(f'{sel} {{ {d} }}')
    return lines

tok = open(f'{SRC}/styles/tokens.css').read()
light = re.search(r':root \{(.*?)\n\}', tok, re.S).group(1)
dark = re.search(r':root\[data-theme="dark"\] \{(.*?)\n\}', tok, re.S).group(1)
narrow_tok = re.search(r'@media \(max-width: 820px\) \{\s*:root \{(.*?)\}', tok, re.S).group(1)
out = ['/* Salad Bowl 컴포넌트 미리보기 스타일. apps/web의 tokens.css·base.css·CSS Modules를 그대로 옮겼다.',
       '   클래스 이름은 "<모듈>-<클래스>"로 바꿨고(composes는 HTML에서 두 클래스를 함께 단다), 820px 이하 규칙은 .sb-narrow 안에서도 적용한다.',
       '   값을 바꾸려면 앱 코드를 바꾸고 이 파일을 다시 만든다. */',
       '.sb {' + strip_comments(light) + '\n}',
       '[data-theme="dark"] .sb {' + strip_comments(dark) + '\n}',
       f'@media {NARROW} {{ .sb {{ {narrow_tok.strip()} }} }}',
       f'.sb.sb-narrow {{ {narrow_tok.strip()} }}',
       '.sb, .sb *, .sb *::before, .sb *::after { box-sizing: border-box; }',
       '.sb { background: var(--surface-100); color: var(--ink); font-family: var(--font-sans); font-size: var(--text-body); line-height: var(--line-height-body); }',
       '.sb h1 { margin: 0; font-size: var(--text-page-title); line-height: 26px; font-weight: 700; }',
       '.sb h2 { margin: 0; font-size: var(--text-title); line-height: 20px; font-weight: 700; }',
       '.sb p { margin-block: 0.5em; }',
       '.sb button, .sb input, .sb select, .sb textarea { font: inherit; color: inherit; }',
       '.sb :focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }',
       '.sb .num { font-variant-numeric: tabular-nums; }',
       f'.sb-narrow input:not([type="checkbox"]):not([type="radio"]), .sb-narrow textarea {{ font-size: var(--text-input); }}']
for mod, path in MODS:
    css = strip_comments(open(f'{SRC}/{path}.module.css').read())
    out.append(f'/* {path}.module.css */')
    out += emit(parse(css), mod)
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
open(OUT, 'w').write('\n'.join(out) + '\n')
# icons
ic = open(f'{SRC}/common/Icon.tsx').read()
block = ic[ic.index('const ICONS = {') + 15: ic.index('} satisfies')]
block = re.sub(r'^\s*//.*\n', '', block, flags=re.M)  # a comment line above an entry would join the previous icon
icons = {}
for m in re.finditer(r"^  '?([a-z-]+)'?: (.*?)(?=^  '?[a-z-]+'?: |\Z)", block, re.S | re.M):
    v = m.group(2).strip().rstrip(',').strip()
    if v.startswith('('): v = v[1:-1].strip()
    v = re.sub(r'</?>', '', v)
    icons[m.group(1)] = re.sub(r'\s+', ' ', v).strip()
bad = [k for k, v in icons.items() if '//' in v or '{' in v]
assert not bad, f'TSX left in icons: {bad}'
json.dump(icons, open(ICONS_OUT, 'w'), ensure_ascii=False)
print(len(out), 'lines;', len(icons), 'icons')
