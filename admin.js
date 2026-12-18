const TOKEN_KEY = 'shot-session-token';
const $ = s => document.querySelector(s);
const mk = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const say = (el, text = '', bad = false) => { if (!el) return; el.textContent = text; el.classList.toggle('bad', !!bad); };
const savedToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const saveToken = t => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} };
const sizeText = n => { n = Number(n) || 0; if (n < 1024) return n + ' بايت'; if (n < 1048576) return (n / 1024).toFixed(0) + ' ك.ب'; if (n < 1073741824) return (n / 1048576).toFixed(1) + ' م.ب'; return (n / 1073741824).toFixed(2) + ' ج.ب'; };
const ar = n => new Intl.NumberFormat('ar-EG').format(Number(n) || 0);
const cairo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
const dateText = s => { if (!s) return ''; try { return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(s + 'T00:00:00Z')); } catch { return s; } };

const errors = {
  unauthorized: 'جلستك خلصت. سجّل دخول تاني.',
  password: 'كلمة السر مش صح.',
  slow: 'محاولات كتير. استنى شوية وجرب تاني.',
  capacity: 'المساحة قربت تخلص والرفع اتوقف.',
  kind: 'اختار نوع العمل من الخمسة.',
  title: 'اكتب اسم العمل.',
  date: 'اختار تاريخ التصوير.',
  name: 'اكتب اسم العميل.',
  client: 'العميل مش موجود.',
  client_create: 'ما قدرناش نعمل حساب العميل. جرّب تاني.',
  order_create: 'ما قدرناش نعمل العمل. جرّب تاني.',
  not_found: 'مش لاقي الحاجة دي.',
  not_ready: 'الجلسة لسه بتترفع.',
  server: 'حصل خطأ في السيرفر. جرّب تاني.'
};

async function api(path, { method = 'GET', data, body } = {}) {
  const headers = {};
  if (method === 'PUT') headers['Content-Type'] = 'application/octet-stream';
  else if (method !== 'GET' && method !== 'DELETE') headers['Content-Type'] = 'application/json';
  const t = savedToken();
  if (t) headers.Authorization = 'Bearer ' + t;
  const r = await fetch('/api/' + path, {
    method, headers, cache: 'no-store',
    body: body ?? (method === 'POST' ? JSON.stringify(data || {}) : undefined)
  });
  let value = null;
  try { value = await r.json(); } catch { throw new Error('unavailable'); }
  if (!r.ok) { const e = new Error(value.error || 'unavailable'); e.diagnostic = value.diagnostic; throw e; }
  return value;
}
const newApi = (path, opts) => api('new/' + path, opts);
const fail = (el, e) => say(el, (errors[e.message] || e.message || errors.server) + (e.diagnostic ? ' (' + e.diagnostic + ')' : ''), true);

let state = { jobs: [], clients: [], totals: {}, storage: null, lastLink: '', lastCreds: '', busy: false };

function show(panel) {
  $('#checking').hidden = panel !== 'checking';
  $('#login-panel').hidden = panel !== 'login';
  $('#owner-panel').hidden = panel !== 'owner';
  $('#logout').hidden = panel !== 'owner';
}

async function boot() {
  if (!savedToken()) return show('login');
  try {
    const b = await newApi('bootstrap');
    state.jobs = b.jobs; state.clients = b.clients; state.totals = b.totals; state.ownerUsername = b.ownerUsername || '';
    show('owner');
    render();
    loadStorage();
    loadBookings();
  } catch (e) {
    saveToken('');
    show('login');
  }
}

async function loadStorage() {
  try {
    const o = await api('owner/orders');
    if (o && o.storage) {
      state.storage = o.storage;
      const el = $('#capacity');
      el.hidden = false;
      el.textContent = `مساحة الصور: ${sizeText(o.storage.used)} من ${sizeText(o.storage.cap)}.`;
      el.classList.toggle('bad', o.storage.used > o.storage.cap * 0.9);
    }
  } catch {}
}

function render() {
  $('#totals').textContent = `${ar(state.totals.jobs || 0)} عمل · ${ar(state.totals.photos || 0)} صورة · ${ar(state.totals.uploads || 0)} رفعة`;

  const cs = $('#client-select');
  cs.innerHTML = '';
  cs.append(new Option('＋ عميل جديد', ''));
  for (const c of state.clients) cs.append(new Option(c.display_name + ' — ' + c.username, c.id));

  const js = $('#job-select');
  const keep = js.value;
  js.innerHTML = '';
  js.append(new Option('اختار العمل…', ''));
  for (const j of state.jobs) {
    js.append(new Option(`${j.client_name} — ${j.title} · ${j.kind || 'بدون نوع'} · ${ar(j.photos)} صورة · ${ar(j.uploads)} رفعة`, j.id));
  }
  if (keep) js.value = keep;

  renderJobs();
  updateJobInfo();
}

