import re, os
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../artifacts/traclytag/src/pages/pkg') + '/'
for kind in ['admin','client']:
    js=open(f'{OUT}{kind}-behaviour.raw.js').read()
    js=js.replace('document.querySelectorAll(','R.querySelectorAll(').replace('document.querySelector(','R.querySelector(')
    js=re.sub(r'document\.getElementById\(([^)]*)\)', r"R.querySelector('#' + \1)", js)
    js=js.replace('document.body.append(','R.append(')
    js=js.replace('document.addEventListener(','addDoc(')
    js=js.replace("window.scrollTo(0, 0);\n};","R.scrollTop = 0; window.scrollTo(0, 0); onShow && onShow(id);\n};",1)
    js=js.replace("window.scrollTo(0, 0); }","R.scrollTop = 0; window.scrollTo(0, 0); }")
    out=f'''// GENERATED from the approved preview script (design-previews/packages-{kind}-v5.html), 14/12/2026.
// Runs the preview's clicks (tabs, steppers, toggles, save bar, popups, filters) inside the app, scoped to the
// preview root. Sample data only. Replaced screen by screen with React state when the backend is wired.
// @ts-nocheck
/* eslint-disable */
export function attach{kind.capitalize()}(R, onShow) {{
  const docL = [];
  const addDoc = (t, f, o) => {{ document.addEventListener(t, f, o); docL.push([t, f, o]); }};
{js}
  return {{ show: typeof show === "function" ? show : () => {{}}, cleanup: () => docL.forEach(([t, f, o]) => document.removeEventListener(t, f, o)) }};
}}
'''
    open(f'{OUT}{kind}-behaviour.ts','w').write(out)
    import os; os.remove(f'{OUT}{kind}-behaviour.raw.js')
    print(kind, 'document.' in js and [m for m in re.findall(r'document\.\w+',js)])
