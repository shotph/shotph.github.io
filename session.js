const $ = s => document.querySelector(s);
const mk = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
const say = (el, text = '', bad = false) => { el.textContent = text; el.classList.toggle('bad', !!bad); };
const ar = n => new Intl.NumberFormat('ar-EG').format(Number(n) || 0);
const sizeText = n => { n = Number(n) || 0; if (n < 1024) return n + ' بايت'; if (n < 1048576) return (n / 1024).toFixed(0) + ' ك.ب'; if (n < 1073741824) return (n / 1048576).toFixed(1) + ' م.ب'; return (n / 1073741824).toFixed(2) + ' ج.ب'; };
const dateText = s => { if (!s) return ''; try { return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(s + 'T00:00:00Z')); } catch { return s; } };

const token = (location.pathname.match(/\/s\/([a-f0-9]{24,64})/) || [])[1] || '';
const STORE = 'shot-session-' + token;
let photos = [], index = 0;

const show = which => {
  for (const id of ['checking', 'missing', 'unlock', 'gallery']) $('#' + id).hidden = id !== which;
};

async function jsonFetch(url, opts) {
  const r = await fetch(url, { ...opts, cache: 'no-store' });
  let v = null;
  try { v = await r.json(); } catch {}
  if (!r.ok) { const e = new Error((v && v.error) || 'unavailable'); e.status = r.status; throw e; }
  return v;
}

function remember(data) { try { sessionStorage.setItem(STORE, JSON.stringify(data)); } catch {} }
function recall() { try { const v = sessionStorage.getItem(STORE); return v ? JSON.parse(v) : null; } catch { return null; } }

async function loadGallery(unlocked) {
  const res = await fetch('/api/orders/' + unlocked.orderId, {
    headers: { Authorization: 'Bearer ' + unlocked.token }, cache: 'no-store'
  });
  if (!res.ok) throw new Error('unauthorized');
  const data = await res.json();
  const allow = new Set(unlocked.assets || []);
  photos = (data.photos || []).filter(p => !allow.size || allow.has(p.id));
  $('#gallery-title').textContent = data.order.title || '';
  $('#gallery-meta').textContent = [dateText(data.order.date), sizeText(data.order.bytes)].filter(Boolean).join(' · ');
  $('#photo-count').textContent = ar(photos.length) + ' صورة في الجلسة';
  $('#download-all').href = data.download || '#';
  const box = $('#photos');
  box.innerHTML = '';
  photos.forEach((p, i) => {
    const b = mk('button');
    b.type = 'button';
    b.setAttribute('aria-label', 'افتح ' + (p.label || 'صورة'));
    const img = mk('img');
    img.alt = p.label || ''; img.loading = 'lazy'; img.decoding = 'async';
    img.src = p.preview || p.full;
    img.addEventListener('error', () => { b.classList.add('broken'); img.alt = 'الصورة مش متاحة'; });
    b.append(img);
    b.addEventListener('click', () => openViewer(i));
    box.append(b);
  });
  if (!photos.length) { $('#photos-note').hidden = false; $('#photos-note').textContent = 'الجلسة دي لسه من غير صور.'; }
  show('gallery');
}

function openViewer(i) {
  index = i;
  paintViewer();
  $('#viewer').showModal();
}
function paintViewer() {
  const p = photos[index];
  if (!p) return;
  $('#viewer-img').src = p.full;
  $('#viewer-img').alt = p.label || '';
  $('#viewer-index').textContent = (index + 1) + ' / ' + photos.length;
  $('#viewer-save').href = p.full + (p.full.includes('?') ? '&' : '?') + 'download=1';
  $('#viewer-prev').disabled = index === 0;
  $('#viewer-next').disabled = index === photos.length - 1;
}
$('#viewer-prev').addEventListener('click', () => { if (index > 0) { index--; paintViewer(); } });
$('#viewer-next').addEventListener('click', () => { if (index < photos.length - 1) { index++; paintViewer(); } });
$('#viewer-close').addEventListener('click', () => $('#viewer').close());
$('#viewer').addEventListener('click', ev => { if (ev.target === $('#viewer')) $('#viewer').close(); });
document.addEventListener('keydown', ev => {
  if (!$('#viewer').open) return;
  if (ev.key === 'ArrowLeft') $('#viewer-next').click();
  if (ev.key === 'ArrowRight') $('#viewer-prev').click();
  if (ev.key === 'Escape') $('#viewer').close();
});

async function start() {
  if (!token) return show('missing');
  let info = null;
  try { info = await jsonFetch('/api/new/s/' + token); }
  catch (e) { return show('missing'); }
  const s = info.session;
  $('#unlock-title').textContent = s.title || 'صورك جاهزة';
  $('#unlock-meta').textContent = [dateText(s.date), ar(s.photos) + ' صورة'].filter(Boolean).join(' · ');
  if (s.state !== 'ready') {
    show('unlock');
    $('#unlock-form').querySelector('button').disabled = true;
    say($('#unlock-msg'), 'الجلسة لسه بتترفع. جرّب تاني بعد شوية.');
    return;
  }
  const saved = recall();
  if (saved && saved.token && saved.orderId) {
    try { await loadGallery(saved); return; } catch (e) { sessionStorage.removeItem(STORE); }
  }
  show('unlock');
}

$('#unlock-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const form = ev.currentTarget;
  const msg = $('#unlock-msg');
  const btn = form.querySelector('button');
  say(msg, 'بنفتح…');
  btn.disabled = true;
  try {
    const r = await jsonFetch('/api/new/s/' + token + '/unlock', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: form.elements.password.value })
    });
    const unlocked = { token: r.token, orderId: r.orderId, assets: r.assets };
    remember(unlocked);
    form.reset();
    say(msg, '');
    await loadGallery(unlocked);
  } catch (e) {
    const map = { password: 'الباسورد مش صح.', slow: 'محاولات كتير. استنى شوية.', not_ready: 'الجلسة لسه بتترفع.', not_found: 'اللينك مش موجود.' };
    say(msg, map[e.message] || 'حصلت مشكلة. جرّب تاني.', true);
  } finally { btn.disabled = false; }
});

start();
