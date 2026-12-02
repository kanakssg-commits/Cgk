'use strict';
/* Stock Market Hub — dashboard για tasks, projects, φακέλους και σημειώσεις.
   Τα δεδομένα σώζονται στο localStorage του browser· χρησιμοποίησε Backup/Import για αντίγραφα. */

const KEY = 'stock-hub-v1';
const PHASES = ['Έρευνα', 'Ανάλυση', 'Αποτίμηση (valuation)', 'Απόφαση', 'Παρακολούθηση'];
const STATUS = [['todo', 'Να γίνει'], ['doing', 'Σε εξέλιξη'], ['done', 'Ολοκληρώθηκε']];
const PRIO = { high: 'Υψηλή', med: 'Μεσαία', low: 'Χαμηλή' };

const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const now = () => Date.now();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function ago(t) {
  const m = Math.round((now() - t) / 60000);
  if (m < 1) return 'μόλις τώρα';
  if (m < 60) return `πριν ${m} λ.`;
  const h = Math.round(m / 60);
  if (h < 24) return `πριν ${h} ώρ.`;
  const d = Math.round(h / 24);
  return d === 1 ? 'χθες' : `πριν ${d} μέρες`;
}
const fmtDate = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('el-GR') : '');
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- state ---------- */
function seed() {
  const p1 = uid(), f1 = uid(), f2 = uid(), f3 = uid(), t = now();
  return {
    projects: [{ id: p1, name: 'Πρώτη ανάλυση μετοχής', ticker: 'AAPL', phase: PHASES[0], resume: 'Έχω διαβάσει το πρώτο 10-K. Επόμενο βήμα: ανάλυση ταμειακών ροών.', created: t, updated: t }],
    tasks: [
      { id: uid(), title: 'Κατέβασε τα τελευταία 5 annual reports', projectId: p1, status: 'doing', prio: 'high', due: '', created: t },
      { id: uid(), title: 'Υπολόγισε P/E, P/B, ROE', projectId: p1, status: 'todo', prio: 'med', due: '', created: t },
    ],
    folders: [{ id: f1, name: 'Αναλύσεις εταιρειών', parentId: null }, { id: f2, name: 'Στρατηγική & κανόνες', parentId: null }, { id: f3, name: 'Βιβλία & μαθήματα', parentId: null }],
    notes: [{ id: uid(), title: 'Καλώς ήρθες 👋', folderId: f2, projectId: p1, created: t, updated: t,
      body: '# Πώς το χρησιμοποιώ\n\n- Φτιάξε **project** για κάθε μετοχή/θέμα που μελετάς\n- Στο project γράψε πού έμεινες — θα το βλέπεις στην Αρχική\n- Οργάνωσε σημειώσεις σε **φακέλους**\n\n## Checklist\n- [ ] Business model\n- [x] Δημιούργησα το dashboard\n' }],
  };
}
function load() {
  try { const r = localStorage.getItem(KEY); if (r) return JSON.parse(r); } catch (e) { /* ignore */ }
  return seed();
}
let S = load();
const ui = { view: 'home', folder: 'all', noteId: null, project: 'all', preview: false };
let saveTimer;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); $('#saved').textContent = 'Αποθηκεύτηκε ' + new Date().toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }); }
  catch (e) { $('#saved').textContent = '⚠ Αποτυχία αποθήκευσης'; }
}
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); };
const byId = (arr, id) => arr.find(x => x.id === id);
const proj = id => byId(S.projects, id);

