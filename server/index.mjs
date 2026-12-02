import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync, rmSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const dataDir = join(root, 'data');
const uploadsDir = join(dataDir, 'uploads');
mkdirSync(uploadsDir, { recursive: true });
const db = new DatabaseSync(join(dataDir, 'numero.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, full_name TEXT NOT NULL,
    phone TEXT, role TEXT NOT NULL CHECK (role IN ('admin','sales_agent','sales_manager','marketing_manager','listing_manager','content_manager')),
    password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS records (
    table_name TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL,
    owner_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    PRIMARY KEY(table_name,id)
  );
  CREATE INDEX IF NOT EXISTS records_name_created_idx ON records(table_name,created_at DESC);
`);

const hashPassword = (password, salt) => scryptSync(password, salt, 64).toString('hex');
const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
function safeFileTarget(base, name) {
  const target = resolve(base, name);
  const rel = relative(base, target);
  if (!rel || rel === '.' || rel.startsWith('..') || isAbsolute(rel)) return null;
  return target;
}
const seedFile = join(dataDir, 'test-accounts.local.json');
function makeUser(email, fullName, role, password) {
  const id = randomUUID();
  const salt = randomBytes(16).toString('hex');
  db.prepare('INSERT INTO users(id,email,full_name,role,password_hash,password_salt) VALUES(?,?,?,?,?,?)')
    .run(id, email, fullName, role, hashPassword(password, salt), salt);
  return { id, email, full_name: fullName, role };
}

if (process.env.NODE_ENV !== 'production' && !existsSync(seedFile) && db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) {
  const adminPassword = randomBytes(18).toString('base64url');
  const agentPassword = randomBytes(18).toString('base64url');
  makeUser('admin@numero.test', 'Numero Test Admin', 'admin', adminPassword);
  makeUser('agent@numero.test', 'Numero Test Agent', 'sales_agent', agentPassword);
  const credentials = {
    generated_at: new Date().toISOString(),
    accounts: [
      { role: 'admin', email: 'admin@numero.test', password: adminPassword },
      { role: 'sales_agent', email: 'agent@numero.test', password: agentPassword },
    ],
  };
  writeFileSync(seedFile, JSON.stringify(credentials, null, 2), { mode: 0o600 });
  chmodSync(seedFile, 0o600);
  console.info('NUMERO_TEST_ACCOUNTS=' + JSON.stringify(credentials));
}

const allowedTables = new Set([
  'properties', 'site_settings', 'buyer_inquiries', 'property_submissions', 'contact_submissions', 'site_visits',
  'lead_activities', 'blogs', 'profiles', 'user_roles', 'page_views', 'chat_conversations', 'chat_messages',
]);
const publicReadable = new Set(['properties', 'blogs', 'site_settings']);
const publicInsert = new Set(['buyer_inquiries', 'property_submissions', 'contact_submissions', 'site_visits', 'page_views', 'chat_conversations', 'chat_messages']);
const staffRoles = new Set(['admin','sales_agent','sales_manager','marketing_manager','listing_manager','content_manager']);
const adminOnly = new Set(['site_settings','property_submissions','blogs','profiles','user_roles','page_views','chat_conversations','chat_messages']);
const app = new Hono();
const listeners = new Set();
const broadcast = (table, event, record = null) => {
  const message = `event: change\ndata: ${JSON.stringify({ table, event, new: record })}\n\n`;
  for (const listener of listeners) if (!listener.publicOnly || publicReadable.has(table)) listener.send(message);
};

app.onError((err, c) => {
  console.error('[api]', err);
  return c.json({ error: { message: 'The request could not be completed.' } }, 500);
});
app.get('/api/health', (c) => c.json({ ok: true, name: 'Numero Ventures API' }));

async function currentUser(c) {
  const token = getCookie(c, 'nv_session');
  if (!token) return null;
  const row = db.prepare(`SELECT u.id,u.email,u.full_name,u.phone,u.role,u.active,s.expires_at
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`).get(tokenHash(token));
  if (!row || !row.active || row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(token));
    return null;
  }
  const { active, expires_at, ...user } = row;
  return user;
}
const requireStaff = (user) => user && staffRoles.has(user.role);
const requireAdmin = (user) => user?.role === 'admin';

const publicSiteUrl = (process.env.PUBLIC_SITE_URL || 'https://numeroventureltd.co.ke').replace(/\/$/, '');
const slugify = (value) => String(value || '').normalize('NFKD').toLowerCase()
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '').slice(0, 72).replace(/-$/g, '');
const propertySlug = (record) => record.seo_slug || `${slugify(`${record.title}-${record.location}`)}-${String(record.id).replace(/[^a-z0-9]/gi, '').slice(0, 8).toLowerCase()}`;
function propertyCanonical(record) {
  const fallback = `${publicSiteUrl}/property/${propertySlug(record)}`;
  if (!record.canonical_url) return fallback;
  try { const candidate = new URL(record.canonical_url, publicSiteUrl); return candidate.origin === new URL(publicSiteUrl).origin ? candidate.href : fallback; }
  catch { return fallback; }
}
const xmlEscape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');

app.get('/api/public/properties/:slug', (c) => {
  const requested = c.req.param('slug');
  const rows = recordGet.all('properties').map(decodeRow);
  const record = rows.find((row) => !row.is_demo && (row.id === requested || propertySlug(row) === requested));
  if (!record || !['available', 'sold'].includes(record.status)) return c.json({ error: { message: 'Property not found.' } }, 404);
  return c.json({ data: record, canonical_slug: propertySlug(record) }, 200, { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' });
});

const sitemapPaths = {
  pages: ['/', '/about', '/contact', '/properties', '/buyers', '/property-sellers', '/investors', '/property-developers', '/diaspora-investors', '/property-guides', '/frequently-asked-questions', '/blogs'],
  services: ['/our-services', '/services/property-sales-marketing', '/services/property-marketing', '/services/property-selling', '/services/property-appraisal', '/services/investment-consultancy', '/services/property-acquisition', '/services/buyer-advisory', '/services/developer-marketing'],
  guides: ['/property-guides/buying-land-in-kenya', '/property-guides/verify-title-deed-kenya', '/property-guides/official-land-search-kenya'],
};
const availableProperties = () => recordGet.all('properties').map(decodeRow).filter((row) => row.status === 'available' && !row.noindex && !row.is_demo);
const publishedBlogs = () => recordGet.all('blogs').map(decodeRow).filter((row) => row.published === true && !row.noindex && row.slug);
function urlset(entries) {
  const body = entries.map(({ loc, lastmod, images = [] }) => `  <url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${xmlEscape(new Date(lastmod).toISOString())}</lastmod>` : ''}${images.map((image) => `<image:image><image:loc>${xmlEscape(new URL(image, publicSiteUrl).href)}</image:loc></image:image>`).join('')}</url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>`;
}
function sendXml(c, xml) { c.header('Content-Type', 'application/xml; charset=utf-8'); c.header('Cache-Control', 'public, max-age=300'); return c.body(xml); }
app.get('/sitemap.xml', (c) => {
  const maps = ['pages', 'services', 'guides', 'categories', 'properties', 'vehicles', 'blogs'];
  const body = maps.map((name) => `<sitemap><loc>${xmlEscape(`${publicSiteUrl}/sitemap-${name}.xml`)}</loc></sitemap>`).join('');
  return sendXml(c, `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`);
});
app.get('/sitemap-pages.xml', (c) => sendXml(c, urlset(sitemapPaths.pages.map((path) => ({ loc: `${publicSiteUrl}${path}` })))));
app.get('/sitemap-services.xml', (c) => sendXml(c, urlset(sitemapPaths.services.map((path) => ({ loc: `${publicSiteUrl}${path}` })))));
app.get('/sitemap-guides.xml', (c) => sendXml(c, urlset(sitemapPaths.guides.map((path) => ({ loc: `${publicSiteUrl}${path}` })))));
app.get('/sitemap-categories.xml', (c) => {
  const rows = availableProperties();
  const definitions = { land: ['land', 'plot'], apartments: ['apartment'], houses: ['house'], commercial: ['commercial'] };
  const entries = Object.entries(definitions).filter(([, types]) => rows.some((row) => types.includes(row.property_type))).map(([category]) => ({ loc: `${publicSiteUrl}/properties/${category}` }));
  const locations = new Set(rows.map((row) => slugify(String(row.county || row.location || '').trim())).filter(Boolean));
  for (const location of locations) entries.push({ loc: `${publicSiteUrl}/locations/${location}` });
  return sendXml(c, urlset(entries));
});
app.get('/sitemap-properties.xml', (c) => sendXml(c, urlset(availableProperties().map((row) => ({ loc: propertyCanonical(row), lastmod: row.updated_at || row.created_at, images: row.images || (row.image_url ? [row.image_url] : []) })))));
app.get('/sitemap-vehicles.xml', (c) => sendXml(c, urlset([])));
app.get('/sitemap-blogs.xml', (c) => sendXml(c, urlset(publishedBlogs().map((row) => ({ loc: `${publicSiteUrl}/blog/${encodeURIComponent(row.slug)}`, lastmod: row.updated_at || row.published_at, images: row.featured_image ? [row.featured_image] : [] })))));

app.get('/robots.txt', (c) => {
  c.header('Content-Type', 'text/plain; charset=utf-8');
  c.header('Cache-Control', 'public, max-age=3600');
  return c.body(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /staff\nDisallow: /admin\n\nSitemap: ${publicSiteUrl}/sitemap.xml\n`);
});

const loginAttempts = new Map();
app.post('/api/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const ip = c.env?.incoming?.socket?.remoteAddress || 'local';
  const attempts = loginAttempts.get(ip) || { count: 0, started: Date.now() };
  if (Date.now() - attempts.started > 10 * 60 * 1000) { attempts.count = 0; attempts.started = Date.now(); }
  if (attempts.count >= 10) return c.json({ error: { message: 'Too many login attempts. Wait a few minutes and retry.' } }, 429);
  const user = db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(email);
  const salt = user?.password_salt || 'numero-unknown-user-salt';
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(user?.password_hash || '00'.repeat(64), 'hex');
  if (!user || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    attempts.count += 1; loginAttempts.set(ip, attempts);
    return c.json({ error: { message: 'Email or password is incorrect.' } }, 401);
  }
  loginAttempts.delete(ip);
  const token = randomBytes(32).toString('base64url');
  const expires = Date.now() + 1000 * 60 * 60 * 24 * 7;
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(tokenHash(token), user.id, expires);
  setCookie(c, 'nv_session', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'Lax', path: '/', maxAge: 60 * 60 * 24 * 7 });
  return c.json({ user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, phone: user.phone }, expires_at: expires });
});
app.get('/api/auth/session', async (c) => c.json({ user: await currentUser(c) }));
app.post('/api/auth/logout', (c) => {
  const token = getCookie(c, 'nv_session');
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(token));
  deleteCookie(c, 'nv_session', { path: '/' });
  return c.json({ ok: true });
});
app.patch('/api/auth/password', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: 'Authentication required.' } }, 401);
  const body = await c.req.json();
  if (typeof body.password !== 'string' || body.password.length < 12) return c.json({ error: { message: 'Use a password with at least 12 characters.' } }, 400);
  const salt = randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET password_hash=?,password_salt=? WHERE id=?').run(hashPassword(body.password, salt), salt, user.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
  deleteCookie(c, 'nv_session', { path: '/' });
  return c.json({ ok: true });
});
app.get('/api/config', (c) => c.json({ mapboxToken: process.env.MAPBOX_TOKEN || null }));

app.get('/api/events', async (c) => {
  const user = await currentUser(c);
  c.header('Content-Type', 'text/event-stream');
  c.header('Cache-Control', 'no-cache');
  c.header('Connection', 'keep-alive');
  const stream = new ReadableStream({
    start(controller) {
      const send = (message) => controller.enqueue(new TextEncoder().encode(message));
      const listener = { send, publicOnly: !user };
      listeners.add(listener);
      send(': connected\n\n');
      const timer = setInterval(() => send(': keepalive\n\n'), 25000);
      c.req.raw.signal.addEventListener('abort', () => { clearInterval(timer); listeners.delete(listener); try { controller.close(); } catch {} }, { once: true });
    },
  });
  return new Response(stream, { headers: c.res.headers });
});

function decodeRow(row) { try { return JSON.parse(row.payload); } catch { return {}; } }
function access(table, method, user, body) {
  if (!allowedTables.has(table)) return 'Unknown data collection.';
  if (method === 'GET') {
    if (user) {
      if (!requireStaff(user)) return 'Staff access required.';
      if (user.role === 'sales_agent' && table === 'buyer_inquiries') return null;
      return null;
    }
    if (!publicReadable.has(table)) return 'Authentication required.';
    return null;
  }
  if (method === 'POST' && publicInsert.has(table) && !user) return null;
  if (method === 'PATCH' && table === 'chat_conversations' && !user) return null;
  if (!requireStaff(user)) return 'Authentication required.';
  if (adminOnly.has(table) && !requireAdmin(user)) return 'Administrator access required.';
  return null;
}
function canSee(table, record, user) {
  if (!user) {
    if (table === 'properties') return record.status === 'available' && !record.is_demo;
    if (table === 'blogs') return record.published === true;
    if (table === 'site_settings') return ['contact_numbers', 'team_members'].includes(record.id);
    if (table === 'chat_conversations') return true;
    return false;
  }
  if (user.role === 'sales_agent' && table === 'buyer_inquiries') return record.assigned_to === user.id;
  if (user.role === 'sales_agent' && table === 'lead_activities') {
    const lead = db.prepare('SELECT payload FROM records WHERE table_name=? AND id=?').get('buyer_inquiries', record.inquiry_id);
    return lead ? JSON.parse(lead.payload).assigned_to === user.id : false;
  }
  if (user.role !== 'admin' && table !== 'buyer_inquiries' && table !== 'lead_activities' && table !== 'properties' && table !== 'site_settings') return false;
  return true;
}
const recordGet = db.prepare('SELECT id,payload,created_at,updated_at FROM records WHERE table_name=?');
const recordInsert = db.prepare('INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)');
const recordUpdate = db.prepare('UPDATE records SET payload=?,updated_at=? WHERE table_name=? AND id=?');
const recordDelete = db.prepare('DELETE FROM records WHERE table_name=? AND id=?');

function matches(row, filters) {
  return filters.every(({ field, op, value }) => {
    const actual = row[field];
    if (op === 'is') return value === null ? actual == null : actual === value;
    if (op === 'neq') return actual !== value;
    if (op === 'gte') return actual >= value;
    if (op === 'lte') return actual <= value;
    if (op === 'gt') return actual > value;
    if (op === 'lt') return actual < value;
    if (op === 'in') return Array.isArray(value) && value.some((entry) => String(entry) === String(actual));
    if (op === 'ilike') return String(actual ?? '').toLowerCase().includes(String(value).replaceAll('%','').toLowerCase());
    return String(actual ?? '') === String(value ?? '');
  });
}
function publicFields(table, row) {
  if (table === 'buyer_inquiries') return Object.fromEntries(Object.entries(row).filter(([key]) => ['id','buyer_name','buyer_phone','buyer_email','property_id','message','lead_status','created_at','stage'].includes(key)));
  return row;
}

app.all('/api/data/:table', async (c) => {
  const table = c.req.param('table');
  const user = await currentUser(c);
  const method = c.req.method;
  const accessError = access(table, method, user);
  if (accessError) return c.json({ error: { message: accessError } }, user ? 403 : 401);
  const mutationBody = method === 'PATCH' ? await c.req.json().catch(() => ({})) : {};
  if (method === 'GET') {
    const filters = JSON.parse(c.req.query('filters') || '[]');
    let rows = recordGet.all(table).map(decodeRow).filter((row) => canSee(table, row, user) && matches(row, filters));
    if (table === 'profiles') {
      const profileRows = db.prepare('SELECT id,email,full_name,phone,role FROM users').all();
    rows = profileRows.filter((row) => user?.role === 'admin' || row.id === user?.id).map((row) => ({ id: row.id, user_id: row.id, full_name: row.full_name, phone: row.phone, email: row.email, role: row.role }));
    }
    if (table === 'user_roles') rows = db.prepare('SELECT id,role FROM users').all().map((row) => ({ user_id: row.id, role: row.role }));
  rows = rows.filter((row) => matches(row, filters));
    const order = c.req.query('order');
    if (order) { const [field, direction] = order.split(':'); rows.sort((a,b) => (a[field] > b[field] ? 1 : a[field] < b[field] ? -1 : 0) * (direction === 'asc' ? 1 : -1)); }
    const count = rows.length;
    const offset = Number(c.req.query('offset') || 0);
    const limit = Number(c.req.query('limit') || 1000);
    rows = rows.slice(offset, offset + Math.min(limit, 1000)).map((row) => publicFields(table, row));
    return c.json({ data: rows, count });
  }
  if (method === 'POST') {
    let body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: { message: 'Expected a JSON body.' } }, 400);
    const list = Array.isArray(body) ? body : [body];
    const now = new Date().toISOString();
    const result = [];
    for (const input of list) {
      const id = input.id || randomUUID();
      const previous = recordGet.all(table).map(decodeRow).find((row) => table === 'chat_conversations' && row.conversation_id && row.conversation_id === input.conversation_id);
      const record = { ...previous, ...input, id, created_at: input.created_at || previous?.created_at || now, updated_at: now };
      if (table === 'buyer_inquiries') {
        if (!String(record.buyer_name || '').trim() || !String(record.buyer_phone || '').trim()) return c.json({ error: { message: 'Name and phone are required.' } }, 400);
        record.source ||= record.inquiry_source || 'Website enquiry';
        record.stage ||= 'New'; record.source ||= 'Website enquiry'; record.priority ||= 'normal'; record.lead_status ||= 'warm';
      }
      if (table === 'contact_submissions') {
        if (!String(record.name || '').trim() || !String(record.phone || '').trim() || !String(record.message || '').trim()) return c.json({ error: { message: 'Name, phone, and message are required.' } }, 400);
      }
      if (table === 'blogs' && !user) return c.json({ error: { message: 'Authentication required.' } }, 401);
      if (previous) {
        recordUpdate.run(JSON.stringify(record), now, table, previous.id);
      } else {
        recordInsert.run(table, id, JSON.stringify(record), user?.id || null, record.created_at, now);
      }
      if (table === 'contact_submissions') {
        const lead = { id: randomUUID(), buyer_name: record.name, buyer_phone: record.phone, buyer_email: record.email || null, property_id: null, message: record.message, stage: 'New', source: 'Website contact form', lead_status: 'warm', created_at: now, updated_at: now };
        recordInsert.run('buyer_inquiries', lead.id, JSON.stringify(lead), null, now, now);
        broadcast('buyer_inquiries', 'INSERT');
      }
      if (table === 'site_visits') {
        const lead = { id: randomUUID(), buyer_name: record.visitor_name, buyer_phone: record.visitor_phone, buyer_email: record.visitor_email || null, property_id: record.property_id, message: record.notes || 'Viewing request', stage: 'Viewing Scheduled', source: 'Viewing request', lead_status: 'hot', created_at: now, updated_at: now };
        record.inquiry_id = lead.id;
        recordUpdate.run(JSON.stringify(record), now, table, id);
        recordInsert.run('buyer_inquiries', lead.id, JSON.stringify(lead), null, now, now);
        broadcast('buyer_inquiries', 'INSERT');
      }
      result.push(record);
      broadcast(table, previous ? 'UPDATE' : 'INSERT', record);
    }
    return c.json({ data: result });
  }
  if (table === 'chat_conversations' && !user && method === 'PATCH') {
    const allowedFields = new Set(['last_message','ended_at','completed_at','rating','rating_feedback','summary']);
    if (Object.keys(mutationBody).some((key) => !allowedFields.has(key))) return c.json({ error: { message: 'That chat update is not allowed.' } }, 403);
  }
  if (method === 'PATCH' || method === 'DELETE') {
    const body = mutationBody;
    const filters = JSON.parse(c.req.query('filters') || '[]');
    const rows = recordGet.all(table).map(decodeRow).filter((row) => matches(row, filters) && canSee(table, row, user));
    const changed = [];
    for (const row of rows) {
      if (table === 'buyer_inquiries' && user?.role === 'sales_agent' && row.assigned_to !== user.id) continue;
      if (method === 'DELETE') recordDelete.run(table, row.id);
      else {
        const updated = { ...row, ...body, updated_at: new Date().toISOString() };
        recordUpdate.run(JSON.stringify(updated), updated.updated_at, table, row.id);
        changed.push(updated);
      }
    }
    broadcast(table, method === 'PATCH' ? 'UPDATE' : 'DELETE', changed[0] || null);
    return c.json({ data: changed });
  }
  return c.json({ error: { message: 'Method not supported.' } }, 405);
});

app.post('/api/storage/:bucket/*', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: 'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket');
  const name = c.req.param('*');
  if (!['properties','property-images','blog-images'].includes(bucket)) return c.json({ error: { message: 'Unknown file collection.' } }, 404);
  const safe = normalize(name).replace(/^([./\\]|\.\.(?:[/\\]|$))+/, '');
  if (!safe || safe.startsWith('..')) return c.json({ error: { message: 'Invalid file path.' } }, 400);
  const form = await c.req.parseBody({ all: true });
  const file = form.file;
  if (!(file instanceof File)) return c.json({ error: { message: 'File field is required.' } }, 400);
  if (file.size > 20 * 1024 * 1024) return c.json({ error: { message: 'Files must be smaller than 20 MB.' } }, 413);
  const target = safeFileTarget(join(uploadsDir, bucket), safe);
  if (!target) return c.json({ error: { message: 'Invalid file path.' } }, 400);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, Buffer.from(await file.arrayBuffer()));
  return c.json({ data: { path: safe } });
});
app.delete('/api/storage/:bucket', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: 'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket');
  if (!['properties','property-images','blog-images'].includes(bucket)) return c.json({ error: { message: 'Unknown file collection.' } }, 404);
  const body = await c.req.json().catch(() => ({}));
  const removed = [];
  for (const name of Array.isArray(body.paths) ? body.paths : []) {
    const safe = normalize(String(name)).replace(/^([./\\]|\.\.(?:[/\\]|$))+/, '');
    const target = safeFileTarget(join(uploadsDir, bucket), safe);
    if (target && existsSync(target)) { rmSync(target, { force: true }); removed.push({ name: safe }); }
  }
  return c.json({ data: removed });
});
app.get('/api/storage/:bucket', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: 'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket');
  const folder = join(uploadsDir, bucket);
  const items = [];
  if (existsSync(folder)) {
    const walk = (dir) => { for (const name of readdirSync(dir)) { const target = join(dir, name); if (statSync(target).isDirectory()) walk(target); else items.push({ name: relative(folder, target).replaceAll('\\','/') }); } };
    walk(folder);
  }
  return c.json({ data: items });
});

function escapeHtml(value) {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
function stripHtml(value) { return String(value ?? '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }
function withSeoHead(html, { title, description, canonical, image, type = 'website', noindex = false, schema, socialTitle, socialDescription }) {
  const metaDescription = `<meta name="description" content="${escapeHtml(description)}">`;
  const robots = `<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}">`;
  const actualSocialTitle = socialTitle || title;
  const actualSocialDescription = socialDescription || description;
  const social = `<link rel="canonical" href="${escapeHtml(canonical)}"><meta property="og:type" content="${type}"><meta property="og:site_name" content="Numero Ventures Ltd."><meta property="og:url" content="${escapeHtml(canonical)}"><meta property="og:title" content="${escapeHtml(actualSocialTitle)}"><meta property="og:description" content="${escapeHtml(actualSocialDescription)}"><meta property="og:image" content="${escapeHtml(image || `${publicSiteUrl}/numero-ventures-logo.webp`)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(actualSocialTitle)}"><meta name="twitter:description" content="${escapeHtml(actualSocialDescription)}"><meta name="twitter:image" content="${escapeHtml(image || `${publicSiteUrl}/numero-ventures-logo.webp`)}">`;
  const jsonLd = schema ? `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>` : '';
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta\s+name="description"[^>]*>/i, metaDescription)
    .replace(/<meta\s+name="robots"[^>]*>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta\s+(?:property="og:[^"]+"|name="twitter:[^"]+")[^>]*>/gi, '');
  return html.replace('</head>', `${robots}${social}${jsonLd}</head>`);
}
function injectSnapshot(html, markup) { return html.replace(/<div\s+id="root"[^>]*><\/div>/i, `<div id="root">${markup}</div>`); }
app.get('/property/:slug', (c) => {
  const requested = c.req.param('slug');
  const rows = recordGet.all('properties').map(decodeRow);
  const property = rows.find((row) => row.id === requested || propertySlug(row) === requested);
  if (!property || property.is_demo || !['available', 'sold'].includes(property.status)) return c.notFound();
  const canonical = propertyCanonical(property);
  if (requested !== propertySlug(property)) return c.redirect(canonical, 301);
  const priceText = property.price ? `KES ${Number(property.price).toLocaleString('en-KE')}` : 'Price on request';
  const purpose = property.listing_purpose === 'rent' ? 'for Rent' : 'for Sale';
  const title = property.seo_title || `${property.title} ${purpose} in ${property.location} | Numero Ventures Ltd.`;
  const description = String(property.seo_description || `${property.title} ${purpose.toLowerCase()} in ${property.location}, Kenya. View price, features and photos, then contact Numero Ventures Ltd. to enquire.`).slice(0, 160);
  const image = property.social_image || property.images?.[0] || property.image_url;
  const schemaType = property.property_type === 'apartment' ? 'Apartment' : property.property_type === 'house' ? 'House' : 'Place';
  const schema = { '@context': 'https://schema.org', '@type': schemaType, name: property.title, description: property.description || description, url: canonical, ...(image ? { image: property.images || [image] } : {}), address: { '@type': 'PostalAddress', addressLocality: property.location, addressCountry: 'KE' }, provider: { '@type': 'Organization', name: 'Numero Ventures Ltd.', url: publicSiteUrl }, ...(property.price && !property.is_demo ? { offers: { '@type': 'Offer', price: property.price, priceCurrency: 'KES', availability: property.status === 'sold' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock', url: canonical } } : {}) };
  const markup = `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/properties">Listings</a> / ${escapeHtml(property.location)}</nav><article><h1>${escapeHtml(property.title)}</h1><p>${escapeHtml(property.location)} · ${escapeHtml(property.property_type || 'Property')} · ${escapeHtml(property.status)}</p><p><strong>${escapeHtml(priceText)}</strong></p>${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(property.title)}, ${escapeHtml(property.location)}" width="1200" height="800">` : ''}<p>${escapeHtml(property.description || description)}</p>${property.size ? `<p>Size: ${escapeHtml(property.size)}</p>` : ''}${property.bedrooms ? `<p>Bedrooms: ${escapeHtml(property.bedrooms)}</p>` : ''}${property.bathrooms ? `<p>Bathrooms: ${escapeHtml(property.bathrooms)}</p>` : ''}<p><a href="/contact">Contact Numero Ventures Ltd. about this property</a></p></article></main>`;
  const indexPath = join(root, '../dist/index.html');
  if (!existsSync(indexPath)) return c.text('Built website not found. Run npm run build to prepare the production frontend.', 503);
  let html = withSeoHead(readFileSync(indexPath, 'utf8'), { title, description, canonical, image, noindex: !!property.noindex || !!property.is_demo || property.status !== 'available', schema });
  html = injectSnapshot(html, markup);
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  return c.html(html);
});
app.get('/blog/:slug', (c) => {
  const slug = c.req.param('slug');
  const blog = recordGet.all('blogs').map(decodeRow).find((row) => row.slug === slug && row.published === true);
  if (!blog) return c.notFound();
  let canonical = `${publicSiteUrl}/blog/${encodeURIComponent(blog.slug)}`;
  if (blog.canonical_url) {
    try { if (new URL(blog.canonical_url).origin === new URL(publicSiteUrl).origin) canonical = blog.canonical_url; } catch { /* Ignore malformed custom canonicals. */ }
  }
  const title = blog.seo_title || `${blog.title} | Numero Ventures Ltd.`;
  const description = String(blog.seo_description || blog.excerpt || blog.title).slice(0, 160);
  const plainContent = stripHtml(blog.content);
  const schema = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: blog.title, description, image: blog.featured_image || undefined, datePublished: blog.published_at || undefined, dateModified: blog.updated_at || blog.published_at || undefined, author: { '@type': 'Organization', name: blog.author_name || 'Numero Ventures Ltd.' }, publisher: { '@type': 'Organization', name: 'Numero Ventures Ltd.' }, mainEntityOfPage: canonical };
  const markup = `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/blogs">Property guides and articles</a> / ${escapeHtml(blog.title)}</nav><article><h1>${escapeHtml(blog.title)}</h1>${blog.excerpt ? `<p>${escapeHtml(blog.excerpt)}</p>` : ''}${blog.featured_image ? `<img src="${escapeHtml(blog.featured_image)}" alt="${escapeHtml(blog.title)}" width="1200" height="675">` : ''}<p>${escapeHtml(plainContent)}</p><p>By ${escapeHtml(blog.author_name || 'Numero Ventures Ltd.')}${blog.published_at ? ` · Published ${escapeHtml(blog.published_at)}` : ''}</p></article></main>`;
  const indexPath = join(root, '../dist/index.html');
  if (!existsSync(indexPath)) return c.text('Built website not found. Run npm run build to prepare the production frontend.', 503);
  let html = withSeoHead(readFileSync(indexPath, 'utf8'), { title, description, canonical, image: blog.social_image || blog.featured_image, type: 'article', noindex: !!blog.noindex, socialTitle: blog.social_title, socialDescription: blog.social_description, schema });
  html = injectSnapshot(html, markup);
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  return c.html(html);
});
app.get('/properties/:category', (c) => {
  const category = c.req.param('category');
  const definitions = {
    land: { title: 'Land and Plots for Sale in Kenya', types: ['land', 'plot'] },
    apartments: { title: 'Apartments for Sale in Kenya', types: ['apartment'] },
    houses: { title: 'Houses for Sale in Kenya', types: ['house'] },
    commercial: { title: 'Commercial Property in Kenya', types: ['commercial'] },
  };
  const definition = definitions[category];
  if (!definition) return c.notFound();
  const rows = recordGet.all('properties').map(decodeRow).filter((row) => row.status === 'available' && !row.is_demo && definition.types.includes(row.property_type));
  const path = `/properties/${category}`;
  const canonical = `${publicSiteUrl}${path}`;
  const title = `${definition.title} | Numero Ventures Ltd.`;
  const description = `Browse current ${definition.title.toLowerCase()} listings from Numero Ventures Ltd. Confirm availability, pricing and details with the team.`;
  const markup = `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/properties">Listings</a> / ${escapeHtml(definition.title)}</nav><h1>${escapeHtml(definition.title)}</h1><p>${escapeHtml(description)}</p>${rows.length ? `<ul>${rows.map((row) => `<li><a href="/property/${encodeURIComponent(propertySlug(row))}">${escapeHtml(row.title)}, ${escapeHtml(row.location)}${row.price ? `, KES ${escapeHtml(Number(row.price).toLocaleString('en-KE'))}` : ''}</a></li>`).join('')}</ul>` : '<p>There are no current listings in this collection.</p>'}<p><a href="/contact">Contact Numero Ventures Ltd.</a></p></main>`;
  const schema = rows.length ? { '@context': 'https://schema.org', '@type': 'CollectionPage', name: definition.title, description, url: canonical, mainEntity: { '@type': 'ItemList', numberOfItems: rows.length, itemListElement: rows.map((row, index) => ({ '@type': 'ListItem', position: index + 1, url: `${publicSiteUrl}/property/${propertySlug(row)}`, name: row.title })) } } : undefined;
  const indexPath = join(root, '../dist/index.html');
  if (!existsSync(indexPath)) return c.text('Built website not found. Run npm run build to prepare the production frontend.', 503);
  const html = injectSnapshot(withSeoHead(readFileSync(indexPath, 'utf8'), { title, description, canonical, noindex: rows.length === 0, schema }), markup);
  return c.html(html);
});
app.get('/locations/:location', (c) => {
  const location = c.req.param('location');
  const rows = recordGet.all('properties').map(decodeRow).filter((row) => row.status === 'available' && !row.is_demo && slugify(row.county || row.location || '') === location);
  if (!rows.length) return c.notFound();
  const label = String(rows[0].county || rows[0].location).trim();
  const path = `/locations/${location}`;
  const canonical = `${publicSiteUrl}${path}`;
  const title = `Property in ${label}, Kenya | Numero Ventures Ltd.`;
  const description = `Browse current property listings in ${label}, Kenya. Review available inventory and confirm details with Numero Ventures Ltd.`;
  const markup = `<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/properties">Properties</a> / ${escapeHtml(label)}</nav><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p><ul>${rows.map((row) => `<li><a href="/property/${encodeURIComponent(propertySlug(row))}">${escapeHtml(row.title)}, ${escapeHtml(row.location)}${row.price ? `, KES ${escapeHtml(Number(row.price).toLocaleString('en-KE'))}` : ''}</a></li>`).join('')}</ul><p><a href="/property-guides/buying-land-in-kenya">Read the land buying guide</a> · <a href="/contact">Ask about a listing</a></p></main>`;
  const schema = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url: canonical };
  const indexPath = join(root, '../dist/index.html');
  if (!existsSync(indexPath)) return c.text('Built website not found. Run npm run build to prepare the production frontend.', 503);
  return c.html(injectSnapshot(withSeoHead(readFileSync(indexPath, 'utf8'), { title, description, canonical, schema }), markup));
});
app.get('/api/files/:bucket/*', async (c) => {
  const bucket = c.req.param('bucket');
  const safe = normalize(c.req.param('*')).replace(/^([./\\]|\.\.(?:[/\\]|$))+/, '');
  if (!['properties','property-images','blog-images'].includes(bucket)) return c.notFound();
  const target = safeFileTarget(join(uploadsDir, bucket), safe);
  if (!target || !existsSync(target)) return c.notFound();
  const ext = extname(target).toLowerCase();
  const types = { '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.pdf':'application/pdf','.mp4':'video/mp4' };
  c.header('Cache-Control', 'public, max-age=86400');
  return new Response(readFileSync(target), { headers: { 'Content-Type': types[ext] || 'application/octet-stream' } });
});

app.post('/api/functions/:name', async (c) => {
  const name = c.req.param('name');
  if (name === 'get-mapbox-token') return c.json({ token: process.env.MAPBOX_TOKEN || null });
  if (name === 'chat') {
    if (!process.env.OPENAI_API_KEY) return c.json({ error: 'Set OPENAI_API_KEY to enable the chat assistant.' }, 503);
    const body = await c.req.json().catch(() => ({}));
    const messages = Array.isArray(body.messages) ? body.messages : [
      { role: 'user', content: body.type === 'generate_description'
        ? `Write an accurate property description using only these supplied facts: ${body.propertyDetails || JSON.stringify(body)}`
        : String(body.message || body.prompt || JSON.stringify(body)) },
    ];
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', messages, temperature: 0.4, max_tokens: 700 }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return c.json({ error: result?.error?.message || 'The assistant could not respond.' }, 502);
    const reply = result.choices?.[0]?.message?.content || '';
    return c.json(body.type === 'generate_description' ? { description: reply, reply } : { reply, session_id: body.session_id });
  }
  return c.json({ error: 'Unknown API function.' }, 404);
});

const distDir = resolve(root, '../dist');
app.use('/*', serveStatic({ root: distDir }));
app.get('*', async (c) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error: { message: 'Not found.' } }, 404);
  const indexPath = join(distDir, 'index.html');
  if (!existsSync(indexPath)) return c.text('Built website not found. Run npm run build to prepare the production frontend.', 503);
  let html = readFileSync(indexPath, 'utf8');
  if (c.req.path === '/admin' || c.req.path.startsWith('/admin/') || c.req.path === '/staff' || c.req.path.startsWith('/staff/')) {
    html = html.replace('</head>', '<meta name="robots" content="noindex, nofollow"></head>');
  }
  return c.html(html);
});

const port = Number(process.env.API_PORT || 8787);
serve({ fetch: app.fetch, port, hostname: process.env.API_HOST || '0.0.0.0' }, (info) => console.info(`Numero Hono API listening on http://localhost:${info.port}`));