function stateChip(job) {
  if (job.state === 'ready') return ['متاح للعميل', 'chip ok'];
  if (job.state === 'archived') return ['مش متاح', 'chip off'];
  return ['مسودة', 'chip warn'];
}

function renderJobs() {
  const box = $('#jobs-list');
  box.innerHTML = '';
  if (!state.jobs.length) { box.append(mk('p', 'لسه مفيش أعمال. اعمل عمل من الخطوة ١.', 'step-hint')); return; }
  for (const j of state.jobs) {
    const card = mk('article', undefined, 'job-card');
    const head = mk('div', undefined, 'job-head');
    const title = mk('div', undefined, 'job-title');
    title.append(mk('h3', j.title));
    const meta = mk('p', undefined, 'job-meta');
    meta.append(mk('span', j.client_name));
    meta.append(mk('span', ' · '));
    meta.append(mk('span', dateText(j.date)));
    meta.append(mk('span', ' · '));
    meta.append(mk('span', j.kind || 'بدون نوع', 'chip kind'));
    title.append(meta);
    head.append(title);
    const [stText, stCls] = stateChip(j);
    head.append(mk('span', stText, stCls));
    card.append(head);

    const counters = mk('div', undefined, 'counters');
    counters.append(counter(ar(j.photos), 'صورة'));
    counters.append(counter(ar(j.uploads), 'رفعة'));
    card.append(counters);

    const actions = mk('div', undefined, 'row-actions');
    const sessionsBtn = mk('button', 'الجلسات واللينكات', 'pill outline');
    sessionsBtn.type = 'button';
    const list = mk('div', undefined, 'session-list');
    list.hidden = true;
    sessionsBtn.addEventListener('click', async () => {
      if (!list.hidden) { list.hidden = true; return; }
      list.hidden = false;
      list.innerHTML = '';
      list.append(mk('p', 'بنقرا الجلسات…', 'step-hint'));
      try {
        const r = await newApi(`jobs/${j.id}/sessions`);
        list.innerHTML = '';
        if (!r.sessions.length) list.append(mk('p', 'مفيش جلسات على العمل ده.', 'step-hint'));
        for (const s of r.sessions) {
          const row = mk('div', undefined, 'session-row');
          const info = mk('div');
          info.append(mk('b', s.label || 'جلسة'));
          info.append(mk('small', `${ar(s.photo_count)} صورة · ${sizeText(s.bytes)} · ${s.state === 'ready' ? 'جاهزة' : 'بتترفع'}`));
          row.append(info);
          const link = r.base + s.token;
          const a = mk('a', 'افتح', 'pill outline');
          a.href = link; a.target = '_blank'; a.rel = 'noopener';
          const cp = mk('button', 'انسخ', 'pill outline'); cp.type = 'button';
          cp.addEventListener('click', () => copy(link, cp, 'اتنسخ'));
          const del = mk('button', 'احذف', 'pill danger'); del.type = 'button';
          del.addEventListener('click', async () => {
            if (!confirm('تحذف الجلسة دي من القائمة؟ الصور نفسها بتفضل على العمل.')) return;
            try { await newApi(`sessions/${s.id}`, { method: 'DELETE' }); sessionsBtn.click(); sessionsBtn.click(); refresh(); }
            catch (e) { alert(errors[e.message] || e.message); }
          });
          row.append(a, cp, del);
          list.append(row);
        }
      } catch (e) { list.innerHTML = ''; list.append(mk('p', errors[e.message] || e.message, 'message bad')); }
    });
    const uploadHere = mk('button', 'ارفع جلسة للعمل ده', 'pill primary');
    uploadHere.type = 'button';
    uploadHere.addEventListener('click', () => {
      $('#job-select').value = j.id;
      updateJobInfo();
      $('#step-2').scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('#files').focus();
    });
    actions.append(uploadHere, sessionsBtn);
    if (j.state === 'draft') {
      const pub = mk('button', 'افتح العمل للعميل', 'pill outline');
      pub.type = 'button';
      pub.addEventListener('click', async () => {
        pub.disabled = true;
        try { await newApi(`jobs/${j.id}/publish`, { method: 'POST', data: {} }); await refresh(); }
        catch (e) { alert(errors[e.message] || e.message); }
        finally { pub.disabled = false; }
      });
      actions.append(pub);
    }
    card.append(actions, list);
    box.append(card);
  }
}

