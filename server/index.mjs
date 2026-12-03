import 'dotenv/config';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { connect as tlsConnect } from 'node:tls';
import { createInterface } from 'node:readline';
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync, rmSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BREVO_SMTP_DEFAULTS,
  EMAIL_SETTINGS_ID,
  EMAIL_SETTINGS_TABLE,
  NEWSLETTER_TABLE,
  buildSmtpMessage,
  decryptSmtpPassword,
  encryptSmtpPassword,
  isValidEmail,
  normalizeEmailSettings,
} from './email-common.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.NUMERO_DATA_DIR || join(root, 'data');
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
function canManageBucket(user,bucket) {
  const permissions=rolePermissions[user?.role]||[];
  return ['properties','property-images'].includes(bucket)?permissions.includes('properties:manage'):bucket==='blog-images'&&(permissions.includes('blogs:manage')||permissions.includes('team:manage'));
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
const rolePermissions = {
  admin: ['dashboard','analytics','properties','properties:manage','inquiries','inquiries:manage','submissions','submissions:manage','blogs','blogs:manage','chats','chats:manage','settings','settings:manage','team','team:manage','users','users:manage','profile'],
  sales_agent: ['inquiries','inquiries:manage','profile'],
  sales_manager: ['dashboard','analytics','properties','properties:manage','inquiries','inquiries:manage','submissions','submissions:manage','chats','chats:manage','profile'],
  marketing_manager: ['dashboard','analytics','properties','inquiries','blogs','blogs:manage','profile'],
  listing_manager: ['dashboard','analytics','properties','properties:manage','submissions','submissions:manage','inquiries','profile'],
  content_manager: ['blogs','blogs:manage','profile'],
};
const tablePermissions = {
  properties: ['properties','properties:manage'], buyer_inquiries: ['inquiries','inquiries:manage'], lead_activities: ['inquiries','inquiries:manage'],
  property_submissions: ['submissions','submissions:manage'], blogs: ['blogs','blogs:manage'], page_views: ['analytics',null],
  chat_conversations: ['chats','chats:manage'], chat_messages: ['chats','chats:manage'], site_settings: ['settings','settings:manage'],
  profiles: ['profile','profile'], user_roles: ['users','users:manage'],
};
const app = new Hono();
const listeners = new Set();
function allowAttempt(key, limit, windowMs) {
  const now=Date.now();
  if(loginAttempts.size>10_000)for(const [entry,state] of loginAttempts)if(now-state.started>windowMs)loginAttempts.delete(entry);
  const state=loginAttempts.get(key)||{count:0,started:now};
  if(now-state.started>windowMs){state.count=0;state.started=now;}
  if(state.count>=limit){loginAttempts.set(key,state);return false;}
  state.count+=1;loginAttempts.set(key,state);return true;
}
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://api.mapbox.com https://events.mapbox.com https://*.tiles.mapbox.com; worker-src 'self' blob:; media-src 'self' data: blob: https:; upgrade-insecure-requests",
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=()',
};
app.use('*', async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/api/') && !['GET','HEAD','OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin'); const fetchSite = c.req.header('sec-fetch-site');
    if ((origin && new URL(origin).origin !== new URL(c.req.url).origin) || fetchSite === 'cross-site') return c.json({ error:{ message:'Cross-origin request blocked.' } },403);
  }
  const bodyLimit = path.startsWith('/api/storage/') ? 1_600_000 : path === '/api/functions/chat' ? 32_000 : 256_000;
  if (Number(c.req.header('content-length') || 0) > bodyLimit) return c.json({ error:{ message:'Request body is too large.' } },413);
  await next();
  for (const [name,value] of Object.entries(securityHeaders)) c.header(name,value);
  if (new URL(c.req.url).protocol === 'https:') c.header('Strict-Transport-Security','max-age=31536000');
  if (path.startsWith('/api/') && !path.startsWith('/api/files/') && !path.startsWith('/api/public/properties/')) c.header('Cache-Control','no-store, max-age=0');
});
async function auditEvent(actorId, action, resource, outcome='success', requestId=null) {
  const now = new Date().toISOString(); const id = randomUUID();
  const payload = { id, actor_id:actorId || null, action, resource, outcome, request_id:requestId, created_at:now };
  db.prepare('INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('security_audit',id,JSON.stringify(payload),actorId||null,now,now);
}
const broadcast = (table, event, record = null) => {
  const message = `event: change\ndata: ${JSON.stringify({ table, event, new: null })}\n\n`;
  for (const listener of listeners) {
    if (!listener.role || !tablePermissions[table]) continue;
    if (!rolePermissions[listener.role]?.includes(tablePermissions[table][0])) continue;
    if (listener.role === 'sales_agent' && ['buyer_inquiries','lead_activities'].includes(table)) continue;
    listener.send(message);
  }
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
  return { ...user, permissions: rolePermissions[user.role] || [] };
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
  return c.json({ data: publicFields('properties',record,null), canonical_slug: propertySlug(record) }, 200, { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' });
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
  const ip = c.env?.incoming?.socket?.remoteAddress || c.req.header('cf-connecting-ip') || 'local';
  if (!allowAttempt(`login:${ip}`,8,60_000)) return c.json({ error: { message: 'Too many login attempts. Wait a minute and retry.' } }, 429);
  if (email.length > 254 || password.length > 256) return c.json({ error: { message: 'Email or password is incorrect.' } }, 401);
  const user = db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(email);
  const salt = user?.password_salt || 'numero-unknown-user-salt';
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(user?.password_hash || '00'.repeat(64), 'hex');
  if (!user || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return c.json({ error: { message: 'Email or password is incorrect.' } }, 401);
  }
  loginAttempts.delete(`login:${ip}`);
  const token = randomBytes(32).toString('base64url');
  const expires = Date.now() + 1000 * 60 * 60 * 24 * 7;
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(tokenHash(token), user.id, expires);
  await auditEvent(user.id,'auth.login','session','success',c.req.header('cf-ray'));
  setCookie(c, 'nv_session', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'Lax', path: '/', maxAge: 60 * 60 * 24 * 7 });
  return c.json({ user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, phone: user.phone, permissions: rolePermissions[user.role] || [] }, expires_at: expires });
});
const safeManagedUser = (row) => ({ id: row.id, email: row.email, full_name: row.full_name, phone: row.phone, role: row.role, active: !!row.active, created_at: row.created_at, permissions: rolePermissions[row.role] || [] });
app.get('/api/admin/users', async (c) => {
  const actor = await currentUser(c);
  if (!requireAdmin(actor)) return c.json({ error: { message: 'Administrator access required.' } }, actor ? 403 : 401);
  const users = db.prepare('SELECT id,email,full_name,phone,role,active,created_at FROM users ORDER BY created_at DESC').all();
  return c.json({ data: users.map(safeManagedUser) }, 200, { 'Cache-Control': 'no-store, max-age=0' });
});
app.post('/api/admin/users', async (c) => {
  const actor = await currentUser(c);
  if (!requireAdmin(actor)) return c.json({ error: { message: 'Administrator access required.' } }, actor ? 403 : 401);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const fullName = String(body.full_name || '').trim();
  const phone = String(body.phone || '').trim() || null;
  const role = String(body.role || 'sales_agent');
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error: { message: 'Enter a valid email address.' } }, 400);
  if (fullName.length < 2) return c.json({ error: { message: 'Enter the team member’s full name.' } }, 400);
  if (!staffRoles.has(role)) return c.json({ error: { message: 'Choose a valid staff role.' } }, 400);
  if (password.length < 12) return c.json({ error: { message: 'Use an initial password with at least 12 characters.' } }, 400);
  if (db.prepare('SELECT id FROM users WHERE email=?').get(email)) return c.json({ error: { message: 'An account already uses that email.' } }, 409);
  const id = randomUUID();
  const salt = randomBytes(16).toString('hex');
  db.prepare('INSERT INTO users(id,email,full_name,phone,role,password_hash,password_salt,active) VALUES(?,?,?,?,?,?,?,1)')
    .run(id, email, fullName, phone, role, hashPassword(password, salt), salt);
  await auditEvent(actor.id,'users.create',`user:${id}`,'success',c.req.header('cf-ray'));
  return c.json({ data: safeManagedUser(db.prepare('SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?').get(id)) }, 201);
});
app.patch('/api/admin/users/:id', async (c) => {
  const actor = await currentUser(c);
  if (!requireAdmin(actor)) return c.json({ error: { message: 'Administrator access required.' } }, actor ? 403 : 401);
  const id = c.req.param('id');
  const existing = db.prepare('SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?').get(id);
  if (!existing) return c.json({ error: { message: 'User not found.' } }, 404);
  const body = await c.req.json().catch(() => ({}));
  const role = body.role === undefined ? existing.role : String(body.role);
  const active = body.active === undefined ? !!existing.active : body.active === true;
  const fullName = body.full_name === undefined ? existing.full_name : String(body.full_name).trim();
  const phone = body.phone === undefined ? existing.phone : String(body.phone || '').trim() || null;
  const password = body.password === undefined ? '' : String(body.password);
  if (!staffRoles.has(role)) return c.json({ error: { message: 'Choose a valid staff role.' } }, 400);
  if (fullName.length < 2) return c.json({ error: { message: 'Enter the team member’s full name.' } }, 400);
  if (password && password.length < 12) return c.json({ error: { message: 'Use a password with at least 12 characters.' } }, 400);
  const removesAdmin = existing.role === 'admin' && existing.active && (role !== 'admin' || !active);
  if (actor.id === id && removesAdmin) return c.json({ error: { message: 'Use another administrator account to change your own administrator access.' } }, 400);
  if (removesAdmin && db.prepare('SELECT COUNT(*) AS count FROM users WHERE role=? AND active=1').get('admin').count <= 1) {
    return c.json({ error: { message: 'The last active administrator cannot be disabled or reassigned.' } }, 400);
  }
  if (password) {
    const salt = randomBytes(16).toString('hex');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET full_name=?,phone=?,role=?,active=?,password_hash=?,password_salt=? WHERE id=?').run(fullName, phone, role, active ? 1 : 0, hashPassword(password, salt), salt, id);
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
      db.exec('COMMIT');
    } catch(error) { db.exec('ROLLBACK'); throw error; }
  } else {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET full_name=?,phone=?,role=?,active=? WHERE id=?').run(fullName, phone, role, active ? 1 : 0, id);
      if(role!==existing.role||active!==!!existing.active)db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
      db.exec('COMMIT');
    } catch(error) { db.exec('ROLLBACK'); throw error; }
  }
  await auditEvent(actor.id,'users.update',`user:${id}`,'success',c.req.header('cf-ray'));
  return c.json({ data: safeManagedUser(db.prepare('SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?').get(id)) });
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
  const body = await c.req.json().catch(() => ({}));
  if (typeof body.current_password !== 'string' || typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 256) return c.json({ error: { message: 'Enter your current password and a new password with at least 12 characters.' } }, 400);
  const stored = db.prepare('SELECT password_hash,password_salt FROM users WHERE id=?').get(user.id);
  const actual = Buffer.from(hashPassword(body.current_password,stored.password_salt),'hex');
  const expected = Buffer.from(stored.password_hash,'hex');
  if (actual.length !== expected.length || !timingSafeEqual(actual,expected)) return c.json({ error:{ message:'Current password is incorrect.' } },401);
  const salt = randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET password_hash=?,password_salt=? WHERE id=?').run(hashPassword(body.password, salt), salt, user.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
  await auditEvent(user.id,'auth.password_change',`user:${user.id}`,'success',c.req.header('cf-ray'));
  deleteCookie(c, 'nv_session', { path: '/' });
  return c.json({ ok: true });
});
function emailEncryptionReady() {
  return typeof process.env.EMAIL_SETTINGS_ENCRYPTION_KEY === 'string' && process.env.EMAIL_SETTINGS_ENCRYPTION_KEY.length >= 32;
}

