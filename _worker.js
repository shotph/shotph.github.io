// Shot PhotoGraphy - client portal worker
// Runs on Cloudflare Pages (advanced mode) for the project `shotphx`.
// Everything that already existed on the project (auth, uploads, photo serving,
// zip download, bookings, backups) is served by the previous deployment through
// PORTAL_ORIGIN. This worker adds the job/session layer and the new admin UI.

const DEFAULT_ORIGIN = 'https://5f4070f4.shotphx.pages.dev';
const KINDS = ['تجاري', 'مناسبات', 'ميديا', 'أفراح', 'يوم كامل'];


const originOf = env => String((env && env.PORTAL_ORIGIN) || DEFAULT_ORIGIN).replace(/\/+$/, '');

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra }
  });
const bad = (code, status = 400) => json({ error: code }, status);

const randHex = n => {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
};

async function proxy(request, env, url) {
  const target = originOf(env) + url.pathname + url.search;
  const headers = new Headers();
  for (const [k, v] of request.headers) {
    const lk = k.toLowerCase();
    if (lk === 'host' || lk === 'cf-ray' || lk === 'cf-worker') continue;
    headers.set(k, v);
  }
  // The upstream checks Origin/Referer against its own host. Requests that came
  // same-origin to us (the portal and admin pages) are rewritten to it; a real
  // cross-origin caller such as the gallery on github.io keeps its own Origin.
  const origin = headers.get('origin');
  const firstParty = origin === url.origin || origin === 'https://shotph.github.io' || origin === 'https://www.shotph.github.io';
  if (origin && firstParty) headers.set('origin', originOf(env));
  const referer = headers.get('referer');
  if (referer && referer.startsWith(url.origin + '/')) headers.set('referer', originOf(env) + referer.slice(url.origin.length));
  const init = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;
  const res = await fetch(target, init);
  const out = new Headers(res.headers);
  const cookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
  if (cookies.length) {
    out.delete('set-cookie');
    for (const c of cookies) out.append('set-cookie', c);
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

async function servePage(env, url, file) {
  const res = await env.ASSETS.fetch(new URL(file, url).toString());
  const headers = new Headers(res.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-cache');
  return new Response(res.body, { status: res.status, headers });
}

const BOOKING_ORIGINS = new Set(['https://shotph.github.io', 'https://www.shotph.github.io']);

function corsHeaders(request) {
  const origin = request.headers.get('origin') || '';
  const allow = BOOKING_ORIGINS.has(origin) ? origin : '';
  return {
    ...(allow ? { 'access-control-allow-origin': allow, vary: 'Origin' } : {}),
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '86400'
  };
}

async function createBooking(request, env) {
  const cors = corsHeaders(request);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const body = await request.json().catch(() => null);
  if (!body) return json({ error: 'invalid' }, 400, cors);
  const clean = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  const name = clean(body.name, 90);
  const phone = clean(body.phone, 32);
  const service = clean(body.service, 40);
  const date = clean(body.date, 10);
  const notes = clean(body.notes, 1200);
  if (name.length < 2 || phone.replace(/\D/g, '').length < 8 || !service || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return json({ error: 'invalid' }, 400, cors);
  }
  if (clean(body.website, 40)) return json({ ok: true }, 200, cors); // honeypot
  const id = randHex(8).toUpperCase();
  await env.DB.prepare(
    "INSERT INTO bookings (id, created_at, service, client_name, phone, when_preferred, details, status) VALUES (?,?,?,?,?,?,?,'new')"
  ).bind(id, Math.floor(Date.now() / 1000), service, name, phone, date, notes).run();
  return json({ ok: true, id }, 200, cors);
}

async function requireOwner(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!/^Bearer .+/.test(auth)) return false;
  try {
    const r = await fetch(originOf(env) + '/api/owner/orders', { headers: { Authorization: auth }, cache: 'no-store' });
    if (r.status !== 200) return false;
    const j = await r.json().catch(() => null);
    return !!(j && Array.isArray(j.orders));
  } catch {
    return false;
  }
}

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14);

async function freeUsername(env, name) {
  const base = slug(name).length >= 3 ? slug(name) : 'client';
  for (let i = 0; i < 40; i++) {
    const cand = base + (i ? String(i + 1) : '');
    const hit = await env.DB.prepare('SELECT id FROM users WHERE username=?').bind(cand).first();
    if (!hit) return cand;
  }
  return base + randHex(3);
}

const JOB_SELECT = `
  SELECT o.id, o.title, o.order_date AS date, o.state, o.kind, o.created_at,
         (SELECT COALESCE(SUM(so.bytes),0) FROM stored_objects so WHERE so.order_id=o.id AND so.purged_at IS NULL) AS bytes,
         u.id AS client_id, u.display_name AS client_name, u.username,
         (SELECT COUNT(*) FROM order_assets a WHERE a.order_id=o.id AND a.kind='photo') AS photos,
         (SELECT COUNT(*) FROM job_sessions s WHERE s.order_id=o.id) AS uploads,
         (SELECT MAX(s.created_at) FROM job_sessions s WHERE s.order_id=o.id) AS last_upload
    FROM orders o JOIN users u ON u.id=o.client_id`;

async function handleNew(request, env, url) {
  const auth = request.headers.get('Authorization') || '';
  const path = url.pathname.replace(/^\/api\/new/, '');
  const method = request.method;
  let m;

  // ---- public: session link ----
  if ((m = path.match(/^\/s\/([a-f0-9]{24,64})$/)) && method === 'GET') {
    const row = await env.DB.prepare(
      `SELECT s.id, s.label, s.state, s.created_at, s.photo_count, s.bytes,
              o.id AS order_id, o.title, o.order_date AS date
         FROM job_sessions s JOIN orders o ON o.id=s.order_id WHERE s.token=?`
    ).bind(m[1]).first();
    if (!row) return bad('not_found', 404);
    return json({
      session: {
        label: row.label, state: row.state, photos: row.photo_count, bytes: row.bytes,
        created_at: row.created_at, title: row.title, date: row.date
      }
    });
  }

  if ((m = path.match(/^\/s\/([a-f0-9]{24,64})\/unlock$/)) && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const row = await env.DB.prepare(
      `SELECT s.id, s.state, s.order_id, o.state AS order_state, u.username
         FROM job_sessions s JOIN orders o ON o.id=s.order_id JOIN users u ON u.id=o.client_id
        WHERE s.token=?`
    ).bind(m[1]).first();
    if (!row) return bad('not_found', 404);
    if (row.state !== 'ready') return bad('not_ready', 409);
    const r = await fetch(originOf(env) + '/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: row.username, password: String(body.password || '') })
    });
    if (r.status !== 200) return bad(r.status === 429 ? 'slow' : 'password', r.status === 429 ? 429 : 403);
    const j = await r.json().catch(() => null);
    if (!j || !j.token) return bad('unavailable', 502);
    const assets = await env.DB.prepare(
      'SELECT asset_id FROM session_assets WHERE session_id=? ORDER BY position, asset_id'
    ).bind(row.id).all();
    const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    const cookies = typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [];
    for (const c of cookies) headers.append('set-cookie', c);
    return new Response(JSON.stringify({
      token: j.token,
      orderId: row.order_id,
      assets: (assets.results || []).map(x => x.asset_id)
    }), { headers });
  }

  // ---- everything below is owner only ----
  if (!(await requireOwner(request, env))) return bad('unauthorized', 401);

  if (path === '/bootstrap' && method === 'GET') {
    const jobs = await env.DB.prepare(JOB_SELECT + ' ORDER BY COALESCE(o.created_at,0) DESC, o.order_date DESC').all();
    const clients = await env.DB.prepare(
      "SELECT id, username, display_name FROM users WHERE role='client' ORDER BY display_name"
    ).all();
    const totals = await env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM orders) AS jobs,
              (SELECT COUNT(*) FROM order_assets WHERE kind='photo') AS photos,
              (SELECT COUNT(*) FROM job_sessions) AS uploads`
    ).first();
    const owner = await env.DB.prepare("SELECT username FROM users WHERE role='owner' ORDER BY created_at LIMIT 1").first();
    return json({ jobs: jobs.results || [], clients: clients.results || [], totals: totals || {}, kinds: KINDS, ownerUsername: (owner && owner.username) || '' });
  }

  if (path === '/bookings' && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT id, created_at, service, client_name, phone, when_preferred, details, status FROM bookings ORDER BY created_at DESC LIMIT 200'
    ).all();
    return json({ bookings: rows.results || [] });
  }

  if ((m = path.match(/^\/bookings\/([^/]+)\/status$/)) && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const st = String(body.status || '');
    if (!['new', 'reviewed', 'closed'].includes(st)) return bad('status');
    await env.DB.prepare('UPDATE bookings SET status=? WHERE id=?').bind(st, m[1]).run();
    return json({ ok: true });
  }

  if (path === '/jobs' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const kind = String(body.kind || '').trim();
    if (!KINDS.includes(kind)) return bad('kind');
    const title = String(body.title || '').trim().slice(0, 90);
    if (!title) return bad('title');
    const date = String(body.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad('date');

    let clientId = String(body.clientId || '').trim();
    let username = null;
    let password = null;
    let clientName = String(body.clientName || '').trim().slice(0, 90);

    if (clientId) {
      const c = await env.DB.prepare("SELECT id, username, display_name FROM users WHERE id=? AND role='client'").bind(clientId).first();
      if (!c) return bad('client', 404);
      username = c.username;
      clientName = c.display_name;
    } else {
      if (!clientName) return bad('name');
      const uname = await freeUsername(env, clientName);
      const r = await fetch(originOf(env) + '/api/owner/clients', {
        method: 'POST',
        headers: { Authorization: auth, 'content-type': 'application/json' },
        body: JSON.stringify({ name: clientName, username: uname })
      });
      const j = await r.json().catch(() => null);
      if (!(r.status === 200 || r.status === 201) || !j || !j.id) return bad('client_create', 502);
      clientId = j.id;
      username = j.username;
      password = j.password;
    }

    const r2 = await fetch(originOf(env) + '/api/owner/orders', {
      method: 'POST',
      headers: { Authorization: auth, 'content-type': 'application/json' },
      body: JSON.stringify({ clientId, title, date })
    });
    const o = await r2.json().catch(() => null);
    if (!(r2.status === 200 || r2.status === 201) || !o || !o.id) return bad('order_create', 502);

    await env.DB.prepare('UPDATE orders SET kind=? WHERE id=?').bind(kind, o.id).run();
    return json({ job: { id: o.id, title, date, kind }, client: { id: clientId, username, name: clientName }, password });
  }

  if ((m = path.match(/^\/jobs\/([^/]+)\/sessions$/)) && method === 'GET') {
    const rows = await env.DB.prepare(
      'SELECT id, label, token, state, photo_count, bytes, created_at FROM job_sessions WHERE order_id=? ORDER BY created_at DESC'
    ).bind(m[1]).all();
    return json({ sessions: rows.results || [], base: url.origin + '/s/' });
  }

  if ((m = path.match(/^\/jobs\/([^/]+)\/session$/)) && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const order = await env.DB.prepare('SELECT id, state, title FROM orders WHERE id=?').bind(m[1]).first();
    if (!order) return bad('not_found', 404);
    if (order.state === 'archived') return bad('archived', 409);
    // The upload endpoint only accepts photos while the job is a draft, so a new
    // session on an already-delivered job reopens it and finish() publishes again.
    if (order.state === 'ready') await env.DB.prepare("UPDATE orders SET state='draft' WHERE id=?").bind(order.id).run();
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM job_sessions WHERE order_id=?').bind(order.id).first();
    const n = (count && count.n) || 0;
    const label = String(body.label || '').trim().slice(0, 60) || `جلسة ${n + 1}`;
    const id = randHex(12);
    const token = randHex(24);
    await env.DB.prepare(
      'INSERT INTO job_sessions (id, order_id, label, token, created_at, state, photo_count, bytes) VALUES (?,?,?,?,?,?,0,0)'
    ).bind(id, order.id, label, token, Math.floor(Date.now() / 1000), 'uploading').run();
    const maxp = await env.DB.prepare(
      "SELECT COALESCE(MAX(position)+1,0) AS next FROM order_assets WHERE order_id=? AND kind='photo'"
    ).bind(order.id).first();
    return json({
      session: { id, token, label, orderId: order.id },
      nextPos: (maxp && maxp.next) || 0,
      link: url.origin + '/s/' + token
    });
  }

  if ((m = path.match(/^\/sessions\/([^/]+)\/asset$/)) && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const s = await env.DB.prepare('SELECT id, order_id FROM job_sessions WHERE id=?').bind(m[1]).first();
    if (!s) return bad('not_found', 404);
    const assetId = String(body.assetId || '').trim();
    if (!/^[a-f0-9]{8,64}$/.test(assetId)) return bad('asset');
    const bytes = Math.max(0, Number(body.bytes) || 0);
    const pos = await env.DB.prepare('SELECT COALESCE(MAX(position)+1,0) AS next FROM session_assets WHERE session_id=?').bind(s.id).first();
    await env.DB.prepare('INSERT OR IGNORE INTO session_assets (session_id, asset_id, position) VALUES (?,?,?)')
      .bind(s.id, assetId, (pos && pos.next) || 0).run();
    await env.DB.prepare('UPDATE job_sessions SET photo_count=photo_count+1, bytes=bytes+? WHERE id=?').bind(bytes, s.id).run();
    return json({ ok: true });
  }

  if ((m = path.match(/^\/jobs\/([^/]+)\/publish$/)) && method === 'POST') {
    const r = await fetch(originOf(env) + `/api/owner/orders/${m[1]}/publish`, {
      method: 'POST', headers: { Authorization: auth, 'content-type': 'application/json' }, body: '{}'
    });
    return json({ ok: r.status === 200 });
  }

  if ((m = path.match(/^\/sessions\/([^/]+)\/finish$/)) && method === 'POST') {
    const s = await env.DB.prepare('SELECT id, order_id, token FROM job_sessions WHERE id=?').bind(m[1]).first();
    if (!s) return bad('not_found', 404);
    await env.DB.prepare("UPDATE job_sessions SET state='ready' WHERE id=?").bind(s.id).run();
    const order = await env.DB.prepare('SELECT id, state FROM orders WHERE id=?').bind(s.order_id).first();
    let published = false;
    if (order && order.state === 'draft') {
      const r = await fetch(originOf(env) + `/api/owner/orders/${order.id}/publish`, {
        method: 'POST',
        headers: { Authorization: auth, 'content-type': 'application/json' },
        body: '{}'
      });
      published = r.status === 200;
    }
    return json({ ok: true, published, link: url.origin + '/s/' + s.token });
  }

  if ((m = path.match(/^\/sessions\/([^/]+)$/)) && method === 'DELETE') {
    const s = await env.DB.prepare('SELECT id FROM job_sessions WHERE id=?').bind(m[1]).first();
    if (!s) return bad('not_found', 404);
    await env.DB.prepare('DELETE FROM session_assets WHERE session_id=?').bind(s.id).run();
    await env.DB.prepare('DELETE FROM job_sessions WHERE id=?').bind(s.id).run();
    return json({ ok: true });
  }

  return bad('not_found', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path.startsWith('/api/new/')) {
      try {
        return await handleNew(request, env, url);
      } catch (e) {
        return json({ error: 'server', diagnostic: String(e && e.message || e).slice(0, 200) }, 500);
      }
    }

    if (path === '/api/booking') {
      if (request.method === 'POST' || request.method === 'OPTIONS') return createBooking(request, env);
    }

    if (path.startsWith('/api/')) return proxy(request, env, url);

    if (path === '/legacy-admin' || path === '/legacy-admin.html') {
      const u = new URL('/admin.html', url);
      return proxy(request, env, u);
    }

    if (path === '/s' || path.startsWith('/s/')) return servePage(env, url, '/session.page');

    if (path === '/admin' || path === '/admin/' || path === '/admin.html') return servePage(env, url, '/admin.page');
    if (path === '/session' || path === '/session.html') return servePage(env, url, '/session.page');
    if (path === '/portal' || path === '/portal/' || path === '/portal.html') return servePage(env, url, '/portal.page');

    const res = await env.ASSETS.fetch(request);
    if (res.status === 404) return proxy(request, env, url);
    return res;
  }
};