async function loadBookings() {
  const box = $('#bookings-list');
  if (!box) return;
  try {
    const r = await newApi('bookings');
    box.innerHTML = '';
    if (!r.bookings.length) { box.append(mk('p', 'مفيش طلبات حجز لسه.', 'step-hint')); return; }
    for (const b of r.bookings) {
      const card = mk('article', undefined, 'job-card');
      const head = mk('div', undefined, 'job-head');
      const t = mk('div', undefined, 'job-title');
      t.append(mk('h3', b.client_name));
      const meta = mk('p', undefined, 'job-meta');
      meta.append(mk('span', b.service || ''));
      meta.append(mk('span', ' · '));
      meta.append(mk('span', b.when_preferred || ''));
      meta.append(mk('span', ' · '));
      meta.append(mk('span', b.phone, 'code'));
      t.append(meta);
      head.append(t);
      head.append(mk('span', b.status === 'new' ? 'جديد' : b.status === 'reviewed' ? 'اتشاف' : 'مقفول', b.status === 'new' ? 'chip warn' : 'chip ok'));
      card.append(head);
      if (b.details) card.append(mk('p', b.details, 'step-hint'));
      const acts = mk('div', undefined, 'row-actions');
      const digits = String(b.phone || '').replace(/\D/g, '');
      if (digits) {
        const wa = mk('a', 'واتساب', 'pill primary');
        wa.href = 'https://wa.me/' + digits; wa.target = '_blank'; wa.rel = 'noopener';
        acts.append(wa);
        const tel = mk('a', 'اتصال', 'pill outline');
        tel.href = 'tel:+' + digits;
        acts.append(tel);
      }
      if (b.status === 'new') {
        const seen = mk('button', 'اتشاف', 'pill outline');
        seen.type = 'button';
        seen.addEventListener('click', async () => { await newApi('bookings/' + b.id + '/status', { method: 'POST', data: { status: 'reviewed' } }); loadBookings(); });
        acts.append(seen);
      }
      if (b.status !== 'closed') {
        const done = mk('button', 'اقفل', 'pill outline');
        done.type = 'button';
        done.addEventListener('click', async () => { await newApi('bookings/' + b.id + '/status', { method: 'POST', data: { status: 'closed' } }); loadBookings(); });
        acts.append(done);
      }
      card.append(acts);
      box.append(card);
    }
  } catch (e) { box.innerHTML = ''; box.append(mk('p', errors[e.message] || e.message, 'message bad')); }
}

function counter(n, label) {
  const d = mk('div', undefined, 'counter');
  d.append(mk('b', n), mk('small', label));
  return d;
}

async function copy(text, btn, done) {
  try {
    await navigator.clipboard.writeText(text);
    if (btn) { const old = btn.textContent; btn.textContent = done || 'اتنسخ'; setTimeout(() => { btn.textContent = old; }, 1600); }
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); if (btn) { const old = btn.textContent; btn.textContent = done || 'اتنسخ'; setTimeout(() => { btn.textContent = old; }, 1600); } } catch {}
    ta.remove();
  }
}

function updateJobInfo() {
  const id = $('#job-select').value;
  const j = state.jobs.find(x => x.id === id);
  $('#job-pick-info').textContent = j
    ? `${j.client_name} · ${dateText(j.date)} · ${ar(j.photos)} صورة · ${ar(j.uploads)} رفعة لحد دلوقتي`
    : '';
}

async function refresh() {
  const b = await newApi('bootstrap');
  state.jobs = b.jobs; state.clients = b.clients; state.totals = b.totals;
  render();
}

// ---------- step 1 ----------
$('#client-select').addEventListener('change', () => {
  const id = $('#client-select').value;
  const row = $('#client-name-row');
  row.hidden = !!id;
  const input = row.querySelector('input');
  input.required = !id;
});

