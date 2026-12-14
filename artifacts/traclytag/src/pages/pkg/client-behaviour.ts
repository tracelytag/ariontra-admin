// GENERATED from the approved preview script (design-previews/packages-client-v5.html), 14/12/2026.
// Runs the preview's clicks (tabs, steppers, toggles, save bar, popups, filters) inside the app, scoped to the
// preview root. Sample data only. Replaced screen by screen with React state when the backend is wired.
// @ts-nocheck
/* eslint-disable */
export function attachClient(R, onShow) {
  const docL = [];
  const addDoc = (t, f, o) => { document.addEventListener(t, f, o); docL.push([t, f, o]); };

const show = id => {
  R.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id));
  R.querySelectorAll('.pv button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === id));
  R.querySelector('#' + 'capp').hidden = ['b1', 'b2', 'b11'].includes(id);
  R.querySelectorAll('#capp .ni').forEach(a => a.classList.toggle('on', (a.dataset.n || '').split(' ').includes(id)));
  R.scrollTop = 0; window.scrollTo(0, 0); onShow && onShow(id);
};
R.querySelectorAll('.pv button').forEach(b => b.onclick = () => show(b.dataset.s));
R.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); show(b.dataset.go); }));
R.querySelectorAll('.pks,.pkc').forEach(g => g.querySelectorAll('.pk').forEach(p => p.onclick = () => { g.querySelectorAll('.pk').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked','false'); }); p.classList.add('on'); p.setAttribute('aria-checked','true'); }));
R.querySelectorAll('.seg').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => { g.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); }));
R.querySelectorAll('.cb:not(.na)').forEach(c => c.onclick = () => c.classList.toggle('on'));
// ---- v6 shared prototype behaviour ----
const toast = m => { let t = R.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); R.append(t); }
  t.innerHTML = '<i></i><span></span>'; t.lastChild.textContent = m; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 3200); };
R.querySelectorAll('[data-toast]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); if (!b.disabled) toast(b.dataset.toast); }));
const openM = id => { const m = R.querySelector('#' + id); m.hidden = false; const f = m.querySelector('input,textarea,button.btn,button.btn3'); if (f) f.focus(); };
R.querySelectorAll('[data-modal]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); openM(b.dataset.modal); }));
R.querySelectorAll('.mdl-bg').forEach(m => m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; }));
addDoc('keydown', e => { if (e.key === 'Escape') R.querySelectorAll('.mdl-bg').forEach(m => m.hidden = true); });
// A button with data-need="css selector" stays disabled until every matching field has text.
const needs = () => R.querySelectorAll('[data-need]').forEach(b => { b.disabled = ![...R.querySelectorAll(b.dataset.need)].every(i => i.value.trim()); });
R.querySelectorAll('[data-need]').forEach(b => R.querySelectorAll(b.dataset.need).forEach(i => i.addEventListener('input', needs))); needs();
// Edit cards: [data-edit] opens the card's .ed block; [data-cancel] / [data-save] close it. Save copies field values back into .vw facts.
R.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); b.closest('.card').classList.add('editing'); }));
R.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); b.closest('.card').classList.remove('editing'); }));
R.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); const c = b.closest('.card');
  c.querySelectorAll('.ed [data-k]').forEach(i => { const v = c.querySelector(`.vw [data-v="${i.dataset.k}"]`); if (v) { const t = (i.matches('.seg') ? (i.querySelector('.on') || {}).textContent || '' : i.value || '').trim(); v.textContent = t || 'Not added'; v.classList.toggle('no', !t); } });
  c.classList.remove('editing'); toast(b.dataset.save || 'Saved'); }));
// Table filters: seg[data-filter="#tbody"] buttons with data-f; input[data-search="#tbody"].
const runFilter = tb => { const body = R.querySelector(tb); const seg = R.querySelector(`[data-filter="${tb}"] button.on`); const f = seg ? seg.dataset.f || '' : '';
  const s = R.querySelector(`[data-search="${tb}"]`); const q = s ? s.value.trim().toLowerCase() : ''; let n = 0;
  body.querySelectorAll('tr:not(.empty-row), li[data-k]').forEach(r => { const ok = (!f || (r.dataset.k || '').split(' ').includes(f)) && (!q || r.textContent.toLowerCase().includes(q)); r.hidden = !ok; if (ok) n++; });
  const em = body.querySelector('.empty-row'); if (em) em.hidden = n > 0;
  R.querySelectorAll(`[data-count="${tb}"]`).forEach(c => { c.textContent = n;
    /* QC: "1 company", "1 request", "1 entry" (was "1 companies") */
    const t = c.nextSibling; if (t && t.nodeType === 3) { const w = t.textContent.trim(); const one = { companies: 'company', requests: 'request', entries: 'entry', users: 'user', payments: 'payment', machines: 'machine' }; const many = Object.fromEntries(Object.entries(one).map(([k, v]) => [v, k]));
      if (n === 1 && one[w]) t.textContent = ' ' + one[w]; else if (n !== 1 && many[w]) t.textContent = ' ' + many[w]; } }); };
R.querySelectorAll('[data-filter]').forEach(g => g.querySelectorAll('button').forEach(b => b.addEventListener('click', () => setTimeout(() => runFilter(g.dataset.filter)))));
R.querySelectorAll('[data-search]').forEach(i => i.addEventListener('input', () => runFilter(i.dataset.search)));
// Panels switched by a segmented control: seg[data-panels="name"] buttons with data-p; panels [data-panel="name:p"].
R.querySelectorAll('[data-panels]').forEach(g => g.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  R.querySelectorAll(`[data-panel^="${g.dataset.panels}:"]`).forEach(p => p.hidden = p.dataset.panel !== `${g.dataset.panels}:${b.dataset.p}`); })));

R.querySelector('#' + 'selall').onclick = e => { const cbs = [...R.querySelectorAll('#b5 .cb:not(.na)')]; const all = cbs.every(c => c.classList.contains('on')); cbs.forEach(c => c.classList.toggle('on', !all)); e.target.textContent = all ? 'Select all' : 'Clear all'; };

  return { show: typeof show === "function" ? show : () => {}, cleanup: () => docL.forEach(([t, f, o]) => document.removeEventListener(t, f, o)) };
}
