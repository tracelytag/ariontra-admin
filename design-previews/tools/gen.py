import re, json, os, sys
sys.path.insert(0,'.')
from h2j import parse, emit, find, findall, attr
from scope import scope_css
SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../artifacts/traclytag/src/pages/pkg') + '/'
os.makedirs(OUT+'admin',exist_ok=True); os.makedirs(OUT+'client',exist_ok=True)

HDR='''// GENERATED from design-previews/{src} (approved v5 preview) by the packages preview converter (14/12/2026).
// Sample data only, nothing is saved. When the backend phase starts, this screen is wired to real data.
/* eslint-disable */
// @ts-nocheck
'''

def comp_name(title):
    t=re.sub(r'^[0-9]+[.]\s*','',title); t=re.sub(r'[^A-Za-z0-9 ]',' ',t)
    return ''.join(w[:1].upper()+w[1:] for w in t.split()) or 'Screen'

def build(kind, file, scope):
    s=open(SRC+file).read()
    css=s[s.find('<style>')+7:s.find('</style>')]
    js=re.findall(r'<script>(.*?)</script>',s,flags=re.S)[0]
    body=s[s.find('<body'):s.rfind('</body>')]
    root=parse(body)
    bodyn=find(root,lambda n:n.tag=='body')
    sprite=find(bodyn,lambda n:n.tag=='svg' and find(n,lambda m:m.tag=='symbol') is not None)
    pv=find(bodyn,lambda n:attr(n,'class')=='pv')
    titles={attr(b,'data-s'):''.join(k for k in b.kids if isinstance(k,str)).strip() for b in findall(pv,lambda n:n.tag=='button')}
    scrs=findall(bodyn,lambda n:n.tag=='section' and (attr(n,'class') or '').split()[0:1]==['scr'])
    files=[]
    for sc in scrs:
        sid=attr(sc,'id'); title=titles.get(sid,sid); name=comp_name(title)+'Screen'
        # make every screen start hidden except via class toggling: keep original class
        jsx=emit(sc)
        fn=f'{OUT}{kind}/{sid}-{re.sub(r"[^a-z0-9]+","-",title.lower()).strip("-")}.tsx'
        open(fn,'w').write(HDR.format(src=file)+f'// Screen {sid}: {title}\nexport default function {name}() {{\n  return (\n    {jsx}\n  );\n}}\n')
        files.append((sid,title,name,os.path.basename(fn)[:-4]))
    # pieces outside screens
    others={}
    others['Sprite']=emit(sprite)
    others['Toolbar']=emit(pv)
    if kind=='admin':
        mdls=findall(bodyn,lambda n:'mdl-bg' in (attr(n,'class') or '').split())
        others['Modals']='<>'+''.join(emit(m) for m in mdls)+'</>'
        sheet=find(bodyn,lambda n:attr(n,'class')=='sheet')
        # sheet children that are not screens (e.g. none) - check
        extra=[k for k in sheet.kids if not isinstance(k,str) and k not in scrs]
        print('admin sheet extras:', [ (k.tag, attr(k,'class')) for k in extra])
    else:
        # client: whole body without sprite/pv/script; screens are referenced by component
        capp=find(bodyn,lambda n:attr(n,'id')=='capp')
        # emit capp with screens replaced by placeholders
        ids={id(x):f for x,f in zip(scrs,files)}
        from h2j import attrs_jsx
        def emit2(n):
            if isinstance(n,str): return emit(n)
            if id(n) in ids: return '<'+ids[id(n)][2]+' />'
            if n.tag in ('script',): return ''
            a=attrs_jsx(n)
            if not n.kids: return f'<{n.tag}{a} />'
            return f'<{n.tag}{a}>'+''.join(emit2(k) for k in n.kids)+f'</{n.tag}>'
        others['ClientShell']=emit2(capp)
        top=[sc for sc in scrs if sc not in findall(capp,lambda n:n in scrs)]
        others['TopScreens']='<>'+''.join('<'+ids[id(sc)][2]+' />' for sc in top)+'</>'
    parts=HDR.format(src=file)
    for sid,title,name,base in files: parts+=f'import {name} from "./{kind}/{base}";\n'
    parts+=f'\nexport const SCREENS = {json.dumps([{"id":f[0],"title":f[1]} for f in files])};\n'
    for k,v in others.items():
        if k in('ClientShell','TopScreens'): parts+=f'\nexport function {k}() {{\n  return (\n    {v}\n  );\n}}\n'
        else: parts+=f'\nexport function {k}() {{\n  return (\n    {v}\n  );\n}}\n'
    if kind=='admin':
        parts+='\nexport function AdminScreens() {\n  return (\n    <>'+''.join(f'<{f[2]} />' for f in files)+'</>\n  );\n}\n'
    open(f'{OUT}{kind}-markup.tsx','w').write(parts)
    # css
    open(f'{OUT}{kind}.css','w').write(f'/* GENERATED from design-previews/{file}: preview CSS scoped to {scope} (14/12/2026). */\n'+scope_css(css,scope)+'\n')
    # js
    open(f'{OUT}{kind}-behaviour.raw.js','w').write(js)
    print(kind, len(files), 'screens')
build('admin','packages-admin-v5.html','.pkg-a')
build('client','packages-client-v5.html','.pkg-c')