$('#job-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.currentTarget;
  const msg = $('#job-msg');
  const btn = form.querySelector('button[type=submit]');
  const data = {
    clientId: form.elements.clientId.value || '',
    clientName: form.elements.clientName.value.trim(),
    title: form.elements.title.value.trim(),
    kind: form.elements.kind.value,
    date: form.elements.date.value
  };
  say(msg, 'بنعمل العمل…');
  btn.disabled = true;
  try {
    const r = await newApi('jobs', { method: 'POST', data });
    state.lastCreds = `اسم المستخدم: ${r.client.username}\n${r.password ? 'الباسورد: ' + r.password : 'الباسورد: نفس باسورد العميل القديم'}`;
    state.lastLink = '';
    $('#job-result-title').textContent = `${r.job.title} — ${r.client.name || ''} · ${r.job.kind}`;
    $('#new-username').textContent = r.client.username;
    $('#new-password').textContent = r.password || '—';
    $('#new-password-row').hidden = !r.password;
    $('#job-result-note').textContent = r.password
      ? 'الباسورد بيظهر مرة واحدة بس. انسخه وابعته للعميل بعد الرفع.'
      : 'العميل ده كان موجود، فهيستخدم نفس اسم المستخدم والباسورد القديم.';
    $('#job-result').hidden = false;
    $('#job-result').dataset.jobId = r.job.id;
    say(msg, 'العمل اتعمل. كمّل من الخطوة ٢.');
    form.elements.title.value = '';
    form.elements.clientName.value = '';
    await refresh();
  } catch (e) { fail(msg, e); }
  finally { btn.disabled = false; }
});

$('#copy-creds').addEventListener('click', ev => copy(state.lastCreds, ev.currentTarget, 'اتنسخت'));
$('#goto-upload').addEventListener('click', () => {
  const id = $('#job-result').dataset.jobId;
  if (id) { $('#job-select').value = id; updateJobInfo(); }
  $('#step-2').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('#files').focus();
});

// ---------- step 2 ----------
$('#job-select').addEventListener('change', updateJobInfo);

const IMAGE_RE = /\.(jpe?g|png|webp|avif)$/i;
const ARCHIVE_RE = /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i;
const mimeOf = name => {
  const n = name.toLowerCase();
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.webp')) return 'image/webp';
  if (n.endsWith('.avif')) return 'image/avif';
  return 'image/jpeg';
};
const sha256 = async blob => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), x => x.toString(16).padStart(2, '0')).join('');

let crc32fn = null;
async function crcOf(blob) {
  if (!crc32fn) { const m = await import('/zip.js'); crc32fn = m.crc32; }
  return crc32fn(blob);
}

async function filesFromInput(fileList) {
  const images = [];
  const archives = [];
  for (const f of fileList) {
    if (ARCHIVE_RE.test(f.name)) archives.push(f);
    else if (IMAGE_RE.test(f.name) || /^image\/(jpeg|png|webp|avif)$/.test(f.type)) images.push(f);
  }
  const out = images.slice();
  const skipped = [];
  if (archives.length) {
    const { Archive } = await import('/lib/libarchive.js');
    Archive.init({ workerUrl: '/lib/worker-bundle.js' });
    for (const a of archives) {
      say($('#upload-msg'), `بنفك الأرشيف: ${a.name}…`);
      try {
        const archive = await Archive.open(a);
        const enc = await archive.hasEncryptedData();
        if (enc) { skipped.push(`${a.name} (محمي بباسورد)`); continue; }
        const entries = await archive.getFilesArray();
        for (const entry of entries) {
          const name = entry.file && entry.file.name ? entry.file.name : '';
          if (!IMAGE_RE.test(name)) continue;
          const blob = await entry.file.extract();
          out.push(new File([blob], name.split('/').pop(), { type: mimeOf(name) }));
        }
      } catch (e) {
        skipped.push(`${a.name} (مقدرناش نفتحه)`);
      }
    }
  }
  return { files: out, skipped };
}

