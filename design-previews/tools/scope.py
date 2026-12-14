import re
def scope_css(css, scope):
    css=re.sub(r'/\*.*?\*/','',css,flags=re.S)
    out=[]; i=0; n=len(css)
    def scope_sel(sel):
        parts=[]
        for p in sel.split(','):
            p=p.strip()
            if not p: continue
            if p in (':root','body','html'): parts.append(scope)
            elif p.startswith('body ') or p.startswith('html '): parts.append(scope+p[4:])
            elif p.startswith(':root'): parts.append(scope+p[5:])
            else: parts.append(f'{scope} {p}')
        return ','.join(parts)
    def block(s):
        res=[]; j=0
        while j<len(s):
            k=s.find('{',j)
            if k<0: break
            head=s[j:k].strip()
            if head.startswith('@media') or head.startswith('@supports'):
                # find matching close
                d=1; m=k+1
                while d and m<len(s):
                    if s[m]=='{': d+=1
                    elif s[m]=='}': d-=1
                    m+=1
                res.append(head+'{'+block(s[k+1:m-1])+'}'); j=m; continue
            if head.startswith('@keyframes') or head.startswith('@font-face'):
                d=1; m=k+1
                while d and m<len(s):
                    if s[m]=='{': d+=1
                    elif s[m]=='}': d-=1
                    m+=1
                res.append(s[j:m].strip()); j=m; continue
            e=s.find('}',k)
            res.append(scope_sel(head)+'{'+s[k+1:e].strip()+'}'); j=e+1
        return '\n'.join(res)
    return block(css)