function readEmailSettings() {
  const row = db.prepare('SELECT payload FROM records WHERE table_name=? AND id=?').get(EMAIL_SETTINGS_TABLE, EMAIL_SETTINGS_ID);
  if (!row) return null;
  try { return JSON.parse(row.payload); } catch { return null; }
}

function publicEmailSettings(settings) {
  if (!settings) return null;
  return {
    host:settings.host || BREVO_SMTP_DEFAULTS.host,
    port:settings.port || BREVO_SMTP_DEFAULTS.port,
    username:settings.username || '',
    sender_email:settings.sender_email || '',
    sender_name:settings.sender_name || 'Numero Ventures LTD',
    notification_email:settings.notification_email || '',
    password_configured:Boolean(settings.password_ciphertext),
  };
}

function saveSystemSetting(record) {
  db.prepare(`INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at)
    VALUES(?,?,?,?,?,?) ON CONFLICT(table_name,id) DO UPDATE SET
    payload=excluded.payload,owner_id=excluded.owner_id,updated_at=excluded.updated_at`)
    .run(EMAIL_SETTINGS_TABLE, record.id, JSON.stringify(record), record.owner_id || null, record.created_at, record.updated_at);
}

async function sendSmtpEmail(settings, { recipient, subject, text, replyTo }) {
  if (!settings?.password_ciphertext || !emailEncryptionReady()) throw new Error('Email delivery is not configured.');
  const password = await decryptSmtpPassword(settings, process.env.EMAIL_SETTINGS_ENCRYPTION_KEY);
  if (!password) throw new Error('Email delivery is not configured.');

  const socket = tlsConnect({ host:BREVO_SMTP_DEFAULTS.host, port:BREVO_SMTP_DEFAULTS.port, servername:BREVO_SMTP_DEFAULTS.host });
  const timeout = setTimeout(() => socket.destroy(new Error('SMTP connection timed out.')), 15_000);
  timeout.unref?.();
  const lines = createInterface({ input:socket, crlfDelay:Infinity });
  const iterator = lines[Symbol.asyncIterator]();
  const readResponse = async (expectedCode) => {
    const response = [];
    let line;
    do {
      const next = await iterator.next();
      if (next.done) throw new Error('SMTP connection closed unexpectedly.');
      line = next.value;
      response.push(line);
      if (line.length > 2_048 || response.length > 50) throw new Error('SMTP response exceeded its limit.');
    } while (/^\d{3}-/.test(line));
    const code = Number(response.at(-1)?.slice(0, 3));
    if (code !== expectedCode) throw new Error(`SMTP server returned ${code || 'an invalid response'}.`);
  };
  const write = (value) => new Promise((resolveWrite, rejectWrite) => {
    socket.write(`${value}\r\n`, (error) => error ? rejectWrite(error) : resolveWrite());
  });
  const command = async (value, expectedCode) => { await write(value); await readResponse(expectedCode); };

  try {
    await new Promise((resolveConnect, rejectConnect) => {
      socket.once('secureConnect', resolveConnect);
      socket.once('error', rejectConnect);
    });
    await readResponse(220);
    await command('EHLO numero-ventures.co.ke', 250);
    await command('AUTH LOGIN', 334);
    await command(Buffer.from(settings.username, 'utf8').toString('base64'), 334);
    await command(Buffer.from(password, 'utf8').toString('base64'), 235);
    await command(`MAIL FROM:<${settings.sender_email}>`, 250);
    await command(`RCPT TO:<${recipient}>`, 250);
    await command('DATA', 354);
    await write(buildSmtpMessage({ settings, recipient, subject, text, replyTo }).replace(/\r\n$/, ''));
    await readResponse(250);
    try { await command('QUIT', 221); } catch {}
  } finally {
    clearTimeout(timeout);
    lines.close();
    socket.destroy();
  }
}