$('#upload-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  if (state.busy) return;
  const form = ev.currentTarget;
  const msg = $('#upload-msg');
  const btn = form.querySelector('button[type=submit]');
  const jobId = form.elements.jobId.value;
  const job = state.jobs.find(j => j.id === jobId);
  const picked = [...$('#files').files];
  if (!jobId || !job) return say(msg, 'اختار العمل الأول.', true);
  if (!picked.length) return say(msg, 'اختار صور أو أرشيف.', true);

  state.busy = true; btn.disabled = true;
  let createdSession = null;
  let uploadedCount = 0;
  $('#upload-result').hidden = true;
  const progress = $('#upload-progress');
  progress.hidden = false; progress.value = 0;
  try {
    const { files, skipped } = await filesFromInput(picked);
    if (!files.length) throw new Error('مفيش صور في اللي اخترته.');
    const limit = (state.storage && state.storage.chunkBytes) || 67108864;
    const tooBig = files.filter(f => f.size > limit);
    const usable = files.filter(f => f.size <= limit);
    if (!usable.length) throw new Error(`كل الصور أكبر من ${sizeText(limit)}.`);
    const totalBytes = usable.reduce((n, f) => n + f.size, 0);
    if (state.storage && state.storage.used + totalBytes > state.storage.cap) throw new Error('capacity');

    say(msg, 'بنعمل الجلسة…');
    const s = await newApi(`jobs/${jobId}/session`, { method: 'POST', data: { label: form.elements.label.value.trim() } });
    createdSession = s.session.id;
    const orderId = jobId;
    let pos = s.nextPos;
    for (let i = 0; i < usable.length; i++) {
      const f = usable[i];
      say(msg, `بنرفع ${i + 1} من ${usable.length} — ${f.name}`);
      progress.value = Math.round((i / usable.length) * 100);
      const args = new URLSearchParams({
        kind: 'photo', pos: String(pos + i), bytes: String(f.size), mime: f.type || mimeOf(f.name),
        name: f.name || '', checksum: await sha256(f), crc: String(await crcOf(f))
      });
      const r = await fetch(`/api/owner/orders/${orderId}/upload?${args}`, {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + savedToken(), 'Content-Type': 'application/octet-stream' },
        body: f
      });
      const j = await r.json().catch(() => null);
      if (!r.ok || !j || !j.id) throw new Error((j && j.error) || 'upload_failed');
      await newApi(`sessions/${s.session.id}/asset`, { method: 'POST', data: { assetId: j.id, bytes: f.size } });
      uploadedCount++;
    }
    progress.value = 100;
    say(msg, 'بنقفل الجلسة…');
    const fin = await newApi(`sessions/${s.session.id}/finish`, { method: 'POST', data: {} });
    state.lastLink = fin.link;
    const notes = [];
    if (tooBig.length) notes.push(`${tooBig.length} صورة أكبر من الحد واتخطت`);
    if (skipped.length) notes.push(...skipped);
    $('#upload-result-summary').textContent =
      `${ar(usable.length)} صورة على «${job.title}» — الجلسة جاهزة${notes.length ? ' · ' + notes.join(' · ') : ''}`;
    const a = $('#session-link');
    a.href = fin.link; a.textContent = fin.link;
    $('#upload-result').hidden = false;
    say(msg, 'الجلسة جاهزة. ابعت اللينك للعميل.');
    form.elements.label.value = '';
    $('#files').value = '';
    await refresh();
  } catch (e) {
    if (createdSession && !uploadedCount) {
      await newApi(`sessions/${createdSession}`, { method: 'DELETE' }).catch(() => {});
    }
    fail(msg, e);
    if (createdSession && uploadedCount) say(msg, (errors[e.message] || e.message) + ' — الصور اللي وصلت اتسجلت في الجلسة، تقدر تكمّل.', true);
  } finally {
    state.busy = false; btn.disabled = false; progress.hidden = true;
    refresh().catch(() => {});
  }
});

$('#copy-link').addEventListener('click', ev => copy(state.lastLink, ev.currentTarget, 'اتنسخ'));
$('#copy-send').addEventListener('click', ev => {
  const j = state.jobs.find(x => x.id === $('#job-select').value);
  const text = `صورك جاهزة على لينك شوت:\n${state.lastLink}\n\nادخل الباسورد اللي استلمته مننا وشوف الصور وحمّلها.`;
  copy(text, ev.currentTarget, 'اتنسخت');
});

$('#password-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.currentTarget;
  const msg = $('#password-msg');
  const password = form.elements.password.value;
  if (password.length < 28) return say(msg, 'الباسورد لازم ٢٨ حرف على الأقل.', true);
  const btn = form.querySelector('button[type=submit]');
  btn.disabled = true;
  say(msg, 'بنحفظ…');
  try {
    await api('owner/password', { method: 'POST', data: { username: state.ownerUsername, password } });
    form.reset();
    say(msg, 'الباسورد اتغير. استخدمه في الدخول الجاي.');
  } catch (e) { fail(msg, e); }
  finally { btn.disabled = false; }
});

// ---------- auth ----------
$('#login-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.currentTarget;
  const msg = $('#login-msg');
  say(msg, 'بندخل…');
  try {
    const r = await api('login', { method: 'POST', data: { username: form.elements.username.value.trim(), password: form.elements.password.value } });
    if (!r.account || r.account.role !== 'owner') { saveToken(''); return say(msg, 'الحساب ده للعملاء بس.', true); }
    saveToken(r.token);
    form.reset();
    await boot();
    say(msg, '');
  } catch (e) { fail(msg, e); }
});

$('#logout').addEventListener('click', async () => {
  try { await api('logout', { method: 'POST', data: {} }); } catch {}
  saveToken('');
  show('login');
});

// ---------- start ----------
$('#job-form').elements.date.value = cairo();
$('#client-name-row').hidden = false;
$('#job-form').elements.clientName.required = true;
boot();
