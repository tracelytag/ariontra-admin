// GENERATED from the approved preview script (design-previews/packages-admin-v5.html), 14/12/2026.
// Runs the preview's clicks (tabs, steppers, toggles, save bar, popups, filters) inside the app, scoped to the
// preview root. Sample data only. Replaced screen by screen with React state when the backend is wired.
// @ts-nocheck
/* eslint-disable */
export function attachAdmin(R, onShow) {
  const docL = [];
  const addDoc = (t, f, o) => { document.addEventListener(t, f, o); docL.push([t, f, o]); };

const show = id => {
  R.querySelectorAll('.scr').forEach(s => s.classList.toggle('on', s.id === id));
  R.querySelectorAll('.pv button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === id));
  R.scrollTop = 0; window.scrollTo(0, 0); onShow && onShow(id);
};
R.querySelectorAll('.pv button').forEach(b => b.onclick = () => show(b.dataset.s));
R.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); show(b.dataset.go); }));

R.querySelectorAll('.pks').forEach(g => g.querySelectorAll('.pk').forEach(p => p.onclick = () => { g.querySelectorAll('.pk').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked','false'); }); p.classList.add('on'); p.setAttribute('aria-checked','true'); }));
R.querySelectorAll('.seg').forEach(g => g.querySelectorAll('button').forEach(b => b.onclick = () => { g.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); }));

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

// ---- v6 admin prototype: package, limits, modules, save bar ----
const PK = { Starter: { Products: 3, SKUs: 10, Users: 5, Plants: 1 }, Growth: { Products: 10, SKUs: 50, Users: 15, Plants: 2 }, Enterprise: null };
const MD = { // module: [Starter, Growth, Enterprise] defaults (MODULES-CATALOG.md)
  'Duplicate detection': [0,1,1], 'Suspicious-scan flags': [0,1,1], 'Counterfeit cluster map': [0,1,1], 'Hindi and English scan page': [0,1,1], 'SMS verification': [0,0,1],
  'Aggregation': [0,1,1], 'Track and trace': [0,1,1], 'Warranty': [1,1,1], 'Consumer warranty registration': [0,1,1],
  'Loyalty and rewards': [0,1,1], 'Feedback and surveys': [0,1,1], 'Queries and campaigns': [0,0,1], 'Customer data platform': [0,0,1], 'Marketing automation': [0,0,1],
  'Standard analytics': [0,1,1], 'Advanced analytics': [0,0,1], 'OEE analytics': [0,0,1], 'Custom reports': [0,0,1], 'Audit trail': [0,1,1] };
const NEEDS = { 'Track and trace': ['Aggregation'], 'Consumer warranty registration': ['Warranty'], 'Marketing automation': ['Queries and campaigns', 'Customer data platform'], 'Advanced analytics': ['Standard analytics'] };
const SHORT = { 'Track and trace': 'Track & trace', 'Hindi and English scan page': 'Hindi + English', 'Consumer warranty registration': 'Warranty registration' };
const PI = { Starter: 0, Growth: 1, Enterprise: 2 };

R.querySelectorAll('[data-pkform]').forEach(form => {
  const pkName = () => (form.querySelector('.pks .pk.on h4') || {}).textContent || 'Starter';
  const rows = () => [...form.querySelectorAll('.mods .mr')].filter(r => { const t = r.querySelector('.tg'); return t && MD[t.getAttribute('aria-label')] !== undefined; });
  const row = name => rows().find(r => r.querySelector('.tg').getAttribute('aria-label') === name);
  const isOn = r => r.querySelector('.tg').classList.contains('on');
  const lims = () => [...form.querySelectorAll('.lim')];
  const limName = l => l.querySelector('.h b').textContent.trim();
  const limVal = l => parseInt((l.querySelector('.stp input').value || '').replace(/,/g, '')) || 0;
  const defLim = l => { const p = PK[pkName()]; return p ? p[limName(l)] : NaN; };
  const defMod = r => MD[r.querySelector('.tg').getAttribute('aria-label')][PI[pkName()]] === 1;
  const snap = () => ({ pk: pkName(), lims: lims().map(limVal), mods: rows().map(isOn) });
  let saved = snap();

  const paintLim = l => { const v = limVal(l), d = defLim(l), ch = !isNaN(d) && v !== d; l.classList.toggle('ch', ch);
    const tag = l.querySelector('.h > :last-child'); tag.className = ch ? 'chip c-wa' : 'hlp'; tag.textContent = ch ? 'Changed' : (isNaN(d) ? 'You set it' : 'From package');
    const spans = l.querySelectorAll('.f span'); const g = [...spans].find(s => /gives|set by you/.test(s.textContent)) || (spans.length === 1 ? spans[0] : null);
    if (g) g.textContent = isNaN(d) ? 'Enterprise: set by you' : `${pkName()} gives ${d}`;
    const used = l.dataset.used; if (used !== undefined) { const u = +used; spans[0].textContent = `${u} used of ${v}` + (u >= v ? ' · full' : '');
      const bar = l.querySelector('.bar'); if (bar) { const pc = v ? Math.min(100, Math.round(u / v * 100)) : 100; bar.querySelector('i').style.width = pc + '%'; bar.className = 'bar' + (pc >= 100 ? ' b' : pc >= 80 ? ' w' : ''); } } };
  const paintMod = r => { const t = r.querySelector('.tg'), name = t.getAttribute('aria-label'), on = isOn(r), d = defMod(r), ch = on !== d, src = r.querySelector('.src');
    r.classList.toggle('ch', ch); r.classList.toggle('off', !on); src.classList.toggle('ch', ch);
    src.textContent = ch ? 'Changed' : `${pkName()}: ${d ? 'on' : 'off'}`; src.title = ch ? `${pkName()} gives it ${d ? 'on' : 'off'}` : '';
    const need = NEEDS[name]; if (need) { const ok = need.every(n => { const p = row(n); return p && isOn(p); }); t.disabled = !ok; t.classList.toggle('lk', !ok); } };
  const setMod = (r, on) => { r.querySelector('.tg').classList.toggle('on', on); };
  const changes = () => { const out = []; const pk = pkName(); const p = PK[pk];
    lims().forEach(l => { const d = defLim(l), v = limVal(l); if (!isNaN(d) && v !== d) out.push(`${limName(l)} <s>${d}</s> → <b>${v}</b>`); });
    const offBy = {}; rows().forEach(r => { const n = r.querySelector('.tg').getAttribute('aria-label'); if (isOn(r) !== defMod(r)) out.push(`${SHORT[n] || n} <s>${defMod(r) ? 'on' : 'off'}</s> → <b>${isOn(r) ? 'on' : 'off'}</b>`); });
    return out; };
  const unsaved = () => { const s = snap(); let n = s.pk !== saved.pk ? 1 : 0; s.lims.forEach((v, i) => n += v !== saved.lims[i]); s.mods.forEach((v, i) => n += v !== saved.mods[i]); return n; };
  const count = () => { const c = form.querySelector('.mcount'); if (!c) return; const rs = rows(); const on = rs.filter(isOn).length; const ch = rs.filter(r => r.classList.contains('ch')).length; c.textContent = `${on} of ${rs.length} on` + (ch ? ` · ${ch} changed` : ''); };
  const refresh = () => { lims().forEach(paintLim); rows().forEach(paintMod); count();
    const ch = changes(); const list = form.querySelector('[data-changes]');
    if (list) { list.innerHTML = ch.length ? ch.map(x => `<li><i></i>${x}</li>`).join('') : '<li style="color:var(--muted)">None. Same as the package.</li>';
      const h = form.querySelector('[data-changes-h]'); if (h) h.textContent = ch.length ? `${ch.length} change${ch.length > 1 ? 's' : ''} from ${pkName()}` : `No changes from ${pkName()}`;
      form.querySelectorAll('[data-pkname]').forEach(e => e.textContent = pkName());
      const why = form.querySelector('[data-why]'), ap = form.querySelector('[data-approve]');
      if (why) why.closest('.ff').hidden = !ch.length;
      if (ap) ap.disabled = ch.length > 0 && !why.value.trim(); }
    const bar = form.querySelector('.savebar'); if (bar) { const n = unsaved(); bar.hidden = !n; bar.querySelector('.msg').lastChild.textContent = `${n} unsaved change${n > 1 ? 's' : ''}`;
      bar.querySelector('.btn').disabled = !bar.querySelector('input').value.trim(); } };

  // package cards: reset limits and modules to the package
  form.querySelectorAll('.pks .pk').forEach(p => p.addEventListener('click', () => setTimeout(() => { const d = PK[pkName()];
    lims().forEach(l => { if (d) l.querySelector('.stp input').value = d[limName(l)]; }); rows().forEach(r => setMod(r, defMod(r))); refresh(); })));
  lims().forEach(l => { const inp = l.querySelector('.stp input'); const [minus, plus] = l.querySelectorAll('.stp button');
    minus.onclick = () => { inp.value = Math.max(0, limVal(l) - 1); refresh(); }; plus.onclick = () => { inp.value = limVal(l) + 1; refresh(); }; inp.oninput = refresh;
    const undo = l.querySelector('.f a'); if (undo) undo.onclick = e => { e.preventDefault(); const d = defLim(l); if (!isNaN(d)) inp.value = d; refresh(); }; });
  rows().forEach(r => { const t = r.querySelector('.tg'); t.onclick = () => { if (t.disabled) return; const name = t.getAttribute('aria-label'); const on = !isOn(r); setMod(r, on);
    if (!on) Object.entries(NEEDS).forEach(([k, v]) => { if (v.includes(name)) { const c = row(k); if (c && isOn(c)) { setMod(c, false); toast(`${SHORT[k] || k} needs ${name}, so it was turned off too.`); } } });
    refresh(); }; });
  form.querySelectorAll('[data-reset]').forEach(reset => reset.onclick = e => { e.preventDefault(); const d = PK[pkName()]; lims().forEach(l => { if (d) l.querySelector('.stp input').value = d[limName(l)]; }); rows().forEach(r => setMod(r, defMod(r))); refresh(); });
  const more = form.querySelector('[data-showall]'); if (more) more.onclick = e => { e.preventDefault(); const box = form.querySelector('.mods-more'); box.hidden = !box.hidden; more.textContent = box.hidden ? `Show all ${rows().length}` : 'Show fewer'; };
  const why = form.querySelector('[data-why]'); if (why) why.oninput = refresh;
  const bar = form.querySelector('.savebar');
  if (bar) { bar.querySelector('input').oninput = refresh;
    bar.querySelector('.btn2').onclick = () => { const pk = form.querySelector(`.pks .pk h4`); form.querySelectorAll('.pks .pk').forEach(p => { const on = p.querySelector('h4').textContent === saved.pk; p.classList.toggle('on', on); p.setAttribute('aria-checked', on); });
      lims().forEach((l, i) => l.querySelector('.stp input').value = saved.lims[i]); rows().forEach((r, i) => setMod(r, saved.mods[i])); bar.querySelector('input').value = ''; refresh(); toast('Changes discarded.'); };
    bar.querySelector('.btn').onclick = () => { saved = snap(); bar.querySelector('input').value = ''; refresh(); toast('Saved. Modules change now; a new software price starts on the 1st of next month.'); }; }
  const ap = form.querySelector('[data-approve]'); if (ap) ap.addEventListener('click', () => { toast(`Ganga Ayurveda approved on ${pkName()}. Email sent to Suresh.`); show('a0'); });
  refresh();
});

// Renew + stop codes (Package & limits rail)
const RENEW = { '+3 months': '12/03/2028', '+6 months': '12/06/2028', '+1 year': '12/12/2028' };
const rn = R.querySelector('#' + 'renew-btn'), rseg = R.querySelector('#' + 'renew-seg'), rcus = R.querySelector('#' + 'renew-custom');
const renewTo = () => { const b = rseg.querySelector('.on').textContent; return b === 'Custom' ? (rcus.querySelector('input').value.trim() || '') : RENEW[b]; };
const paintRenew = () => { const c = rseg.querySelector('.on').textContent === 'Custom'; rcus.hidden = !c; const d = renewTo(); rn.disabled = !d; rn.lastChild.textContent = d ? `Renew to ${d}` : 'Renew'; };
rseg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => setTimeout(paintRenew))); rcus.querySelector('input').oninput = paintRenew; paintRenew();
rn.onclick = () => { R.querySelector('#' + 'm-renew-to').textContent = renewTo(); openM('m-renew'); };
R.querySelector('#' + 'm-renew-ok').addEventListener('click', () => { const d = renewTo(); R.querySelectorAll('.vtill').forEach(e => e.textContent = d); toast(`Renewed. Valid till ${d}. Written to History.`); });
const stopBtn = R.querySelector('#' + 'stop-btn');
stopBtn.onclick = () => { if (stopBtn.dataset.stopped) { delete stopBtn.dataset.stopped; stopBtn.className = 'btn3 wide'; stopBtn.lastChild.textContent = 'Stop code generation'; R.querySelectorAll('.cstop').forEach(c => c.hidden = true); toast('Code generation resumed.'); } else openM('m-stop'); };
R.querySelector('#' + 'm-stop-ok').addEventListener('click', () => { stopBtn.dataset.stopped = 1; stopBtn.className = 'btn2 wide'; stopBtn.lastChild.textContent = 'Resume code generation'; R.querySelectorAll('.cstop').forEach(c => c.hidden = false); R.querySelector('#' + 'm-stop-why').value = ''; needs(); toast('Code generation stopped. The company sees a red banner.'); });

