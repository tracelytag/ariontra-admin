"""HTML -> JSX converter for the packages previews (static markup only)."""
import re, json, html as H
from html.parser import HTMLParser

VOID = {'area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr'}
ATTR = {'class':'className','for':'htmlFor','tabindex':'tabIndex','colspan':'colSpan','rowspan':'rowSpan','maxlength':'maxLength',
        'readonly':'readOnly','autocomplete':'autoComplete','inputmode':'inputMode','autofocus':'autoFocus','spellcheck':'spellCheck',
        'viewbox':'viewBox','stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap','stroke-linejoin':'strokeLinejoin',
        'fill-rule':'fillRule','clip-rule':'clipRule','stroke-dasharray':'strokeDasharray','stroke-dashoffset':'strokeDashoffset',
        'xlink:href':'xlinkHref','enterkeyhint':'enterKeyHint','novalidate':'noValidate','srcset':'srcSet','crossorigin':'crossOrigin',
        'contenteditable':'contentEditable','datetime':'dateTime','minlength':'minLength','frameborder':'frameBorder','allowfullscreen':'allowFullScreen'}
BOOL = {'hidden','disabled','checked','selected','readonly','required','autofocus','multiple','open','novalidate'}

class Node:
    def __init__(s, tag, attrs): s.tag=tag; s.attrs=attrs; s.kids=[]

class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.root=Node('#root',[]); s.st=[s.root]
    def handle_starttag(s,t,a):
        n=Node(t,a); s.st[-1].kids.append(n)
        if t not in VOID: s.st.append(n)
    def handle_startendtag(s,t,a):
        s.st[-1].kids.append(Node(t,a))
    def handle_endtag(s,t):
        if t in VOID: return
        for i in range(len(s.st)-1,0,-1):
            if s.st[i].tag==t: del s.st[i:]; return
    def handle_data(s,d): s.st[-1].kids.append(d)
    def handle_comment(s,d): pass

def parse(html_str):
    p=P(); p.feed(html_str); return p.root

def camel(k): return re.sub(r'-([a-z])', lambda m: m.group(1).upper(), k)

def style_obj(v):
    out=[]
    for part in v.split(';'):
        if ':' not in part: continue
        k,val=part.split(':',1); k=k.strip(); val=val.strip()
        if not k: continue
        key = k if k.startswith('--') else camel(k)
        out.append(f'{json.dumps(key)}: {json.dumps(val, ensure_ascii=False)}')
    return '{{' + ', '.join(out) + '}}'

def attrs_jsx(n):
    res=[]
    for k,v in n.attrs:
        kl=k.lower()
        if kl.startswith('on'): continue
        if kl=='style': res.append(f'style={style_obj(v or "")}'); continue
        name = ATTR.get(kl, kl if (kl.startswith('data-') or kl.startswith('aria-')) else camel(kl))
        if n.tag in ('input','textarea','select'):
            if kl=='value': name='defaultValue'
            if kl=='checked': name='defaultChecked'
        if kl in BOOL and (v is None or v=='' or v==kl):
            if name in ('defaultChecked',): res.append('defaultChecked'); continue
            res.append(name); continue
        res.append(f'{name}={{{json.dumps(v if v is not None else "", ensure_ascii=False)}}}')
    return (' '+' '.join(res)) if res else ''

def text_jsx(t):
    if not t.strip():
        return ' ' if t else ''
    t=re.sub(r'\s+',' ',t)
    # escape JSX special chars
    return ''.join("{'"+c+"'}" if c in '{}<>' else c for c in t)

def emit(n, ind=0):
    if isinstance(n,str): return text_jsx(n)
    # Owner (14/12/2026): no "i" tooltips; the description shows under the title in small text.
    cls=(attr(n,'class') or '').split()
    if n.tag=='span' and 'tip' in cls and attr(n,'data-tip'):
        t=re.sub(r'\s*Needs [^.]*\.\s*$','',attr(n,'data-tip')).strip()  # the "Needs …" line is already shown under the row
        if 'Hover the i' in t: return ''  # no tooltips any more, so this hint is dropped
        return '<span className="dsc">'+text_jsx(t)+'</span>'
    a=attrs_jsx(n)
    if n.tag=='textarea':
        txt=''.join(k for k in n.kids if isinstance(k,str))
        return f'<textarea{a}{" defaultValue={"+json.dumps(txt, ensure_ascii=False)+"}" if txt.strip() else ""} />'
    if n.tag in VOID or not n.kids:
        return f'<{n.tag}{a} />'
    inner=''.join(emit(k) for k in n.kids)
    return f'<{n.tag}{a}>{inner}</{n.tag}>'

def find(n, pred):
    if isinstance(n,str): return None
    if pred(n): return n
    for k in n.kids:
        r=find(k,pred)
        if r is not None: return r
    return None

def findall(n, pred, out=None):
    if out is None: out=[]
    if isinstance(n,str): return out
    if pred(n): out.append(n)
    for k in n.kids: findall(k,pred,out)
    return out

def attr(n,k):
    for a,v in n.attrs:
        if a==k: return v
    return None