app.get('/api/admin/email-settings', async (c) => {
  const actor = await currentUser(c);
  if (!requireAdmin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  const subscribers = db.prepare('SELECT payload FROM records WHERE table_name=? ORDER BY created_at DESC LIMIT 500').all(NEWSLETTER_TABLE)
    .map((row) => { try { return JSON.parse(row.payload); } catch { return {}; } })
    .filter((row) => isValidEmail(row.email))
    .map(({ email, created_at }) => ({ email, created_at }));
  return c.json({ data:publicEmailSettings(readEmailSettings()), encryption_ready:emailEncryptionReady(), subscribers }, 200, { 'Cache-Control':'no-store, max-age=0' });
});

app.put('/api/admin/email-settings', async (c) => {
  const actor = await currentUser(c);
  if (!requireAdmin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  if (!emailEncryptionReady()) return c.json({ error:{ message:'Add the EMAIL_SETTINGS_ENCRYPTION_KEY Worker secret before saving SMTP credentials.' } }, 503);
  const body = await c.req.json().catch(() => ({}));
  const existing = readEmailSettings();
  let normalized;
  try { normalized = normalizeEmailSettings(body, existing); }
  catch (error) { return c.json({ error:{ message:error instanceof Error ? error.message : 'SMTP settings are invalid.' } }, 400); }
  if (normalized.smtp_password) {
    Object.assign(normalized, await encryptSmtpPassword(normalized.smtp_password, process.env.EMAIL_SETTINGS_ENCRYPTION_KEY));
  } else if (!normalized.password_ciphertext) {
    return c.json({ error:{ message:'Enter the Brevo SMTP key from Brevo SMTP settings.' } }, 400);
  }
  delete normalized.smtp_password;
  const now = new Date().toISOString();
  const record = { ...normalized, id:EMAIL_SETTINGS_ID, owner_id:actor.id, created_at:existing?.created_at || now, updated_at:now };
  saveSystemSetting(record);
  await auditEvent(actor.id,'email_settings.update','settings:brevo_smtp','success',c.req.header('cf-ray'));
  return c.json({ data:publicEmailSettings(record), message:'Brevo SMTP settings saved.' }, 200, { 'Cache-Control':'no-store, max-age=0' });
});

app.post('/api/admin/email-settings/test', async (c) => {
  const actor = await currentUser(c);
  if (!requireAdmin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  const settings = readEmailSettings();
  if (!settings?.password_ciphertext || !emailEncryptionReady()) return c.json({ error:{ message:'Save complete SMTP settings before sending a test.' } }, 400);
  try {
    await sendSmtpEmail(settings, { recipient:settings.notification_email, subject:'Numero Ventures SMTP test', text:'This is a test message from Numero Ventures staff settings. Brevo SMTP delivery is working.' });
  } catch (error) {
    console.warn('[email] SMTP test failed:', error instanceof Error ? error.message : 'unknown error');
    return c.json({ error:{ message:'The SMTP test could not be sent. Check the Brevo SMTP username, key, and verified sender.' } }, 502);
  }
  await auditEvent(actor.id,'email_settings.test','settings:brevo_smtp','success',c.req.header('cf-ray'));
  return c.json({ ok:true, message:`Test email sent to ${settings.notification_email}.` });
});

app.post('/api/newsletter/subscribe', async (c) => {
  const ip = c.req.header('cf-connecting-ip') || c.env?.incoming?.socket?.remoteAddress || 'local';
  if (!allowAttempt(`public-email:${ip}`,20,60_000)) return c.json({ error:{ message:'Please wait a moment before trying again.' } },429);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  if (!isValidEmail(email)) return c.json({ error:{ message:'Enter a valid email address.' } },400);
  const settings = readEmailSettings();
  const now = new Date().toISOString();
  const id = createHash('sha256').update(`newsletter:${email}`).digest('hex');
  const insert = db.prepare('INSERT OR IGNORE INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)')
    .run(NEWSLETTER_TABLE,id,JSON.stringify({id,email,status:'subscribed',consent_at:now,source:'website newsletter',created_at:now,updated_at:now}),null,now,now);
  if (insert.changes === 0) return c.json({ ok:true, alreadySubscribed:true, message:'This email is already subscribed.' });
  let emailSent = false;
  if (settings?.password_ciphertext && emailEncryptionReady()) {
    try {
      await sendSmtpEmail(settings,{recipient:settings.notification_email,subject:'New Numero Ventures newsletter subscriber',text:`A visitor subscribed to property updates.\n\nEmail: ${email}\nSubscribed: ${now}`,replyTo:email});
      emailSent = true;
    } catch (error) { console.warn('[email] Newsletter notification failed:', error instanceof Error ? error.message : 'unknown error'); }
  }
  return c.json({ok:true,emailSent,message:emailSent?'You’re subscribed. Thank you for joining us.':'Your subscription was saved, but the team notification could not be sent.'},emailSent?201:202);
});

app.post('/api/contact-submission', async (c) => {
  const ip = c.req.header('cf-connecting-ip') || c.env?.incoming?.socket?.remoteAddress || 'local';
  if (!allowAttempt(`public-email:${ip}`,20,60_000)) return c.json({ error:{ message:'Please wait a moment before trying again.' } },429);
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name || '').trim().slice(0,120);
  const phone = String(body.phone || '').trim().slice(0,40);
  const email = String(body.email || '').trim().toLowerCase();
  const message = String(body.message || '').trim().slice(0,8_000);
  if (name.length<2 || !phone || !isValidEmail(email) || message.length<10) return c.json({error:{message:'Enter your name, phone, a valid email address, and a message of at least 10 characters.'}},400);
  const now = new Date().toISOString();
  const id = randomUUID();
  db.prepare('INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)')
    .run('contact_submissions',id,JSON.stringify({id,name,phone,email,message,created_at:now,updated_at:now}),null,now,now);
  const lead = {id:randomUUID(),buyer_name:name,buyer_phone:phone,buyer_email:email,property_id:null,message,stage:'New',source:'Website contact form',lead_status:'warm',created_at:now,updated_at:now};
  db.prepare('INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)')
    .run('buyer_inquiries',lead.id,JSON.stringify(lead),null,now,now);
  await auditEvent(null,'contact_submissions.create',`contact_submissions:${id}`,'success',c.req.header('cf-ray'));
  const settings = readEmailSettings();
  let emailSent = false;
  if (settings?.password_ciphertext && emailEncryptionReady()) {
    try {
      await sendSmtpEmail(settings,{recipient:settings.notification_email,subject:`Website enquiry from ${name}`,text:`A visitor sent a message through the Numero Ventures contact form.\n\nName: ${name}\nPhone: ${phone}\nEmail: ${email}\n\nMessage:\n${message}`,replyTo:email});
      emailSent = true;
    } catch (error) { console.warn('[email] Contact notification failed:', error instanceof Error ? error.message : 'unknown error'); }
  }
  return c.json({ok:true,emailSent,message:emailSent?'Your message was sent to our team.':'Your message was saved, but the team email notification could not be sent.'},201);
});

app.get('/api/config', (c) => c.json({ mapboxToken: process.env.MAPBOX_TOKEN || null }));

app.get('/api/events', async (c) => {
  const user = await currentUser(c);
  if (!user || !rolePermissions[user.role]?.includes('analytics')) return c.json({ error:{ message:'Analytics access is required.' } },user ? 403 : 401);
  c.header('Content-Type', 'text/event-stream');
  c.header('Cache-Control', 'no-cache, no-store');
  c.header('Connection', 'keep-alive');
  const stream = new ReadableStream({
    start(controller) {
      const send = (message) => controller.enqueue(new TextEncoder().encode(message));
      const listener = { send, role:user.role, userId:user.id };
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
  if (method === 'GET' && !user) return publicReadable.has(table) ? null : 'Authentication required.';
  if (method === 'POST' && publicInsert.has(table) && !user) return null;
  if (method === 'PATCH' && table === 'chat_conversations' && !user) return null;
  if (!requireStaff(user)) return 'Authentication required.';
  const [readPermission, writePermission] = tablePermissions[table] || [];
  const requiredPermission = method === 'GET' ? readPermission : writePermission;
  if (!requiredPermission || !rolePermissions[user.role]?.includes(requiredPermission)) return 'Your role does not have access to this area.';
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
const mutableFields = {
  properties: new Set(['title','location','county','price','property_type','listing_purpose','description','seller_name','seller_phone','size','images','videos','video_url','latitude','longitude','bedrooms','bathrooms','amenities','features','image_url','status','is_admin_property','is_verified','is_demo','seo_title','seo_description','seo_slug','canonical_url','social_image','noindex','reference','source_url','source_name','image_disclaimer','legacy_slugs']),
  buyer_inquiries: new Set(['buyer_name','buyer_phone','buyer_email','property_id','message','source','inquiry_source','lead_status','stage','priority','assigned_to','follow_up_date','follow_up_notes','archived_at']),
  lead_activities: new Set(['inquiry_id','activity_type','summary','created_by']),
  property_submissions: new Set(['title','location','county','price','property_type','listing_purpose','description','size','bedrooms','bathrooms','images','submitter_name','submitter_phone','submitter_email','contact_name','contact_phone','contact_email','status','created_property_id','reviewed_at','review_notes']),
  blogs: new Set(['title','slug','excerpt','content','featured_image','author_id','author_name','published','published_at','tags','seo_title','seo_description','seo_keywords','canonical_url','social_title','social_description','social_image','noindex','references','reviewed_at','view_count']),
  site_settings: new Set(['whatsapp_phone','call_phone','members']),
  chat_conversations: new Set(['conversation_id','session_id','user_display_name','user_phone','started_at','last_message','ended_at','completed_at','rating','rating_feedback','summary']),
  chat_messages: new Set(['conversation_id','session_id','role','content']),
  contact_submissions: new Set(['name','phone','email','message']),
  site_visits: new Set(['visitor_name','visitor_phone','visitor_email','property_id','notes','preferred_date','preferred_time']),
  page_views: new Set(['path','title','referrer','session_id']),
  profiles: new Set(['full_name','phone']),
};
function safeInput(table,input,user) {
  const fields=mutableFields[table];
  if (!fields || !input || typeof input !== 'object' || Array.isArray(input)) return null;
  const output=Object.fromEntries(Object.entries(input).filter(([key])=>fields.has(key)));
  if (table==='buyer_inquiries' && user?.role==='sales_agent') delete output.assigned_to;
  return output;
}
function parseFilters(c) {
  let filters; try { filters=JSON.parse(c.req.query('filters')||'[]'); } catch { return null; }
  if (!Array.isArray(filters)||filters.length>20||filters.some((item)=>!item||typeof item.field!=='string'||!/^[a-zA-Z0-9_]{1,64}$/.test(item.field)||!['eq','is','neq','gte','lte','gt','lt','in','ilike'].includes(item.op)||(typeof item.value==='string'&&item.value.length>500)||(Array.isArray(item.value)&&item.value.length>100))) return null;
  return filters;
}
function publicFields(table, row, user) {
  if (user) return row;
  const fields={
    properties:['id','title','location','county','price','property_type','listing_purpose','description','size','images','video_url','image_url','latitude','longitude','bedrooms','bathrooms','amenities','features','status','created_at','updated_at','seo_slug','reference'],
    blogs:['id','title','slug','excerpt','content','featured_image','author_name','published','published_at','tags','seo_title','seo_description','seo_keywords','canonical_url','social_title','social_description','social_image','noindex','references','view_count','created_at','updated_at'],
    site_settings:row.id==='contact_numbers'?['id','whatsapp_phone','call_phone']:['id','members'],
    buyer_inquiries:['id','buyer_name','buyer_phone','buyer_email','property_id','message','lead_status','created_at','stage'],
  }[table];
  if (fields) return Object.fromEntries(Object.entries(row).filter(([key])=>fields.includes(key)));
  return row;
}

app.all('/api/data/:table', async (c) => {
  const table = c.req.param('table');
  const user = await currentUser(c);
  const method = c.req.method;
  const accessError = access(table, method, user);
  if (accessError) return c.json({ error: { message: accessError } }, user ? 403 : 401);
  const mutationBody = method === 'PATCH' ? await c.req.json().catch(() => ({})) : {};
  if (method==='POST' && !user) {
    const ip=c.env?.incoming?.socket?.remoteAddress||c.req.header('cf-connecting-ip')||'local';
    if(!allowAttempt(`write:${ip}`,20,60_000))return c.json({error:{message:'Submission limit reached. Please wait and try again.'}},429);
  }
  if (method === 'GET') {
    const filters = parseFilters(c); if(!filters)return c.json({error:{message:'Invalid query filters.'}},400);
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
    if(!Number.isSafeInteger(offset)||offset<0||offset>100_000||!Number.isSafeInteger(limit)||limit<1)return c.json({error:{message:'Invalid pagination values.'}},400);
    rows = rows.slice(offset, offset + Math.min(limit, 1000)).map((row) => publicFields(table, row,user));
    return c.json({ data: rows, count });
  }
  if (method === 'POST') {
    let body = await c.req.json().catch(() => null);
    if (!body || !(Array.isArray(body) || (typeof body==='object'&&body)) || (Array.isArray(body)&&(body.length<1||body.length>20))) return c.json({ error: { message: 'Expected a valid JSON record or a small record list.' } }, 400);
    const list = Array.isArray(body) ? body : [body];
    const now = new Date().toISOString();
    const result = [];
    for (const rawInput of list) {
      const input=safeInput(table,rawInput,user); if(!input)return c.json({error:{message:'Record contains invalid data.'}},400);
      if(!user&&table==='property_submissions'){input.status='pending';delete input.created_property_id;delete input.reviewed_at;delete input.review_notes;}
      if(!user&&table==='buyer_inquiries'){input.stage='New';input.priority='normal';input.lead_status='warm';delete input.assigned_to;}
      if(!user&&table==='chat_messages'&&!['user','assistant'].includes(input.role))return c.json({error:{message:'Invalid chat message role.'}},400);
      if(Object.values(input).some((value)=>typeof value==='string'&&value.length>8_000))return c.json({error:{message:'A text field is too long.'}},400);
      if(!user&&table==='chat_messages'){
        const conversation=recordGet.all('chat_conversations').map(decodeRow).find((row)=>row.conversation_id===input.conversation_id&&row.session_id===input.session_id);
        if(!conversation)return c.json({error:{message:'Chat session is not authorized.'}},403);
        if(String(input.content||'').length>2_000)return c.json({error:{message:'Chat message is too long.'}},400);
      }
      if(table==='profiles'){
        if(String(rawInput.user_id||'')!==user?.id)return c.json({error:{message:'You may only update your own profile.'}},403);
        const fullName=String(input.full_name||user.full_name).slice(0,120);const phone=String(input.phone||'').slice(0,40)||null;
        db.prepare('UPDATE users SET full_name=?,phone=? WHERE id=?').run(fullName,phone,user.id);result.push({id:user.id,user_id:user.id,full_name:fullName,phone});continue;
      }
      const id = user ? String(rawInput.id||randomUUID()).slice(0,128) : randomUUID();
      const previous = recordGet.all(table).map(decodeRow).find((row) => table === 'chat_conversations' && row.conversation_id && row.conversation_id === input.conversation_id);
      const record = { ...previous, ...input, id:previous?.id||id, created_at: previous?.created_at || now, updated_at: now };
      if (table === 'buyer_inquiries') {
        if (!String(record.buyer_name || '').trim() || !String(record.buyer_phone || '').trim()) return c.json({ error: { message: 'Name and phone are required.' } }, 400);
        record.source ||= record.inquiry_source || 'Website enquiry';
        record.stage ||= 'New'; record.source ||= 'Website enquiry'; record.priority ||= 'normal'; record.lead_status ||= 'warm';
      }
      if (table === 'contact_submissions') {
        if (!String(record.name || '').trim() || !String(record.phone || '').trim() || !String(record.message || '').trim()) return c.json({ error: { message: 'Name, phone, and message are required.' } }, 400);
      }
      if (table === 'blogs' && !user) return c.json({ error: { message: 'Authentication required.' } }, 401);
      if(previous&&!user&&previous.session_id!==input.session_id)return c.json({error:{message:'Chat session is not authorized.'}},403);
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
      if(['properties','blogs','property_submissions','site_settings','buyer_inquiries','contact_submissions','site_visits'].includes(table))await auditEvent(user?.id||null,`${table}.create`,`${table}:${id}`,'success',c.req.header('cf-ray'));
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
    const filters = parseFilters(c); if(!filters)return c.json({error:{message:'Invalid query filters.'}},400);
    const primary=filters.some((filter)=>filter.op==='eq'&&(filter.field==='id'||(table==='chat_conversations'&&filter.field==='conversation_id')));
    if(!primary)return c.json({error:{message:'Updates and deletions must target one record by its identifier.'}},400);
    if(table==='chat_conversations'&&!user&&(method!=='PATCH'||!filters.some((filter)=>filter.field==='session_id'&&filter.op==='eq'&&typeof filter.value==='string'&&filter.value.length>=16)))return c.json({error:{message:'Chat session is not authorized.'}},403);
    if(method==='PATCH'&&(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length>40))return c.json({error:{message:'Invalid update body.'}},400);
    const safeBody=safeInput(table,body,user);
    if(method==='PATCH'&&!safeBody)return c.json({error:{message:'Updates are not supported for this collection.'}},400);
    if(table==='buyer_inquiries'&&user?.role==='sales_agent'&&'assigned_to' in safeBody)return c.json({error:{message:'Sales agents cannot reassign leads.'}},403);
    const rows = recordGet.all(table).map(decodeRow).filter((row) => matches(row, filters) && canSee(table, row, user));
    const changed = [];
    for (const row of rows) {
      if (table === 'buyer_inquiries' && user?.role === 'sales_agent' && row.assigned_to !== user.id) continue;
      if (method === 'DELETE') recordDelete.run(table, row.id);
      else {
        const updated = { ...row, ...safeBody, id:row.id, created_at:row.created_at, updated_at: new Date().toISOString() };
        recordUpdate.run(JSON.stringify(updated), updated.updated_at, table, row.id);
        changed.push(updated);
      }
    }
    if(['properties','blogs','property_submissions','site_settings','buyer_inquiries'].includes(table))await auditEvent(user?.id||null,`${table}.${method.toLowerCase()}`,`${table}:${rows[0]?.id||'none'}`,'success',c.req.header('cf-ray'));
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
  if (!canManageBucket(user,bucket)) return c.json({ error:{message:'Your role cannot upload to this file collection.'} },403);
  const safe = normalize(name).replace(/^([./\\]|\.\.(?:[/\\]|$))+/, '');
  if (!safe || safe.startsWith('..')) return c.json({ error: { message: 'Invalid file path.' } }, 400);
  const form = await c.req.parseBody({ all: true });
  const file = form.file;
  if (!(file instanceof File)) return c.json({ error: { message: 'File field is required.' } }, 400);
  if (!['image/webp', 'video/webm'].includes(file.type)) return c.json({ error: { message: 'Uploads must be optimized WebP images or WebM videos.' } }, 415);
  if (file.size > 1_450_000) return c.json({ error: { message: 'Optimized files must be 1.45 MB or smaller.' } }, 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const isWebp = file.type === 'image/webp' && bytes.length >= 12 && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
  const isWebm = file.type === 'video/webm' && bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (!isWebp && !isWebm) return c.json({ error: { message: 'The uploaded file does not match its optimized media type.' } }, 415);
  const target = safeFileTarget(join(uploadsDir, bucket), safe);
  if (!target) return c.json({ error: { message: 'Invalid file path.' } }, 400);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
  return c.json({ data: { path: safe } });
});
app.delete('/api/storage/:bucket', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: { message: 'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket');
  if (!['properties','property-images','blog-images'].includes(bucket)) return c.json({ error: { message: 'Unknown file collection.' } }, 404);
  if (!canManageBucket(user,bucket)) return c.json({ error:{message:'Your role cannot delete from this file collection.'} },403);
  const body = await c.req.json().catch(() => ({}));
  if(!Array.isArray(body.paths)||body.paths.length>50||body.paths.some((name)=>typeof name!=='string'||!name||name.includes('..')||name.includes('\\')))return c.json({error:{message:'File removal request is invalid.'}},400);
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
  if (!['properties','property-images','blog-images'].includes(bucket)) return c.json({ error:{message:'Unknown file collection.'} },404);
  if (!canManageBucket(user,bucket)) return c.json({ error:{message:'Your role cannot list this file collection.'} },403);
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
    const ip=c.env?.incoming?.socket?.remoteAddress||c.req.header('cf-connecting-ip')||'local';
    if(!allowAttempt(`chat:${ip}`,12,60_000))return c.json({error:'Chat request limit reached. Please wait and try again.'},429);
    if (!process.env.OPENAI_API_KEY) return c.json({ error: 'Set OPENAI_API_KEY to enable the chat assistant.' }, 503);
    const body = await c.req.json().catch(() => ({}));
    let messages;
    if(Array.isArray(body.messages)){
      if(body.messages.length>20||body.messages.some((message)=>!message||!['user','assistant'].includes(message.role)||typeof message.content!=='string'||message.content.length>2_000))return c.json({error:'Chat message is invalid or too long.'},400);
      messages=body.messages.map(({role,content})=>({role,content}));
    }else{
      const prompt=body.type==='generate_description'?`Write an accurate property description using only these supplied facts: ${String(body.propertyDetails||'').slice(0,6_000)}`:String(body.message||body.prompt||'').slice(0,2_000);
      if(!prompt.trim())return c.json({error:'A message is required.'},400);
      messages=[{role:'user',content:prompt}];
    }
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', signal:AbortSignal.timeout(12_000), headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', messages, temperature: 0.4, max_tokens: 700 }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) return c.json({ error: 'The assistant could not respond right now.' }, 502);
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