/* ---------- dialog ---------- */
function ask(title, fields, { del } = {}) {
  return new Promise(res => {
    const dlg = $('#dlg'), f = $('#dlgForm');
    f.innerHTML = `<h3>${esc(title)}</h3>` + fields.map(x => {
      const v = x.value ?? '';
      let c;
      if (x.type === 'select') c = `<select name="${x.name}">${x.options.map(([k, l]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      else if (x.type === 'textarea') c = `<textarea name="${x.name}" rows="4">${esc(v)}</textarea>`;
      else c = `<input name="${x.name}" type="${x.type || 'text'}" value="${esc(v)}" ${x.req ? 'required' : ''}>`;
      return `<label>${esc(x.label)}</label>${c}`;
    }).join('') + `<div class="acts">${del ? '<button type="button" class="ghost danger" value="del">Διαγραφή</button>' : ''}<span style="flex:1"></span><button type="button" class="ghost" value="x">Άκυρο</button><button class="primary" value="ok">Αποθήκευση</button></div>`;
    let out = null;
    f.onclick = e => { const b = e.target.closest('button[type=button]'); if (b) { out = b.value === 'del' ? 'del' : null; dlg.close(); } };
    f.onsubmit = () => { out = Object.fromEntries(new FormData(f)); };
    dlg.onclose = () => res(out);
    dlg.showModal();
    const first = f.querySelector('input,textarea'); if (first) first.focus();
  });
}

/* ---------- markdown (μικρός, ασφαλής) ---------- */
function md(text) {
  const inl = s => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  let out = '', ul = false, code = false;
  const close = () => { if (ul) { out += '</ul>'; ul = false; } };
  for (const raw of esc(text).split('\n')) {
    if (raw.startsWith('```')) { close(); out += code ? '</pre>' : '<pre>'; code = !code; continue; }
    if (code) { out += raw + '\n'; continue; }
    let m;
    if ((m = raw.match(/^(#{1,3}) (.*)/))) { close(); out += `<h${m[1].length}>${inl(m[2])}</h${m[1].length}>`; }
    else if ((m = raw.match(/^[-*] \[( |x)\] (.*)/i))) { if (!ul) { out += '<ul>'; ul = true; } out += `<li class="chk"><input type="checkbox" disabled ${m[1] !== ' ' ? 'checked' : ''}> ${inl(m[2])}</li>`; }
    else if ((m = raw.match(/^[-*] (.*)/))) { if (!ul) { out += '<ul>'; ul = true; } out += `<li>${inl(m[1])}</li>`; }
    else if (!raw.trim()) close();
    else { close(); out += `<p>${inl(raw)}</p>`; }
  }
  close(); if (code) out += '</pre>';
  return out;
}

/* ---------- views ---------- */
const views = { home: vHome, projects: vProjects, tasks: vTasks, notes: vNotes };
function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.view === ui.view));
  $('#main').innerHTML = views[ui.view]();
}
const projTag = id => { const p = proj(id); return p ? `<span class="pill ${p.ticker ? 'tk' : ''}">${esc(p.ticker || p.name)}</span>` : ''; };
const taskStats = pid => { const t = S.tasks.filter(x => x.projectId === pid); const d = t.filter(x => x.status === 'done').length; return { total: t.length, done: d, pct: t.length ? Math.round(d / t.length * 100) : 0 }; };

function vHome() {
  const notes = [...S.notes].sort((a, b) => b.updated - a.updated);
  const projects = [...S.projects].sort((a, b) => b.updated - a.updated);
  const open = S.tasks.filter(t => t.status !== 'done');
  const doing = S.tasks.filter(t => t.status === 'doing');
  const late = open.filter(t => t.due && t.due < today());
  const ln = notes[0], lp = projects[0];
  const resume = (ln || lp) ? `
    <div class="card resume" style="margin-bottom:16px">
      <h2>▶ Συνέχισε από εκεί που έμεινες</h2>
      ${lp ? `<div class="row"><div><b>${esc(lp.name)}</b> ${lp.ticker ? `<span class="pill tk">${esc(lp.ticker)}</span>` : ''} <span class="pill">${esc(lp.phase)}</span><div class="muted small">${esc(lp.resume || 'Δεν έχεις γράψει ακόμη πού έμεινες.')} · ${ago(lp.updated)}</div></div><button class="primary" data-action="open-project" data-id="${lp.id}">Άνοιγμα project</button></div>` : ''}
      ${ln ? `<div class="row"><div><b>📝 ${esc(ln.title || 'Χωρίς τίτλο')}</b><div class="muted small">${esc(ln.body.replace(/[#*`\-\[\]]/g, '').slice(0, 110))}… · ${ago(ln.updated)}</div></div><button class="primary" data-action="open-note" data-id="${ln.id}">Συνέχεια σημείωσης</button></div>` : ''}
    </div>` : '';
  return `<h1>Καλημέρα 👋</h1><p class="sub">Η εικόνα της μελέτης σου στο χρηματιστήριο.</p>${resume}
  <div class="grid g3" style="margin-bottom:16px">
    <div class="card"><h2>Ενεργά projects</h2><div class="stat">${S.projects.length}</div></div>
    <div class="card"><h2>Ανοιχτά tasks</h2><div class="stat">${open.length}</div><div class="muted small">${doing.length} σε εξέλιξη${late.length ? ` · <span class="p-high">${late.length} εκπρόθεσμα</span>` : ''}</div></div>
    <div class="card"><h2>Σημειώσεις</h2><div class="stat">${S.notes.length}</div><div class="muted small">σε ${S.folders.length} φακέλους</div></div>
  </div>
  <div class="grid g2">
    <div class="card"><h2>Projects — πού έμεινα</h2>${projects.length ? projects.map(p => { const st = taskStats(p.id); return `<div class="item" data-action="open-project" data-id="${p.id}"><div style="flex:1;min-width:0"><b>${esc(p.name)}</b> ${p.ticker ? `<span class="pill tk">${esc(p.ticker)}</span>` : ''}<div class="muted small">${esc(p.phase)} · ${esc(p.resume || '—')}</div><div class="prog"><i style="width:${st.pct}%"></i></div></div></div>`; }).join('') : '<div class="empty">Κανένα project ακόμη</div>'}</div>
    <div class="card"><h2>Σε εξέλιξη τώρα</h2>${doing.length ? doing.map(t => `<div class="item" data-action="go-tasks"><span class="t">${esc(t.title)}</span>${projTag(t.projectId)}</div>`).join('') : '<div class="empty">Τίποτα σε εξέλιξη — διάλεξε ένα task!</div>'}
      <h2 style="margin-top:16px">Πρόσφατες σημειώσεις</h2>${notes.slice(0, 5).map(n => `<div class="item" data-action="open-note" data-id="${n.id}"><span class="t">📝 ${esc(n.title || 'Χωρίς τίτλο')}</span><span class="muted small">${ago(n.updated)}</span></div>`).join('') || '<div class="empty">Καμία σημείωση</div>'}</div>
  </div>`;
}

function vProjects() {
  return `<div class="bar"><div class="grow"><h1>Projects</h1><p class="sub" style="margin:0">Σε τι δουλεύεις και πού έμεινες.</p></div><button class="primary" data-action="new-project">+ Νέο project</button></div>
  <div class="grid g2">${S.projects.map(p => { const st = taskStats(p.id); const nn = S.notes.filter(n => n.projectId === p.id).length; return `
    <div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><div><b style="font-size:17px">${esc(p.name)}</b> ${p.ticker ? `<span class="pill tk">${esc(p.ticker)}</span>` : ''}</div><button class="icon" data-action="edit-project" data-id="${p.id}" title="Επεξεργασία">✏️</button></div>
      <div style="margin:8px 0"><span class="pill">${esc(p.phase)}</span> <span class="pill">${st.done}/${st.total} tasks</span> <span class="pill">${nn} σημειώσεις</span></div>
      <div class="prog"><i style="width:${st.pct}%"></i></div>
      <label class="muted small">📍 Πού έμεινα</label>
      <textarea rows="3" data-resume="${p.id}" placeholder="π.χ. Τελείωσα το balance sheet, επόμενο βήμα: DCF…">${esc(p.resume)}</textarea>
      <div style="margin-top:10px;display:flex;gap:8px"><button class="ghost" data-action="project-tasks" data-id="${p.id}">Tasks</button><button class="ghost" data-action="project-notes" data-id="${p.id}">Σημειώσεις</button></div></div>`; }).join('') || '<div class="empty">Φτιάξε το πρώτο σου project</div>'}</div>`;
}

function vTasks() {
  const list = S.tasks.filter(t => ui.project === 'all' || t.projectId === ui.project);
  const cols = STATUS.map(([k, l]) => { const ts = list.filter(t => t.status === k); return `
    <div class="col" data-col="${k}"><h3>${l} <span class="muted">${ts.length}</span></h3>${ts.map(t => {
      const late = t.due && t.due < today() && t.status !== 'done';
      const i = STATUS.findIndex(s => s[0] === t.status);
      return `<div class="task ${t.status === 'done' ? 'done' : ''}" draggable="true" data-task="${t.id}">
        <div class="top"><span class="ttl" data-action="edit-task" data-id="${t.id}" style="cursor:pointer">${esc(t.title)}</span><span><button class="icon" data-action="move" data-id="${t.id}" data-d="-1" ${i === 0 ? 'disabled' : ''}>◀</button><button class="icon" data-action="move" data-id="${t.id}" data-d="1" ${i === 2 ? 'disabled' : ''}>▶</button></span></div>
        <div class="meta">${projTag(t.projectId)}<span class="pill p-${t.prio}">${PRIO[t.prio]}</span>${t.due ? `<span class="pill ${late ? 'late' : ''}">📅 ${fmtDate(t.due)}</span>` : ''}</div></div>`;
    }).join('') || '<div class="muted small" style="padding:8px">—</div>'}</div>`; }).join('');
  return `<div class="bar"><div class="grow"><h1>Tasks</h1></div>
    <select data-filter="project"><option value="all">Όλα τα projects</option>${S.projects.map(p => `<option value="${p.id}" ${ui.project === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    <button class="primary" data-action="new-task">+ Νέο task</button></div><div class="kan">${cols}</div>`;
}

const childFolders = pid => S.folders.filter(f => f.parentId === pid);
function folderTree(pid = null, depth = 0) {
  return childFolders(pid).map(f => `<div class="item ${ui.folder === f.id ? 'on' : ''}" style="padding-left:${8 + depth * 14}px" data-action="pick-folder" data-id="${f.id}"><span class="t">📁 ${esc(f.name)}</span><span class="muted small">${S.notes.filter(n => n.folderId === f.id).length}</span></div>` + folderTree(f.id, depth + 1)).join('');
}
function descendants(id) { return [id, ...childFolders(id).flatMap(f => descendants(f.id))]; }

function vNotes() {
  const ids = ui.folder === 'all' ? null : ui.folder === 'none' ? [null] : descendants(ui.folder);
  const list = S.notes.filter(n => !ids || ids.includes(n.folderId)).filter(n => ui.project === 'all' || n.projectId === ui.project).sort((a, b) => b.updated - a.updated);
  const n = byId(S.notes, ui.noteId);
  const curF = byId(S.folders, ui.folder);
  const editor = n ? `<div class="row"><select data-note-field="folderId"><option value="">📂 Χωρίς φάκελο</option>${S.folders.map(f => `<option value="${f.id}" ${n.folderId === f.id ? 'selected' : ''}>📁 ${esc(f.name)}</option>`).join('')}</select>
      <select data-note-field="projectId"><option value="">— Χωρίς project —</option>${S.projects.map(p => `<option value="${p.id}" ${n.projectId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <button class="ghost" data-action="toggle-preview">${ui.preview ? '✏️ Επεξεργασία' : '👁 Προεπισκόπηση'}</button><span style="flex:1"></span><button class="ghost danger" data-action="del-note">Διαγραφή</button></div>
    <input class="title" data-note-field="title" value="${esc(n.title)}" placeholder="Τίτλος">
    ${ui.preview ? `<div class="prev">${md(n.body) || '<span class="muted">Κενή σημείωση</span>'}</div>` : `<textarea data-note-field="body" placeholder="Γράψε εδώ… (υποστηρίζει # τίτλους, **έντονα**, - λίστες, - [ ] checklist, \`\`\`code\`\`\`)">${esc(n.body)}</textarea>`}
    <small class="muted" id="noteMeta">Τελευταία αλλαγή ${ago(n.updated)}</small>` : '<div class="empty" style="margin:auto">Διάλεξε ή φτιάξε μια σημείωση</div>';
  return `<div class="bar"><div class="grow"><h1>Σημειώσεις</h1></div>
    <select data-filter="project"><option value="all">Όλα τα projects</option>${S.projects.map(p => `<option value="${p.id}" ${ui.project === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    <button class="primary" data-action="new-note">+ Νέα σημείωση</button></div>
  <div class="notes">
    <div><div class="item ${ui.folder === 'all' ? 'on' : ''}" data-action="pick-folder" data-id="all"><span class="t">🗃️ Όλες</span><span class="muted small">${S.notes.length}</span></div>
      <div class="item ${ui.folder === 'none' ? 'on' : ''}" data-action="pick-folder" data-id="none"><span class="t">📂 Χωρίς φάκελο</span></div>${folderTree()}
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button class="ghost small" data-action="new-folder">+ Φάκελος${curF ? ' μέσα' : ''}</button>${curF ? '<button class="ghost small" data-action="edit-folder">✏️</button>' : ''}</div></div>
    <div class="list">${list.map(x => `<div class="item ${x.id === ui.noteId ? 'on' : ''}" data-action="pick-note" data-id="${x.id}"><div style="min-width:0;flex:1"><div class="t" data-ntitle="${x.id}">${esc(x.title || 'Χωρίς τίτλο')}</div><div class="muted small">${ago(x.updated)} ${projTag(x.projectId)}</div></div></div>`).join('') || '<div class="empty">Καμία σημείωση εδώ</div>'}</div>
    <div class="ed">${editor}</div></div>`;
}

/* ---------- actions ---------- */
function touchProject(id) { const p = proj(id); if (p) { p.updated = now(); } }
const projOpts = () => [['', '— Κανένα —'], ...S.projects.map(p => [p.id, p.name])];
const go = v => { ui.view = v; render(); };

const actions = {
  async 'new-project'() {
    const r = await ask('Νέο project', [{ name: 'name', label: 'Όνομα (π.χ. Ανάλυση Apple)', req: 1 }, { name: 'ticker', label: 'Ticker (προαιρετικό)' }, { name: 'phase', label: 'Φάση', type: 'select', options: PHASES.map(x => [x, x]) }, { name: 'resume', label: 'Πού έμεινα / επόμενο βήμα', type: 'textarea' }]);
    if (r) { S.projects.push({ id: uid(), name: r.name, ticker: r.ticker.toUpperCase(), phase: r.phase, resume: r.resume, created: now(), updated: now() }); save(); render(); }
  },
  async 'edit-project'(id) {
    const p = proj(id);
    const r = await ask('Επεξεργασία project', [{ name: 'name', label: 'Όνομα', value: p.name, req: 1 }, { name: 'ticker', label: 'Ticker', value: p.ticker }, { name: 'phase', label: 'Φάση', type: 'select', value: p.phase, options: PHASES.map(x => [x, x]) }], { del: 1 });
    if (r === 'del') { if (confirm('Διαγραφή project; Τα tasks/σημειώσεις θα μείνουν χωρίς project.')) { S.projects = S.projects.filter(x => x.id !== id); S.tasks.forEach(t => { if (t.projectId === id) t.projectId = ''; }); S.notes.forEach(n => { if (n.projectId === id) n.projectId = ''; }); save(); render(); } }
    else if (r) { Object.assign(p, { name: r.name, ticker: r.ticker.toUpperCase(), phase: r.phase, updated: now() }); save(); render(); }
  },
  'open-project'() { go('projects'); },
  'project-tasks'(id) { ui.project = id; go('tasks'); },
  'project-notes'(id) { ui.project = id; ui.folder = 'all'; go('notes'); },
  'go-tasks'() { ui.project = 'all'; go('tasks'); },
  async 'new-task'() {
    const r = await ask('Νέο task', [{ name: 'title', label: 'Τι πρέπει να γίνει;', req: 1 }, { name: 'projectId', label: 'Project', type: 'select', value: ui.project === 'all' ? '' : ui.project, options: projOpts() }, { name: 'prio', label: 'Προτεραιότητα', type: 'select', value: 'med', options: Object.entries(PRIO) }, { name: 'due', label: 'Προθεσμία', type: 'date' }]);
    if (r) { S.tasks.push({ id: uid(), title: r.title, projectId: r.projectId, status: 'todo', prio: r.prio, due: r.due, created: now() }); touchProject(r.projectId); save(); render(); }
  },
  async 'edit-task'(id) {
    const t = byId(S.tasks, id);
    const r = await ask('Επεξεργασία task', [{ name: 'title', label: 'Τίτλος', value: t.title, req: 1 }, { name: 'projectId', label: 'Project', type: 'select', value: t.projectId, options: projOpts() }, { name: 'status', label: 'Κατάσταση', type: 'select', value: t.status, options: STATUS }, { name: 'prio', label: 'Προτεραιότητα', type: 'select', value: t.prio, options: Object.entries(PRIO) }, { name: 'due', label: 'Προθεσμία', type: 'date', value: t.due }], { del: 1 });
    if (r === 'del') { S.tasks = S.tasks.filter(x => x.id !== id); save(); render(); }
    else if (r) { Object.assign(t, r); touchProject(t.projectId); save(); render(); }
  },
  move(id, el) {
    const t = byId(S.tasks, id), i = STATUS.findIndex(s => s[0] === t.status) + Number(el.dataset.d);
    if (STATUS[i]) { t.status = STATUS[i][0]; touchProject(t.projectId); save(); render(); }
  },
  'pick-folder'(id) { ui.folder = id; const first = S.notes.find(n => matchFolder(n)); ui.noteId = first ? first.id : null; render(); },
  'pick-note'(id) { ui.noteId = id; render(); },
  'open-note'(id) { const n = byId(S.notes, id); ui.noteId = id; ui.folder = 'all'; ui.project = 'all'; ui.preview = false; go('notes'); },
  async 'new-folder'() {
    const r = await ask('Νέος φάκελος', [{ name: 'name', label: 'Όνομα φακέλου', req: 1 }]);
    if (r) { const parent = byId(S.folders, ui.folder) ? ui.folder : null; const f = { id: uid(), name: r.name, parentId: parent }; S.folders.push(f); ui.folder = f.id; save(); render(); }
  },
  async 'edit-folder'() {
    const f = byId(S.folders, ui.folder);
    const r = await ask('Φάκελος', [{ name: 'name', label: 'Όνομα', value: f.name, req: 1 }], { del: 1 });
    if (r === 'del') { if (confirm('Διαγραφή φακέλου; Οι σημειώσεις του θα μείνουν χωρίς φάκελο.')) { descendants(f.id).forEach(id => S.notes.forEach(n => { if (n.folderId === id) n.folderId = ''; })); const gone = descendants(f.id); S.folders = S.folders.filter(x => !gone.includes(x.id)); ui.folder = 'all'; save(); render(); } }
    else if (r) { f.name = r.name; save(); render(); }
  },
  'new-note'() {
    const n = { id: uid(), title: '', body: '', folderId: byId(S.folders, ui.folder) ? ui.folder : '', projectId: ui.project === 'all' ? '' : ui.project, created: now(), updated: now() };
    S.notes.push(n); ui.noteId = n.id; ui.preview = false; save(); render(); const t = $('input.title'); if (t) t.focus();
  },
  'del-note'() { if (confirm('Διαγραφή σημείωσης;')) { S.notes = S.notes.filter(n => n.id !== ui.noteId); ui.noteId = null; save(); render(); } },
  'toggle-preview'() { ui.preview = !ui.preview; render(); },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }));
    a.download = `stock-hub-${today()}.json`; a.click(); URL.revokeObjectURL(a.href);
  },
};
function matchFolder(n) { return ui.folder === 'all' || (ui.folder === 'none' ? !n.folderId : descendants(ui.folder).includes(n.folderId)); }

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const nav = e.target.closest('#nav button');
  if (nav) { if (nav.dataset.view === 'tasks' || nav.dataset.view === 'notes') { /* κρατάμε φίλτρο */ } else ui.project = 'all'; return go(nav.dataset.view); }
  const el = e.target.closest('[data-action]');
  if (el && !el.disabled) { const a = actions[el.dataset.action]; if (a) a(el.dataset.id, el); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.filter === 'project') { ui.project = t.value; render(); }
  else if (t.dataset.noteField && (t.dataset.noteField === 'folderId' || t.dataset.noteField === 'projectId')) { const n = byId(S.notes, ui.noteId); n[t.dataset.noteField] = t.value; n.updated = now(); save(); render(); }
  else if (t.id === 'import') {
    const f = t.files[0]; if (!f) return;
    f.text().then(txt => { const d = JSON.parse(txt); if (!d.projects || !d.tasks || !d.notes || !d.folders) throw 0; if (confirm('Η εισαγωγή θα αντικαταστήσει τα τρέχοντα δεδομένα. Συνέχεια;')) { S = d; save(); render(); } }).catch(() => alert('Μη έγκυρο αρχείο backup.')).finally(() => { t.value = ''; });
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.resume) { const p = proj(t.dataset.resume); p.resume = t.value; p.updated = now(); saveSoon(); }
  else if (t.dataset.noteField === 'title' || t.dataset.noteField === 'body') {
    const n = byId(S.notes, ui.noteId); n[t.dataset.noteField] = t.value; n.updated = now(); saveSoon();
    if (t.dataset.noteField === 'title') { const li = document.querySelector(`[data-ntitle="${n.id}"]`); if (li) li.textContent = n.title || 'Χωρίς τίτλο'; }
    const m = $('#noteMeta'); if (m) m.textContent = 'Τελευταία αλλαγή μόλις τώρα';
  }
});
/* drag & drop tasks */
document.addEventListener('dragstart', e => { const c = e.target.closest('[data-task]'); if (c) e.dataTransfer.setData('text/plain', c.dataset.task); });
document.addEventListener('dragover', e => { const c = e.target.closest('[data-col]'); if (c) { e.preventDefault(); document.querySelectorAll('.col.over').forEach(x => x.classList.remove('over')); c.classList.add('over'); } });
document.addEventListener('drop', e => {
  const c = e.target.closest('[data-col]'); if (!c) return; e.preventDefault();
  const t = byId(S.tasks, e.dataTransfer.getData('text/plain')); if (t) { t.status = c.dataset.col; touchProject(t.projectId); save(); }
  render();
});
document.addEventListener('dragend', () => document.querySelectorAll('.col.over').forEach(x => x.classList.remove('over')));

if (!ui.noteId && S.notes[0]) ui.noteId = [...S.notes].sort((a, b) => b.updated - a.updated)[0].id;
render();