// Statements: Open shows that month
R.querySelectorAll('[data-st]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); R.querySelectorAll('[data-stp]').forEach(p => p.hidden = p.dataset.stp !== a.dataset.st);
  R.querySelectorAll('[data-st]').forEach(x => x.textContent = x === a ? 'Showing' : 'Open'); }));
// Station key
R.querySelector('#' + 'm-revoke-ok').addEventListener('click', () => { R.querySelector('#' + 'key-state').textContent = 'Key revoked'; R.querySelector('#' + 'key-sub').textContent = 'Revoked today. This station cannot sign in until you make a new key.'; R.querySelector('#' + 'btn-revoke').hidden = true; toast('Key revoked.'); });
R.querySelector('#m-newkey .btn').addEventListener('click', () => { R.querySelector('#' + 'key-state').textContent = 'Key active'; R.querySelector('#' + 'key-sub').textContent = 'Made today · ends …QM2X · not used yet'; R.querySelector('#' + 'btn-revoke').hidden = false; });
// Open a card's edit state from elsewhere (rail "Add" link)
R.querySelectorAll('[data-editcard]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); const c = R.querySelector('#' + a.dataset.editcard); c.classList.add('editing'); c.scrollIntoView({ block: 'center' }); }));
// Review request: two steps
R.querySelectorAll('[data-step-go]').forEach(b => b.addEventListener('click', () => { const sc = b.closest('.scr'), n = b.dataset.stepGo;
  sc.querySelectorAll('[data-step]').forEach(e => e.hidden = e.dataset.step !== n);
  sc.querySelectorAll('.stepbar .sb-st').forEach(x => { x.classList.toggle('on', x.dataset.stepGo === n); x.classList.toggle('dn', n === '2' && x.dataset.stepGo === '1'); x.querySelector('b').textContent = n === '2' && x.dataset.stepGo === '1' ? '✓' : x.dataset.stepGo; });
  R.scrollTop = 0; window.scrollTo(0, 0); }));
R.querySelector('#' + 'm-unpair-ok').addEventListener('click', () => toast('Device removed. It must be paired again to work.'));
// Package templates
(() => { const F = R.querySelector('[data-tplform]'); if (!F) return;
  const TL = { Starter: [3, 10, 5, 1], Growth: [10, 50, 15, 2], Enterprise: null }; const CO = { Starter: 3, Growth: 2, Enterprise: 1 };
  const rows = () => [...F.querySelectorAll('.mods .mr')]; const nm = r => r.querySelector('.tg').getAttribute('aria-label'); const isOn = r => r.querySelector('.tg').classList.contains('on');
  const row = n => rows().find(r => nm(r) === n); const segv = sel => F.querySelector(sel + ' .on').textContent;
  const setSeg = (sel, v) => F.querySelectorAll(sel + ' button').forEach(b => b.classList.toggle('on', b.textContent === v));
  const inputs = () => [...F.querySelectorAll('[data-tpl-lims] input')];
  let saved, isNew = false;
  const snap = () => ({ name: F.querySelector('[data-tpl-name]').value.trim(), show: segv('[data-tpl-show]'), pop: segv('[data-tpl-pop]'), mode: segv('[data-tpl-limmode]'), lims: inputs().map(i => i.value), mods: rows().map(isOn) });
  const load = (pk, asNew) => { isNew = asNew; const lim = TL[pk];
    F.querySelector('[data-tpl-name]').value = asNew ? '' : pk; setSeg('[data-tpl-show]', 'Shown'); setSeg('[data-tpl-pop]', !asNew && pk === 'Growth' ? 'On' : 'Off');
    setSeg('[data-tpl-limmode]', lim || asNew && pk === 'Empty' ? 'Fixed' : 'Set per company'); inputs().forEach((i, k) => i.value = lim ? lim[k] : (pk === 'Empty' ? 0 : ''));
    rows().forEach(r => r.querySelector('.tg').classList.toggle('on', pk === 'Empty' ? false : MD[nm(r)][PI[pk]] === 1));
    F.querySelector('[data-tpl-new]').hidden = !asNew; F.querySelector('[data-tpl-crumb]').textContent = asNew ? 'New package' : pk;
    const t = F.querySelector('[data-tpl-title]'); t.firstChild.textContent = asNew ? 'New package' : `Edit package · ${pk}`;
    F.querySelector('.rail h5').textContent = asNew ? 'New package' : `Companies on ${pk}`; F.querySelector('[data-tpl-cos]').textContent = asNew ? '0' : CO[pk];
    saved = asNew ? null : snap(); F.querySelector('.savebar input').value = ''; paint(); };
  const paint = () => { const per = segv('[data-tpl-limmode]') === 'Set per company'; F.querySelector('[data-tpl-lims]').hidden = per; F.querySelector('[data-tpl-permsg]').hidden = !per;
    const cur = snap();
    F.querySelectorAll('[data-tpl-lims] .lim').forEach((l, k) => { const ch = saved && cur.lims[k] !== saved.lims[k]; l.classList.toggle('ch', !!ch); const tg = l.querySelector('.h > :last-child'); tg.className = ch ? 'chip c-wa' : 'hlp'; tg.textContent = ch ? 'Changed' : (saved ? 'Saved' : 'New'); l.querySelector('.f span').textContent = saved ? `Saved: ${saved.lims[k] || '—'}` : 'New package'; });
    rows().forEach((r, k) => { const t = r.querySelector('.tg'), n = nm(r), need = NEEDS[n]; if (need) { const ok = need.every(x => isOn(row(x))); t.disabled = !ok; t.classList.toggle('lk', !ok); }
      const ch = saved && isOn(r) !== saved.mods[k]; r.classList.toggle('ch', !!ch); r.classList.toggle('off', !isOn(r)); const src = r.querySelector('.src'); src.classList.toggle('ch', !!ch);
      src.textContent = ch ? 'Changed' : (saved ? `Saved: ${saved.mods[k] ? 'on' : 'off'}` : ''); });
    F.querySelector('[data-tpl-count]').textContent = `${rows().filter(isOn).length} of 19 on`;
    let n = 0; if (saved) { ['name', 'show', 'pop', 'mode'].forEach(k => n += cur[k] !== saved[k]); cur.lims.forEach((v, k) => n += v !== saved.lims[k]); cur.mods.forEach((v, k) => n += v !== saved.mods[k]); } else n = 1;
    const bar = F.querySelector('.savebar'); bar.hidden = !n; bar.querySelector('.msg').lastChild.textContent = isNew ? 'New package, not saved' : `${n} unsaved change${n > 1 ? 's' : ''}`;
    bar.querySelector('.btn').disabled = !bar.querySelector('input').value.trim() || !cur.name; bar.querySelector('.btn').textContent = isNew ? 'Create package' : 'Save package'; };
  rows().forEach(r => r.querySelector('.tg').onclick = () => { const t = r.querySelector('.tg'); if (t.disabled) return; t.classList.toggle('on');
    if (!isOn(r)) Object.entries(NEEDS).forEach(([k, v]) => { if (v.includes(nm(r)) && isOn(row(k))) { row(k).querySelector('.tg').classList.remove('on'); toast(`${SHORT[k] || k} needs ${nm(r)}, so it was turned off too.`); } }); paint(); });
  F.querySelectorAll('[data-tpl-lims] .lim').forEach(l => { const i = l.querySelector('input'); const [m, p] = l.querySelectorAll('.stp button');
    m.onclick = () => { i.value = Math.max(0, (+i.value || 0) - 1); paint(); }; p.onclick = () => { i.value = (+i.value || 0) + 1; paint(); }; i.oninput = paint; });
  F.querySelectorAll('[data-tpl-show] button,[data-tpl-pop] button,[data-tpl-limmode] button').forEach(b => b.addEventListener('click', () => setTimeout(paint)));
  F.querySelectorAll('[data-tpl-from] button').forEach(b => b.addEventListener('click', () => setTimeout(() => { const name = F.querySelector('[data-tpl-name]').value; load(b.textContent, true); F.querySelector('[data-tpl-name]').value = name; setSeg('[data-tpl-from]', b.textContent); paint(); })));
  F.querySelector('[data-tpl-name]').oninput = paint; F.querySelector('.savebar input').oninput = paint;
  F.querySelector('.savebar .btn2').onclick = () => { if (isNew) { show('a16'); return; } const pk = saved.name; load(TL.hasOwnProperty(pk) ? pk : 'Growth', false); toast('Changes discarded.'); };
  F.querySelector('.savebar .btn').onclick = () => { const nmv = snap().name; const cur = snap(); toast(isNew ? `Package ${nmv} created.` : `${nmv} saved. Companies already on it are not changed.`);
    const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); const why = esc(F.querySelector('.savebar input').value.trim());
    R.querySelector('#a16 .tl').insertAdjacentHTML('afterbegin', `<li><span class="dt">20/02/2027</span><span class="ic2 w"><svg class="i s"><use href="#i-pen"/></svg></span><div><b>${isNew ? 'Created' : 'Changed'} ${esc(nmv)}</b><p>Reason: "${why}" · by supermaster</p></div></li>`);
    if (isNew) { const lim = cur.mode === 'Fixed' ? `${cur.lims[0]} products · ${cur.lims[1]} SKUs · ${cur.lims[2]} users · ${cur.lims[3]} plants` : 'Set per company';
      R.querySelector('#a16 tbody').insertAdjacentHTML('beforeend', `<tr><td><div class="nm"><span class="ini">${esc(nmv[0])}</span><div><b>${esc(nmv)}</b></div></div></td><td class="num">${lim}</td><td class="num">${cur.mods.filter(Boolean).length} of 19</td><td><span class="chip ${cur.show === 'Shown' ? 'c-ok' : 'c-ne'}"><span class="d"></span>${cur.show}</span></td><td class="num">0</td><td class="num">20/02/2027</td><td class="r"><span class="hlp">Edit</span></td></tr>`);
      show('a16'); } else { saved = snap(); F.querySelector('.savebar input').value = ''; paint(); } };
  R.querySelectorAll('[data-pkedit]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); load(a.dataset.pkedit, false); show('a17'); }));
  R.querySelectorAll('[data-pknew]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); load('Starter', true); setSeg('[data-tpl-from]', 'Starter'); show('a17'); }));
  load('Growth', false); })();

  return { show: typeof show === "function" ? show : () => {}, cleanup: () => docL.forEach(([t, f, o]) => document.removeEventListener(t, f, o)) };
}
