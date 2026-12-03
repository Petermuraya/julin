import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { connect } from 'cloudflare:sockets';
import {
  BREVO_SMTP_DEFAULTS,
  EMAIL_SETTINGS_ID,
  EMAIL_SETTINGS_TABLE,
  NEWSLETTER_TABLE,
  buildSmtpMessage,
  bytesToBase64,
  decryptSmtpPassword,
  encryptSmtpPassword,
  isValidEmail,
  normalizeEmailSettings,
} from './email-common.mjs';

const app = new Hono();
const allowedTables = new Set(['properties','site_settings','buyer_inquiries','property_submissions','contact_submissions','site_visits','lead_activities','blogs','profiles','user_roles','page_views','chat_conversations','chat_messages']);
const publicReadable = new Set(['properties','blogs','site_settings']);
const publicInsert = new Set(['buyer_inquiries','property_submissions','contact_submissions','site_visits','page_views','chat_conversations','chat_messages']);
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
  properties: ['properties','properties:manage'],
  buyer_inquiries: ['inquiries','inquiries:manage'],
  lead_activities: ['inquiries','inquiries:manage'],
  property_submissions: ['submissions','submissions:manage'],
  blogs: ['blogs','blogs:manage'],
  page_views: ['analytics',null],
  chat_conversations: ['chats','chats:manage'],
  chat_messages: ['chats','chats:manage'],
  site_settings: ['settings','settings:manage'],
  profiles: ['profile','profile'],
  user_roles: ['users','users:manage'],
};
const fileBuckets = new Set(['properties','property-images','blog-images']);
const mediaLimit = 1_450_000;
const utf8 = new TextEncoder();
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://api.mapbox.com https://events.mapbox.com https://*.tiles.mapbox.com; worker-src 'self' blob:; media-src 'self' data: blob: https:; upgrade-insecure-requests",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=()',
};

app.use('*', async (c, next) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith('/api/') && !['GET','HEAD','OPTIONS'].includes(c.req.method)) {
    const origin = c.req.header('origin');
    const fetchSite = c.req.header('sec-fetch-site');
    if ((origin && new URL(origin).origin !== new URL(c.req.url).origin) || fetchSite === 'cross-site') {
      return c.json({ error:{ message:'Cross-origin request blocked.' } }, 403);
    }
  }
  const contentLength = Number(c.req.header('content-length') || 0);
  const bodyLimit = path.startsWith('/api/storage/') ? 1_600_000 : path === '/api/functions/chat' ? 32_000 : 256_000;
  if (contentLength > bodyLimit) return c.json({ error:{ message:'Request body is too large.' } }, 413);
  await next();
  for (const [name, value] of Object.entries(securityHeaders)) c.header(name, value);
  if (new URL(c.req.url).protocol === 'https:') c.header('Strict-Transport-Security', 'max-age=31536000');
  if (path.startsWith('/api/') && !path.startsWith('/api/files/') && !path.startsWith('/api/public/properties/')) c.header('Cache-Control', 'no-store, max-age=0');
});

async function withinRateLimit(c, binding, key) {
  const limiter = c.env[binding];
  if (!limiter) return false;
  return (await limiter.limit({ key: String(key || 'unknown').slice(0, 128) })).success;
}
function canManageBucket(user, bucket) {
  const permissions = rolePermissions[user?.role] || [];
  return ['properties','property-images'].includes(bucket)
    ? permissions.includes('properties:manage')
    : bucket === 'blog-images' && (permissions.includes('blogs:manage') || permissions.includes('team:manage'));
}

async function auditEvent(c, actorId, action, resource, outcome = 'success') {
  const now = new Date().toISOString();
  const id = uuid();
  const payload = { id, actor_id:actorId || null, action, resource, outcome, request_id:c.req.header('cf-ray') || null, created_at:now };
  await run(c, 'INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)', 'security_audit', id, JSON.stringify(payload), actorId || null, now, now);
}

function db(c) { return c.env.DB; }
function wildcardPath(c, prefix) {
  const captured = c.req.param('*');
  const raw = captured ?? c.req.path.slice(prefix.length);
  try { return decodeURIComponent(raw).replace(/^\/+|\\/g,''); }
  catch { return ''; }
}
async function first(c, sql, ...args) { return db(c).prepare(sql).bind(...args).first(); }
async function all(c, sql, ...args) { return (await db(c).prepare(sql).bind(...args).all()).results || []; }
async function run(c, sql, ...args) { return db(c).prepare(sql).bind(...args).run(); }
async function records(c, table) { return all(c, 'SELECT id,payload,created_at,updated_at FROM records WHERE table_name=? ORDER BY created_at DESC', table); }
const decode = (row) => { try { return JSON.parse(row.payload); } catch { return {}; } };
const uuid = () => crypto.randomUUID();
const slugify = (value) => String(value || '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,72).replace(/-$/,'');
const propertySlug = (row) => row.seo_slug || `${slugify(`${row.title}-${row.location}`)}-${String(row.id).replace(/[^a-z0-9]/gi,'').slice(0,8).toLowerCase()}`;
const legacyPropertySlug = (row) => slugify(`${row.title}-${row.location}`);
const randomToken = (bytes = 32) => { const data = crypto.getRandomValues(new Uint8Array(bytes)); return btoa(String.fromCharCode(...data)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,''); };
function encodeBase64(bytes) { let binary = ''; for (let i=0;i<bytes.length;i+=0x8000) binary += String.fromCharCode(...bytes.subarray(i,i+0x8000)); return btoa(binary); }
function decodeBase64(value) { const binary = atob(value); const bytes = new Uint8Array(binary.length); for (let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i); return bytes; }
async function digest(value) { const out = await crypto.subtle.digest('SHA-256', utf8.encode(value)); return [...new Uint8Array(out)].map((n) => n.toString(16).padStart(2,'0')).join(''); }
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveBits']);
  const versioned = salt.startsWith('v2:');
  // Cloudflare Workers currently rejects PBKDF2 iteration counts above 100,000.
  // Keep both legacy and versioned hashes at the supported maximum.
  const bits = await crypto.subtle.deriveBits({ name:'PBKDF2', salt:utf8.encode(versioned ? salt.slice(3) : salt), iterations:100_000, hash:'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map((n) => n.toString(16).padStart(2,'0')).join('');
}
const newPasswordSalt = () => `v2:${randomToken(18)}`;
function equal(a, b) { if (a.length !== b.length) return false; let diff = 0; for (let i=0;i<a.length;i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0; }
async function currentUser(c) {
  const token = getCookie(c, 'nv_session');
  if (!token) return null;
  const row = await first(c, `SELECT u.id,u.email,u.full_name,u.phone,u.role,u.active,s.expires_at
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?`, await digest(token));
  if (!row || !row.active || row.expires_at < Date.now()) {
    await run(c, 'DELETE FROM sessions WHERE token_hash=?', await digest(token));
    return null;
  }
  const { active, expires_at, ...user } = row;
  return { ...user, permissions: rolePermissions[user.role] || [] };
}
const staff = (user) => user && staffRoles.has(user.role);
const admin = (user) => user?.role === 'admin';
function access(table, method, user) {
  if (!allowedTables.has(table)) return 'Unknown data collection.';
  if (method === 'GET' && !user) return publicReadable.has(table) ? null : 'Authentication required.';
  if (method === 'POST' && publicInsert.has(table) && !user) return null;
  if (method === 'PATCH' && table === 'chat_conversations' && !user) return null;
  if (!staff(user)) return 'Authentication required.';
  const [readPermission, writePermission] = tablePermissions[table] || [];
  const requiredPermission = method === 'GET' ? readPermission : writePermission;
  if (!requiredPermission || !rolePermissions[user.role]?.includes(requiredPermission)) return 'Your role does not have access to this area.';
  return null;
}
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
  buyer_inquiries: new Set(['buyer_name','buyer_phone','buyer_email','property_id','message','source','inquiry_source','lead_status','stage','priority','assigned_to','follow_up_date','follow_up_notes','archived_at','updated_at']),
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
function safeInput(table, input, user) {
  const allowed = mutableFields[table];
  if (!allowed || !input || typeof input !== 'object' || Array.isArray(input)) return null;
  const result = Object.fromEntries(Object.entries(input).filter(([key]) => allowed.has(key)));
  if (table === 'buyer_inquiries' && user?.role === 'sales_agent') delete result.assigned_to;
  return result;
}
function parseFilters(c) {
  let filters;
  try { filters = JSON.parse(c.req.query('filters') || '[]'); } catch { return null; }
  if (!Array.isArray(filters) || filters.length > 20 || filters.some((item) => !item || typeof item.field !== 'string' || !/^[a-zA-Z0-9_]{1,64}$/.test(item.field) || !['eq','is','neq','gte','lte','gt','lt','in','ilike'].includes(item.op) || (typeof item.value === 'string' && item.value.length > 500) || (Array.isArray(item.value) && item.value.length > 100))) return null;
  return filters;
}
function publicFields(table, row, user) {
  if (user) return row;
  const fields = {
    properties: ['id','title','location','county','price','property_type','listing_purpose','description','size','images','video_url','image_url','latitude','longitude','bedrooms','bathrooms','amenities','features','status','created_at','updated_at','seo_slug','reference'],
    blogs: ['id','title','slug','excerpt','content','featured_image','author_name','published','published_at','tags','seo_title','seo_description','seo_keywords','canonical_url','social_title','social_description','social_image','noindex','references','view_count','created_at','updated_at'],
    site_settings: row.id === 'contact_numbers' ? ['id','whatsapp_phone','call_phone'] : ['id','members'],
    buyer_inquiries: ['id','buyer_name','buyer_phone','buyer_email','property_id','message','lead_status','created_at','stage'],
  }[table];
  if (fields) return Object.fromEntries(Object.entries(row).filter(([key]) => fields.includes(key)));
  return row;
}
async function canSee(c, table, row, user) {
  if (!user) {
    if (table === 'properties') return row.status === 'available' && !row.is_demo;
    if (table === 'blogs') return row.published === true;
    if (table === 'site_settings') return ['contact_numbers','team_members'].includes(row.id);
    if (table === 'chat_conversations') return true;
    return false;
  }
  if (user.role === 'sales_agent' && table === 'buyer_inquiries') return row.assigned_to === user.id;
  if (user.role === 'sales_agent' && table === 'lead_activities') {
    const lead = await first(c, 'SELECT payload FROM records WHERE table_name=? AND id=?', 'buyer_inquiries', row.inquiry_id);
    return lead ? decode(lead).assigned_to === user.id : false;
  }
  return true;
}
async function selectRecords(c, table) { return (await records(c, table)).map(decode); }
async function saveRecord(c, table, record, ownerId = null, existingId = null) {
  const now = record.updated_at || new Date().toISOString();
  record.updated_at = now;
  if (existingId) await run(c, 'UPDATE records SET payload=?,updated_at=? WHERE table_name=? AND id=?', JSON.stringify(record), now, table, existingId);
  else await run(c, 'INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)', table, record.id, JSON.stringify(record), ownerId, record.created_at, now);
}

function emailEncryptionReady(env) {
  return typeof env.EMAIL_SETTINGS_ENCRYPTION_KEY === 'string' && env.EMAIL_SETTINGS_ENCRYPTION_KEY.length >= 32;
}

async function loadEmailSettings(c) {
  const row = await first(c, 'SELECT payload FROM records WHERE table_name=? AND id=?', EMAIL_SETTINGS_TABLE, EMAIL_SETTINGS_ID);
  return row ? decode(row) : null;
}

function smtpSession(socket) {
  let reader = socket.readable.getReader();
  let writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  let buffer = '';

  const readLine = async () => {
    while (true) {
      const position = buffer.indexOf('\r\n');
      if (position >= 0) {
        const line = buffer.slice(0, position);
        buffer = buffer.slice(position + 2);
        if (line.length > 2_048) throw new Error('SMTP response line exceeded its limit.');
        return line;
      }
      const { value, done } = await reader.read();
      if (done) throw new Error('SMTP connection closed unexpectedly.');
      buffer += decoder.decode(value, { stream: true });
      if (buffer.length > 16_384) throw new Error('SMTP response exceeded its limit.');
    }
  };

  const response = async (expectedCode) => {
    const lines = [];
    let line;
    do {
      line = await readLine();
      lines.push(line);
      if (lines.length > 50) throw new Error('SMTP response had too many lines.');
    } while (/^\d{3}-/.test(line));
    const code = Number(lines[lines.length - 1]?.slice(0, 3));
    if (code !== expectedCode) throw new Error(`SMTP server returned ${code || 'an invalid response'}.`);
    return lines;
  };

  return {
    response,
    async command(value, expectedCode) {
      await writer.write(new TextEncoder().encode(`${value}\r\n`));
      return response(expectedCode);
    },
    async sendData(value) {
      await writer.write(new TextEncoder().encode(value));
      return response(250);
    },
    async close() {
      try { reader.releaseLock(); } catch {}
      try { writer.releaseLock(); } catch {}
    },
  };
}

async function sendSmtpEmail(env, settings, { recipient, subject, text, replyTo }) {
  if (!settings?.password_ciphertext || !emailEncryptionReady(env)) throw new Error('Email delivery is not configured.');
  const password = await decryptSmtpPassword(settings, env.EMAIL_SETTINGS_ENCRYPTION_KEY);
  if (!password) throw new Error('Email delivery is not configured.');

  const socket = connect(
    { hostname: BREVO_SMTP_DEFAULTS.host, port: BREVO_SMTP_DEFAULTS.port },
    { secureTransport: 'on' },
  );
  const timeout = setTimeout(() => { void socket.close().catch(() => {}); }, 15_000);
  let session = smtpSession(socket);
  try {
    await socket.opened;
    await session.response(220);
    await session.command('EHLO numero-ventures.co.ke', 250);
    await session.command('AUTH LOGIN', 334);
    await session.command(bytesToBase64(new TextEncoder().encode(settings.username)), 334);
    await session.command(bytesToBase64(new TextEncoder().encode(password)), 235);
    await session.command(`MAIL FROM:<${settings.sender_email}>`, 250);
    await session.command(`RCPT TO:<${recipient}>`, 250);
    await session.command('DATA', 354);
    await session.sendData(buildSmtpMessage({ settings, recipient, subject, text, replyTo }));
    try { await session.command('QUIT', 221); } catch {}
  } finally {
    clearTimeout(timeout);
    await session.close();
    try { await socket.close(); } catch {}
  }
}

app.onError((error, c) => {
  console.error('[api]', error);
  return c.json({ error:{ message:'The request could not be completed.' } }, 500);
});
app.get('/api/health', (c) => c.json({ ok:true, name:'Numero Ventures API' }));
app.get('/api/auth/session', async (c) => c.json({ user:await currentUser(c) }));
app.post('/api/auth/login', async (c) => {
  if (!await withinRateLimit(c, 'LOGIN_RATE_LIMIT', c.req.header('cf-connecting-ip'))) return c.json({ error:{ message:'Too many sign-in attempts. Please wait and try again.' } }, 429);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (email.length > 254 || password.length > 256) return c.json({ error:{ message:'Email or password is incorrect.' } }, 401);
  const user = await first(c, 'SELECT * FROM users WHERE email=? AND active=1', email);
  const salt = user?.password_salt || 'numero-unknown-user-salt';
  const actual = await passwordHash(password, salt);
  const expected = user?.password_hash || '0'.repeat(64);
  if (!user || !equal(actual, expected)) return c.json({ error:{ message:'Email or password is incorrect.' } }, 401);
  if (!salt.startsWith('v2:')) {
    const upgradedSalt = newPasswordSalt();
    await run(c,'UPDATE users SET password_hash=?,password_salt=? WHERE id=?',await passwordHash(password,upgradedSalt),upgradedSalt,user.id);
  }
  const token = randomToken();
  const expires = Date.now() + 7 * 24 * 60 * 60 * 1000;
  await run(c, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', await digest(token), user.id, expires);
  await auditEvent(c, user.id, 'auth.login', 'session');
  setCookie(c, 'nv_session', token, { httpOnly:true, secure:new URL(c.req.url).protocol === 'https:', sameSite:'Lax', path:'/', maxAge:7 * 24 * 60 * 60 });
  return c.json({ user:{ id:user.id, email:user.email, full_name:user.full_name, role:user.role, phone:user.phone, permissions:rolePermissions[user.role] || [] }, expires_at:expires });
});
app.post('/api/auth/logout', async (c) => {
  const token = getCookie(c, 'nv_session');
  if (token) {
    const user = await currentUser(c);
    await run(c, 'DELETE FROM sessions WHERE token_hash=?', await digest(token));
    if (user) await auditEvent(c, user.id, 'auth.logout', 'session');
  }
  deleteCookie(c, 'nv_session', { path:'/' });
  return c.json({ ok:true });
});
app.patch('/api/auth/password', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error:{ message:'Authentication required.' } }, 401);
  if (!await withinRateLimit(c,'LOGIN_RATE_LIMIT',`password:${user.id}`)) return c.json({ error:{ message:'Password change limit reached. Please wait and try again.' } },429);
  const body = await c.req.json().catch(() => ({}));
  if (typeof body.current_password !== 'string' || typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 256 || body.current_password.length > 256) return c.json({ error:{ message:'Enter your current password and a new password with at least 12 characters.' } }, 400);
  const stored = await first(c,'SELECT password_hash,password_salt FROM users WHERE id=?',user.id);
  const actual = await passwordHash(body.current_password,stored.password_salt);
  if (!equal(actual,stored.password_hash)) return c.json({ error:{ message:'Current password is incorrect.' } },401);
  const salt = newPasswordSalt();
  await run(c, 'UPDATE users SET password_hash=?,password_salt=? WHERE id=?', await passwordHash(body.password, salt), salt, user.id);
  await run(c, 'DELETE FROM sessions WHERE user_id=?', user.id);
  await auditEvent(c, user.id, 'auth.password_change', `user:${user.id}`);
  deleteCookie(c, 'nv_session', { path:'/' });
  return c.json({ ok:true });
});
const safeUser = (row) => ({ id:row.id, email:row.email, full_name:row.full_name, phone:row.phone, role:row.role, active:!!row.active, created_at:row.created_at, permissions:rolePermissions[row.role] || [] });
app.get('/api/admin/users', async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  const users = await all(c, 'SELECT id,email,full_name,phone,role,active,created_at FROM users ORDER BY created_at DESC');
  return c.json({ data:users.map(safeUser) }, 200, { 'Cache-Control':'no-store, max-age=0' });
});
app.post('/api/admin/users', async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const fullName = String(body.full_name || '').trim();
  const phone = String(body.phone || '').trim() || null;
  const role = String(body.role || 'sales_agent');
  const password = String(body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return c.json({ error:{ message:'Enter a valid email address.' } }, 400);
  if (fullName.length < 2) return c.json({ error:{ message:'Enter the team member’s full name.' } }, 400);
  if (!staffRoles.has(role)) return c.json({ error:{ message:'Choose a valid staff role.' } }, 400);
  if (password.length < 12) return c.json({ error:{ message:'Use an initial password with at least 12 characters.' } }, 400);
  if (await first(c, 'SELECT id FROM users WHERE email=?', email)) return c.json({ error:{ message:'An account already uses that email.' } }, 409);
  const id = uuid();
  const salt = newPasswordSalt();
  await run(c, 'INSERT INTO users(id,email,full_name,phone,role,password_hash,password_salt,active) VALUES(?,?,?,?,?,?,?,1)', id, email, fullName, phone, role, await passwordHash(password, salt), salt);
  await auditEvent(c, actor.id, 'users.create', `user:${id}`);
  const row = await first(c, 'SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?', id);
  return c.json({ data:safeUser(row) }, 201);
});
app.patch('/api/admin/users/:id', async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  const id = c.req.param('id');
  const existing = await first(c, 'SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?', id);
  if (!existing) return c.json({ error:{ message:'User not found.' } }, 404);
  const body = await c.req.json().catch(() => ({}));
  const role = body.role === undefined ? existing.role : String(body.role);
  const active = body.active === undefined ? !!existing.active : body.active === true;
  const fullName = body.full_name === undefined ? existing.full_name : String(body.full_name).trim();
  const phone = body.phone === undefined ? existing.phone : String(body.phone || '').trim() || null;
  const password = body.password === undefined ? '' : String(body.password);
  if (!staffRoles.has(role)) return c.json({ error:{ message:'Choose a valid staff role.' } }, 400);
  if (fullName.length < 2) return c.json({ error:{ message:'Enter the team member’s full name.' } }, 400);
  if (password && password.length < 12) return c.json({ error:{ message:'Use a password with at least 12 characters.' } }, 400);
  const changesRemoveAdmin = existing.role === 'admin' && existing.active && (role !== 'admin' || !active);
  if (actor.id === id && changesRemoveAdmin) return c.json({ error:{ message:'Use another administrator account to change your own administrator access.' } }, 400);
  if (changesRemoveAdmin) {
    const admins = await first(c, 'SELECT COUNT(*) AS count FROM users WHERE role=? AND active=1', 'admin');
    if ((admins?.count || 0) <= 1) return c.json({ error:{ message:'The last active administrator cannot be deactivated or reassigned.' } }, 400);
  }
  if (password) {
    const salt = newPasswordSalt();
    await run(c, 'UPDATE users SET full_name=?,phone=?,role=?,active=?,password_hash=?,password_salt=? WHERE id=?', fullName, phone, role, active ? 1 : 0, await passwordHash(password, salt), salt, id);
    await run(c, 'DELETE FROM sessions WHERE user_id=?', id);
  } else {
    await run(c, 'UPDATE users SET full_name=?,phone=?,role=?,active=? WHERE id=?', fullName, phone, role, active ? 1 : 0, id);
  }
  if (password || role !== existing.role || active !== !!existing.active) await run(c, 'DELETE FROM sessions WHERE user_id=?', id);
  await auditEvent(c, actor.id, 'users.update', `user:${id}`);
  const updated = await first(c, 'SELECT id,email,full_name,phone,role,active,created_at FROM users WHERE id=?', id);
  return c.json({ data:safeUser(updated) });
});
function publicEmailSettings(settings) {
  if (!settings) return null;
  return {
    host: settings.host || BREVO_SMTP_DEFAULTS.host,
    port: settings.port || BREVO_SMTP_DEFAULTS.port,
    username: settings.username || '',
    sender_email: settings.sender_email || '',
    sender_name: settings.sender_name || 'Numero Ventures LTD',
    notification_email: settings.notification_email || '',
    password_configured: Boolean(settings.password_ciphertext),
  };
}

app.get('/api/admin/email-settings', async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  const settings = await loadEmailSettings(c);
  const subscribers = await all(c, 'SELECT payload FROM records WHERE table_name=? ORDER BY created_at DESC LIMIT 500', NEWSLETTER_TABLE);
  return c.json({
    data:publicEmailSettings(settings),
    encryption_ready:emailEncryptionReady(c.env),
    subscribers:subscribers.map((row) => decode(row)).filter((row) => isValidEmail(row.email)).map(({ email, created_at }) => ({ email, created_at })),
  }, 200, { 'Cache-Control':'no-store, max-age=0' });
});

app.put('/api/admin/email-settings', async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  if (!emailEncryptionReady(c.env)) return c.json({ error:{ message:'Add the EMAIL_SETTINGS_ENCRYPTION_KEY Worker secret before saving SMTP credentials.' } }, 503);
  const body = await c.req.json().catch(() => ({}));
  const existing = await loadEmailSettings(c);
  let normalized;
  try { normalized = normalizeEmailSettings(body, existing); }
  catch (error) { return c.json({ error:{ message:error instanceof Error ? error.message : 'SMTP settings are invalid.' } }, 400); }
  if (normalized.smtp_password) {
    Object.assign(normalized, await encryptSmtpPassword(normalized.smtp_password, c.env.EMAIL_SETTINGS_ENCRYPTION_KEY));
  } else if (!normalized.password_ciphertext) {
    return c.json({ error:{ message:'Enter the Brevo SMTP key from Brevo SMTP settings.' } }, 400);
  }
  const { smtp_password, ...safeSettings } = normalized;
  const now = new Date().toISOString();
  const record = { ...safeSettings, id:EMAIL_SETTINGS_ID, updated_at:now, created_at:existing?.created_at || now };
  await saveRecord(c, EMAIL_SETTINGS_TABLE, record, actor.id, existing ? EMAIL_SETTINGS_ID : null);
  await auditEvent(c, actor.id, 'email_settings.update', 'settings:brevo_smtp');
  return c.json({ data:publicEmailSettings(record), message:'Brevo SMTP settings saved.' }, 200, { 'Cache-Control':'no-store, max-age=0' });
});

app.post('/api/admin/email-settings/test', async (c) => {
  const actor = await currentUser(c);
  if (!admin(actor)) return c.json({ error:{ message:'Administrator access required.' } }, actor ? 403 : 401);
  const settings = await loadEmailSettings(c);
  if (!settings?.password_ciphertext || !emailEncryptionReady(c.env)) return c.json({ error:{ message:'Save complete SMTP settings before sending a test.' } }, 400);
  try {
    await sendSmtpEmail(c.env, settings, {
      recipient:settings.notification_email,
      subject:'Numero Ventures SMTP test',
      text:'This is a test message from Numero Ventures staff settings. Brevo SMTP delivery is working.',
    });
  } catch (error) {
    console.warn('[email] SMTP test failed:', error instanceof Error ? error.message : 'unknown error');
    return c.json({ error:{ message:'The SMTP test could not be sent. Check the Brevo SMTP username, key, and verified sender.' } }, 502);
  }
  await auditEvent(c, actor.id, 'email_settings.test', 'settings:brevo_smtp');
  return c.json({ ok:true, message:`Test email sent to ${settings.notification_email}.` });
});

app.post('/api/newsletter/subscribe', async (c) => {
  if (!await withinRateLimit(c, 'PUBLIC_WRITE_RATE_LIMIT', `ip:${c.req.header('cf-connecting-ip')}`)) return c.json({ error:{ message:'Please wait a moment before trying again.' } }, 429);
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  if (!isValidEmail(email)) return c.json({ error:{ message:'Enter a valid email address.' } }, 400);
  const settings = await loadEmailSettings(c);
  if (!settings?.password_ciphertext || !emailEncryptionReady(c.env)) return c.json({ error:{ message:'Email sign-up is temporarily unavailable. Please try again later.' } }, 503);
  const now = new Date().toISOString();
  const id = await digest(`newsletter:${email}`);
  const inserted = await run(c, 'INSERT OR IGNORE INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)', NEWSLETTER_TABLE, id, JSON.stringify({ id, email, status:'subscribed', consent_at:now, source:'website newsletter', created_at:now, updated_at:now }), null, now, now);
  if (!inserted?.meta?.changes) return c.json({ ok:true, alreadySubscribed:true, message:'This email is already subscribed.' });
  let emailSent = false;
  if (settings?.password_ciphertext && emailEncryptionReady(c.env)) {
    try {
      await sendSmtpEmail(c.env, settings, {
        recipient:settings.notification_email,
        subject:'New Numero Ventures newsletter subscriber',
        text:`A visitor subscribed to property updates.\n\nEmail: ${email}\nSubscribed: ${now}`,
        replyTo:email,
      });
      emailSent = true;
    } catch (error) {
      console.warn('[email] Newsletter notification failed:', error instanceof Error ? error.message : 'unknown error');
    }
  }
  return c.json({ ok:true, emailSent, message:emailSent ? 'You’re subscribed. Thank you for joining us.' : 'Your subscription was saved, but the team notification could not be sent.' }, emailSent ? 201 : 202);
});

app.post('/api/contact-submission', async (c) => {
  if (!await withinRateLimit(c, 'PUBLIC_WRITE_RATE_LIMIT', `ip:${c.req.header('cf-connecting-ip')}`)) return c.json({ error:{ message:'Please wait a moment before trying again.' } }, 429);
  const body = await c.req.json().catch(() => ({}));
  const name = String(body.name || '').trim().slice(0, 120);
  const phone = String(body.phone || '').trim().slice(0, 40);
  const email = String(body.email || '').trim().toLowerCase();
  const message = String(body.message || '').trim().slice(0, 8_000);
  if (name.length < 2 || !phone || !isValidEmail(email) || message.length < 10) return c.json({ error:{ message:'Enter your name, phone, a valid email address, and a message of at least 10 characters.' } }, 400);
  const now = new Date().toISOString();
  const id = uuid();
  const submission = { id, name, phone, email, message, created_at:now, updated_at:now };
  await saveRecord(c, 'contact_submissions', submission);
  const lead = { id:uuid(), buyer_name:name, buyer_phone:phone, buyer_email:email, property_id:null, message, stage:'New', source:'Website contact form', lead_status:'warm', created_at:now, updated_at:now };
  await saveRecord(c, 'buyer_inquiries', lead);
  await auditEvent(c, null, 'contact_submissions.create', `contact_submissions:${id}`);
  const settings = await loadEmailSettings(c);
  let emailSent = false;
  if (settings?.password_ciphertext && emailEncryptionReady(c.env)) {
    try {
      await sendSmtpEmail(c.env, settings, {
        recipient:settings.notification_email,
        subject:`Website enquiry from ${name}`,
        text:`A visitor sent a message through the Numero Ventures contact form.\n\nName: ${name}\nPhone: ${phone}\nEmail: ${email}\n\nMessage:\n${message}`,
        replyTo:email,
      });
      emailSent = true;
    } catch (error) {
      console.warn('[email] Contact notification failed:', error instanceof Error ? error.message : 'unknown error');
    }
  }
  return c.json({ ok:true, emailSent, message:emailSent ? 'Your message was sent to our team.' : 'Your message was saved, but the team email notification could not be sent.' }, 201);
});

app.get('/api/config', (c) => c.json({ mapboxToken:c.env.MAPBOX_TOKEN || null }));
app.post('/api/functions/:name', async (c) => {
  const name = c.req.param('name');
  if (name === 'get-mapbox-token') return c.json({ token:c.env.MAPBOX_TOKEN || null });
  if (name !== 'chat') return c.json({ error:'Unknown API function.' }, 404);
  if (!await withinRateLimit(c, 'CHAT_RATE_LIMIT', c.req.header('cf-connecting-ip'))) return c.json({ error:'Chat request limit reached. Please wait and try again.' }, 429);
  if (!c.env.OPENAI_API_KEY) return c.json({ error:'Set OPENAI_API_KEY to enable the chat assistant.' }, 503);
  const body = await c.req.json().catch(() => ({}));
  let messages;
  if (Array.isArray(body.messages)) {
    if (body.messages.length > 20 || body.messages.some((message) => !message || !['user','assistant'].includes(message.role) || typeof message.content !== 'string' || message.content.length > 2_000)) return c.json({ error:'Chat message is invalid or too long.' }, 400);
    messages = body.messages.map(({ role, content }) => ({ role, content }));
  } else {
    const prompt = body.type === 'generate_description' ? `Write an accurate property description using only these supplied facts: ${String(body.propertyDetails || '').slice(0, 6_000)}` : String(body.message || body.prompt || '').slice(0, 2_000);
    if (!prompt.trim()) return c.json({ error:'A message is required.' }, 400);
    messages = [{ role:'user', content:prompt }];
  }
  const response = await fetch('https://api.openai.com/v1/chat/completions', { method:'POST', signal:AbortSignal.timeout(12_000), headers:{ Authorization:`Bearer ${c.env.OPENAI_API_KEY}`, 'Content-Type':'application/json' }, body:JSON.stringify({ model:c.env.OPENAI_MODEL || 'gpt-4o-mini', messages, temperature:0.4, max_tokens:700 }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return c.json({ error:'The assistant could not respond right now.' }, 502);
  const reply = result.choices?.[0]?.message?.content || '';
  return c.json(body.type === 'generate_description' ? { description:reply, reply } : { reply, session_id:body.session_id });
});

app.all('/api/data/:table', async (c) => {
  const table = c.req.param('table');
  const user = await currentUser(c);
  const method = c.req.method;
  const accessError = access(table, method, user);
  if (accessError) return c.json({ error:{ message:accessError } }, user ? 403 : 401);
  if (method === 'POST' && !user && !await withinRateLimit(c,'PUBLIC_WRITE_RATE_LIMIT',`ip:${c.req.header('cf-connecting-ip')}`)) return c.json({ error:{ message:'Submission limit reached. Please wait and try again.' } },429);
  const mutation = method === 'PATCH' ? await c.req.json().catch(() => ({})) : {};
  if (method === 'GET') {
    const filters = parseFilters(c);
    if (!filters) return c.json({ error:{ message:'Invalid query filters.' } }, 400);
    let rows = (await selectRecords(c, table)).filter((row) => matches(row, filters));
    const permitted = [];
    for (const row of rows) if (await canSee(c, table, row, user)) permitted.push(row);
    rows = permitted;
    if (table === 'profiles') {
      const users = await all(c, 'SELECT id,email,full_name,phone,role FROM users');
      rows = users.filter((row) => user?.role === 'admin' || row.id === user?.id).map((row) => ({ id:row.id, user_id:row.id, full_name:row.full_name, phone:row.phone, email:row.email, role:row.role }));
    }
    if (table === 'user_roles') rows = (await all(c, 'SELECT id,role FROM users')).map((row) => ({ user_id:row.id, role:row.role }));
    rows = rows.filter((row) => matches(row, filters));
    const order = c.req.query('order');
    if (order) { const [field,direction] = order.split(':'); rows.sort((a,b) => (a[field] > b[field] ? 1 : a[field] < b[field] ? -1 : 0) * (direction === 'asc' ? 1 : -1)); }
    const count = rows.length; const offset = Number(c.req.query('offset') || 0); const limit = Number(c.req.query('limit') || 1000);
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100_000 || !Number.isSafeInteger(limit) || limit < 1) return c.json({ error:{ message:'Invalid pagination values.' } }, 400);
    return c.json({ data:rows.slice(offset, offset + Math.min(limit,1000)).map((row) => publicFields(table,row,user)), count }, 200, { 'Cache-Control':'no-store, max-age=0' });
  }
  if (method === 'POST') {
    const body = await c.req.json().catch(() => null);
    if (!body || !(Array.isArray(body) || (typeof body === 'object' && body)) || (Array.isArray(body) && (body.length < 1 || body.length > 20))) return c.json({ error:{ message:'Expected a valid JSON record or a small record list.' } }, 400);
    const result = []; const now = new Date().toISOString();
    for (const rawInput of (Array.isArray(body) ? body : [body])) {
      const input = safeInput(table, rawInput, user);
      if (!input) return c.json({ error:{ message:'Record contains invalid data.' } }, 400);
      if (!user && table === 'property_submissions') { input.status = 'pending'; delete input.created_property_id; delete input.reviewed_at; delete input.review_notes; }
      if (!user && table === 'buyer_inquiries') { input.stage = 'New'; input.priority = 'normal'; input.lead_status = 'warm'; delete input.assigned_to; }
      if (!user && table === 'chat_messages' && !['user','assistant'].includes(input.role)) return c.json({ error:{ message:'Invalid chat message role.' } }, 400);
      if (Object.values(input).some((value) => typeof value === 'string' && value.length > 8_000)) return c.json({ error:{ message:'A text field is too long.' } }, 400);
      if (!user && table === 'chat_messages') {
        const conversation = (await selectRecords(c,'chat_conversations')).find((row) => row.conversation_id === input.conversation_id && row.session_id === input.session_id);
        if (!conversation) return c.json({ error:{ message:'Chat session is not authorized.' } }, 403);
        if (String(input.content || '').length > 2_000) return c.json({ error:{ message:'Chat message is too long.' } }, 400);
      }
      if (table === 'profiles') {
        const profileId = String(rawInput.user_id || '');
        if (profileId !== user?.id) return c.json({ error:{ message:'You may only update your own profile.' } }, 403);
        await run(c,'UPDATE users SET full_name=?,phone=? WHERE id=?',String(input.full_name || user.full_name).slice(0,120),String(input.phone || '').slice(0,40)||null,user.id);
        result.push({ id:user.id,user_id:user.id,full_name:String(input.full_name || user.full_name).slice(0,120),phone:String(input.phone || '').slice(0,40)||null });
        continue;
      }
      const id = user ? String(rawInput.id || uuid()).slice(0,128) : uuid();
      const existing = table === 'chat_conversations' && input.conversation_id ? (await selectRecords(c,table)).find((row) => row.conversation_id === input.conversation_id) : null;
      const record = { ...existing, ...input, id:existing?.id || id, created_at:existing?.created_at || now, updated_at:now };
      if (table === 'buyer_inquiries') {
        if (!String(record.buyer_name || '').trim() || !String(record.buyer_phone || '').trim()) return c.json({ error:{ message:'Name and phone are required.' } }, 400);
        record.source ||= record.inquiry_source || 'Website enquiry'; record.stage ||= 'New'; record.priority ||= 'normal'; record.lead_status ||= 'warm';
      }
      if (table === 'contact_submissions' && (!String(record.name || '').trim() || !String(record.phone || '').trim() || !String(record.message || '').trim())) return c.json({ error:{ message:'Name, phone, and message are required.' } }, 400);
      if (table === 'blogs' && !user) return c.json({ error:{ message:'Authentication required.' } }, 401);
      if (!user && table === 'chat_conversations' && existing) {
        if (existing.session_id !== input.session_id) return c.json({ error:{ message:'Chat session is not authorized.' } }, 403);
      }
      await saveRecord(c, table, record, user?.id || null, existing?.id || null);
      if (table === 'contact_submissions') {
        const lead = { id:uuid(), buyer_name:record.name, buyer_phone:record.phone, buyer_email:record.email || null, property_id:null, message:record.message, stage:'New', source:'Website contact form', lead_status:'warm', created_at:now, updated_at:now };
        await saveRecord(c,'buyer_inquiries',lead);
      }
      if (table === 'site_visits') {
        const lead = { id:uuid(), buyer_name:record.visitor_name, buyer_phone:record.visitor_phone, buyer_email:record.visitor_email || null, property_id:record.property_id, message:record.notes || 'Viewing request', stage:'Viewing Scheduled', source:'Viewing request', lead_status:'hot', created_at:now, updated_at:now };
        record.inquiry_id = lead.id; await saveRecord(c,table,record,null,id); await saveRecord(c,'buyer_inquiries',lead);
      }
      result.push(record);
      if (['properties','blogs','property_submissions','site_settings','buyer_inquiries','contact_submissions','site_visits'].includes(table)) await auditEvent(c,user?.id || null,`${table}.create`,`${table}:${id}`);
    }
    return c.json({ data:result });
  }
  if (method === 'PATCH' || method === 'DELETE') {
    const filters = parseFilters(c);
    if (!filters) return c.json({ error:{ message:'Invalid query filters.' } }, 400);
    const hasPrimaryFilter = filters.some((filter) => filter.op === 'eq' && (filter.field === 'id' || (table === 'chat_conversations' && filter.field === 'conversation_id')));
    if (!hasPrimaryFilter) return c.json({ error:{ message:'Updates and deletions must target one record by its identifier.' } }, 400);
    if (table === 'chat_conversations' && !user && (method !== 'PATCH' || !filters.some((filter) => filter.field === 'session_id' && filter.op === 'eq' && typeof filter.value === 'string' && filter.value.length >= 16))) return c.json({ error:{ message:'Chat session is not authorized.' } }, 403);
    if (method === 'PATCH' && (!mutation || typeof mutation !== 'object' || Array.isArray(mutation) || Object.keys(mutation).length > 40)) return c.json({ error:{ message:'Invalid update body.' } }, 400);
    const safeMutation = safeInput(table, mutation, user);
    if (method === 'PATCH' && !safeMutation) return c.json({ error:{ message:'Updates are not supported for this collection.' } }, 400);
    if (table === 'chat_conversations' && !user && method === 'PATCH') {
      const allowed = new Set(['last_message','ended_at','completed_at','rating','rating_feedback','summary']);
      if (Object.keys(safeMutation).some((key) => !allowed.has(key))) return c.json({ error:{ message:'That chat update is not allowed.' } }, 403);
    }
    if (table === 'buyer_inquiries' && user?.role === 'sales_agent' && 'assigned_to' in safeMutation) return c.json({ error:{ message:'Sales agents cannot reassign leads.' } }, 403);
    const rows = [];
    for (const row of await selectRecords(c,table)) if (matches(row,filters) && await canSee(c,table,row,user)) rows.push(row);
    const changed = [];
    for (const row of rows) {
      if (method === 'DELETE') await run(c,'DELETE FROM records WHERE table_name=? AND id=?',table,row.id);
      else { const updated = { ...row, ...safeMutation, id:row.id, created_at:row.created_at, updated_at:new Date().toISOString() }; await saveRecord(c,table,updated,null,row.id); changed.push(updated); }
    }
    if (['properties','blogs','property_submissions','site_settings','buyer_inquiries'].includes(table)) await auditEvent(c,user?.id || null,`${table}.${method.toLowerCase()}`,`${table}:${rows[0]?.id || 'none'}`);
    return c.json({ data:changed });
  }
  return c.json({ error:{ message:'Method not supported.' } }, 405);
});

app.post('/api/storage/:bucket/*', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error:{ message:'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket'); const path = wildcardPath(c,`/api/storage/${bucket}/`);
  if (!fileBuckets.has(bucket)) return c.json({ error:{ message:'Unknown file collection.' } }, 404);
  if (!canManageBucket(user,bucket)) return c.json({ error:{ message:'Your role cannot upload to this file collection.' } }, 403);
  if (!await withinRateLimit(c,'PUBLIC_WRITE_RATE_LIMIT',user.id)) return c.json({ error:{ message:'Upload limit reached. Please wait and try again.' } }, 429);
  if (!path || path.split('/').some((part) => !part || part === '.' || part === '..')) return c.json({ error:{ message:'Invalid file path.' } }, 400);
  const form = await c.req.parseBody(); const file = form.file;
  if (!(file instanceof File)) return c.json({ error:{ message:'File field is required.' } }, 400);
  if (!['image/webp','video/webm'].includes(file.type)) return c.json({ error:{ message:'Uploads must be optimized WebP images or WebM videos.' } }, 415);
  if (file.size > mediaLimit) return c.json({ error:{ message:'Files stored in D1 must be 1.45 MB or smaller.' } }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const validWebp = bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  const validWebm = bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if ((file.type === 'image/webp' && !validWebp) || (file.type === 'video/webm' && !validWebm)) return c.json({ error:{ message:'The uploaded file does not match its optimized media type.' } }, 415);
  const bodyBase64 = encodeBase64(bytes);
  await run(c,'INSERT INTO media(bucket,path,content_type,body,size,body_base64) VALUES(?,?,?,X\'\',?,?)',bucket,path,file.type,bytes.length,bodyBase64);
  return c.json({ data:{ path, size:bytes.length, content_type:file.type } });
});
app.post('/api/admin/import-image', async (c) => {
  const user = await currentUser(c);
  if (!admin(user)) return c.json({ error:{ message:'Administrator access required.' } }, 403);
  const { url, path } = await c.req.json().catch(() => ({}));
  let source;
  try { source = new URL(String(url)); } catch { return c.json({ error:{ message:'A valid image URL is required.' } }, 400); }
  if (source.protocol !== 'https:' || source.hostname !== 'images.unsplash.com' || !/^market\/[a-z0-9-]+\.webp$/i.test(String(path || ''))) return c.json({ error:{ message:'Only optimized Unsplash property images can be imported.' } }, 400);
  source.searchParams.set('fm','webp'); source.searchParams.set('fit','crop'); source.searchParams.set('w','960'); source.searchParams.set('q','76');
  const response = await fetch(source, { redirect:'error', signal:AbortSignal.timeout(8_000), headers:{ Accept:'image/webp' }, cf:{ cacheTtl:86400, cacheEverything:true } });
  if (!response.ok || !(response.headers.get('content-type') || '').includes('image/webp')) return c.json({ error:{ message:'The source did not return a WebP image.' } }, 502);
  const contentLength=Number(response.headers.get('content-length')||0);
  if(contentLength>mediaLimit)return c.json({error:{message:'The optimized image exceeds the D1 media limit.'}},413);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const validWebp = bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (!validWebp || bytes.length > mediaLimit) return c.json({ error:{ message:'The optimized image is invalid or exceeds the D1 media limit.' } }, 413);
  await run(c,'INSERT INTO media(bucket,path,content_type,body,size,body_base64) VALUES(?, ?, ?, X\'\', ?, ?) ON CONFLICT(bucket,path) DO UPDATE SET content_type=excluded.content_type,body=X\'\',size=excluded.size,body_base64=excluded.body_base64,created_at=CURRENT_TIMESTAMP','properties',String(path),'image/webp',bytes.length,encodeBase64(bytes));
  return c.json({ data:{ path:String(path), size:bytes.length, content_type:'image/webp' } });
});
app.delete('/api/storage/:bucket', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error:{ message:'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket'); if (!fileBuckets.has(bucket)) return c.json({ error:{ message:'Unknown file collection.' } }, 404);
  if (!canManageBucket(user,bucket)) return c.json({ error:{ message:'Your role cannot delete from this file collection.' } }, 403);
  const body = await c.req.json().catch(() => ({})); const removed = [];
  if (!Array.isArray(body.paths) || body.paths.length > 50 || body.paths.some((path) => typeof path !== 'string' || !path || path.includes('..') || path.includes('\\'))) return c.json({ error:{ message:'File removal request is invalid.' } }, 400);
  for (const path of body.paths) {
    await run(c,'DELETE FROM media WHERE bucket=? AND path=?',bucket,path); removed.push({ name:path });
  }
  return c.json({ data:removed });
});
app.get('/api/storage/:bucket', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error:{ message:'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket'); if (!fileBuckets.has(bucket)) return c.json({ error:{ message:'Unknown file collection.' } }, 404);
  if (!canManageBucket(user,bucket)) return c.json({ error:{ message:'Your role cannot list this file collection.' } }, 403);
  return c.json({ data:(await all(c,'SELECT path AS name FROM media WHERE bucket=? ORDER BY created_at DESC LIMIT 1000',bucket)) });
});
app.get('/api/files/:bucket/*', async (c) => {
  const bucket = c.req.param('bucket'); const path = wildcardPath(c,`/api/files/${bucket}/`);
  if (!fileBuckets.has(bucket) || !path) return c.notFound();
  const file = await first(c,'SELECT content_type,body,body_base64,size FROM media WHERE bucket=? AND path=?',bucket,path);
  if (!file) return c.notFound();
  const bytes = file.body_base64 ? decodeBase64(file.body_base64) : file.body;
  return new Response(bytes,{ headers:{ 'Content-Type':file.content_type, 'Content-Length':String(file.size), 'Cache-Control':'public, max-age=31536000, immutable', 'X-Content-Type-Options':'nosniff' } });
});

app.get('/api/public/properties/:slug', async (c) => {
  const slug = c.req.param('slug'); const rows = await selectRecords(c,'properties');
  const property = rows.find((row) => {
    const requestSlug = slug.toLowerCase();
    const canonical = propertySlug(row).toLowerCase();
    const legacy = legacyPropertySlug(row);
    const aliases = Array.isArray(row.legacy_slugs) ? row.legacy_slugs.map((value) => String(value).toLowerCase()) : [];
    return String(row.id).toLowerCase() === requestSlug || canonical === requestSlug || aliases.includes(requestSlug) || requestSlug === legacy || requestSlug.startsWith(`${legacy}-`);
  });
  if (!property || property.is_demo || !['available','sold'].includes(property.status)) return c.json({ error:{ message:'Property not found.' } },404);
  if (property.is_demo) return c.json({ error:{ message:'Property not found.' } },404);
  return c.json({ data:publicFields('properties',property,null), canonical_slug:propertySlug(property) },200,{ 'Cache-Control':'public, max-age=60, stale-while-revalidate=300' });
});
app.get('/sitemap.xml', async (c) => {
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/,'');
  const names = ['pages','services','guides','categories','properties','vehicles','blogs'];
  const body = names.map((name) => `<sitemap><loc>${base}/sitemap-${name}.xml</loc></sitemap>`).join('');
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`,200,{ 'Content-Type':'application/xml; charset=utf-8', 'Cache-Control':'public, max-age=300' });
});
const xmlEscape = (value) => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
async function sendSitemap(c, entries) {
  const base = (c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/,'');
  const rows = entries.map(({ loc, lastmod, images = [] }) => `<url><loc>${xmlEscape(loc)}</loc>${lastmod ? `<lastmod>${xmlEscape(String(lastmod).slice(0,10))}</lastmod>` : ''}${images.map((src) => `<image:image><image:loc>${xmlEscape(new URL(src,base).href)}</image:loc></image:image>`).join('')}</url>`).join('');
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${rows}</urlset>`,200,{ 'Content-Type':'application/xml; charset=utf-8', 'Cache-Control':'public, max-age=300' });
}
app.get('/sitemap-pages.xml',(c)=>sendSitemap(c,['/','/about','/contact','/properties','/buyers','/property-sellers','/investors','/property-developers','/diaspora-investors','/property-guides','/frequently-asked-questions','/blogs'].map((path)=>({loc:`${(c.env.PUBLIC_SITE_URL||new URL(c.req.url).origin).replace(/\/$/,'')}${path}`}))));
app.get('/sitemap-services.xml',(c)=>sendSitemap(c,['/our-services','/services/property-sales-marketing','/services/property-marketing','/services/property-selling','/services/property-appraisal','/services/investment-consultancy','/services/property-acquisition','/services/buyer-advisory','/services/developer-marketing'].map((path)=>({loc:`${(c.env.PUBLIC_SITE_URL||new URL(c.req.url).origin).replace(/\/$/,'')}${path}`}))));
app.get('/sitemap-guides.xml',(c)=>sendSitemap(c,['/property-guides/buying-land-in-kenya','/property-guides/verify-title-deed-kenya','/property-guides/official-land-search-kenya'].map((path)=>({loc:`${(c.env.PUBLIC_SITE_URL||new URL(c.req.url).origin).replace(/\/$/,'')}${path}`}))));
app.get('/sitemap-categories.xml',async(c)=>{const base=(c.env.PUBLIC_SITE_URL||new URL(c.req.url).origin).replace(/\/$/,'');const rows=(await selectRecords(c,'properties')).filter((r)=>r.status==='available'&&!r.noindex&&!r.is_demo);const defs={land:['land','plot'],apartments:['apartment'],houses:['house'],commercial:['commercial']};const entries=Object.entries(defs).filter(([,types])=>rows.some((r)=>types.includes(r.property_type))).map(([name])=>({loc:`${base}/properties/${name}`}));for(const location of new Set(rows.map((r)=>slugify(r.county||r.location||'' )).filter(Boolean)))entries.push({loc:`${base}/locations/${location}`});return sendSitemap(c,entries);});
app.get('/sitemap-properties.xml',async(c)=>{const base=(c.env.PUBLIC_SITE_URL||new URL(c.req.url).origin).replace(/\/$/,'');const rows=(await selectRecords(c,'properties')).filter((r)=>r.status==='available'&&!r.noindex&&!r.is_demo);return sendSitemap(c,rows.map((r)=>({loc:workerPropertyCanonical(r,base),lastmod:r.updated_at||r.created_at,images:r.images|| (r.image_url?[r.image_url]:[])})));});
app.get('/sitemap-vehicles.xml',(c)=>sendSitemap(c,[]));
app.get('/sitemap-blogs.xml',async(c)=>{const base=(c.env.PUBLIC_SITE_URL||new URL(c.req.url).origin).replace(/\/$/,'');const rows=(await selectRecords(c,'blogs')).filter((r)=>r.published&&!r.noindex&&r.slug);return sendSitemap(c,rows.map((r)=>({loc:`${base}/blog/${encodeURIComponent(r.slug)}`,lastmod:r.updated_at||r.published_at,images:r.featured_image?[r.featured_image]:[]})));});
app.get('/robots.txt',(c) => c.text(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /staff\nDisallow: /admin\nSitemap: ${(c.env.PUBLIC_SITE_URL || new URL(c.req.url).origin).replace(/\/$/,'')}/sitemap.xml\n`,200,{ 'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'public, max-age=3600' }));

const htmlEscape = (value) => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
function workerPropertyCanonical(property, base) {
  const fallback=`${base}/property/${encodeURIComponent(propertySlug(property))}`;
  try { const candidate=new URL(property.canonical_url,base); return candidate.origin===new URL(base).origin?candidate.href:fallback; }
  catch { return fallback; }
}
app.get('/property/:slug',async(c)=>{
  const requested=c.req.param('slug');
  const rows=await selectRecords(c,'properties');
  const property=rows.find((r)=>!r.is_demo&&['available','sold'].includes(r.status)&&(r.id===requested||propertySlug(r)===requested));
  if(!property)return c.notFound();
  const base=(c.env.PUBLIC_SITE_URL||new URL(c.req.url).origin).replace(/\/$/,'');
  const canonical=workerPropertyCanonical(property,base);
  if(requested!==propertySlug(property))return c.redirect(canonical,301);
  const rent=property.listing_purpose==='rent';
  const title=property.seo_title||`${property.title} for ${rent?'Rent':'Sale'} in ${property.location} | Numero Ventures Ltd.`;
  const description=String(property.seo_description||`${property.title} for ${rent?'rent':'sale'} in ${property.location}, Kenya. View price, features and photos, then contact Numero Ventures Ltd. to enquire.`).slice(0,160);
  const image=property.social_image||property.images?.[0]||property.image_url||`${base}/numero-ventures-logo.webp`;
  const price=property.price?`KES ${Number(property.price).toLocaleString('en-KE')}`:'Price on request';
  const schema={'@context':'https://schema.org','@type':property.property_type==='apartment'?'Apartment':property.property_type==='house'?'House':'Place',name:property.title,description:property.description||description,url:canonical,image:property.images||[image],address:{'@type':'PostalAddress',addressLocality:property.location,addressCountry:'KE'},offers:property.price?{'@type':'Offer',price:property.price,priceCurrency:'KES',availability:property.status==='sold'?'https://schema.org/SoldOut':'https://schema.org/InStock',url:canonical}:undefined};
  const crumbs={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:`${base}/`},{'@type':'ListItem',position:2,name:'Properties',item:`${base}/properties`},{'@type':'ListItem',position:3,name:property.title,item:canonical}]};
  const response=await c.env.ASSETS.fetch(new Request(new URL('/index.html',c.req.url),{headers:c.req.raw.headers}));
  if(!response.ok)return response;
  let html=await response.text();
  const head=`<meta name="description" content="${htmlEscape(description)}"><meta name="robots" content="${property.noindex||property.status!=='available'?'noindex, nofollow':'index, follow, max-image-preview:large'}"><link rel="canonical" href="${htmlEscape(canonical)}"><meta property="og:type" content="website"><meta property="og:title" content="${htmlEscape(title)}"><meta property="og:description" content="${htmlEscape(description)}"><meta property="og:image" content="${htmlEscape(image)}"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify([schema,crumbs]).replaceAll('<','\\u003c')}</script>`;
  html=html.replace(/<title>[\s\S]*?<\/title>/i,`<title>${htmlEscape(title)}</title>`).replace(/<meta\s+name="description"[^>]*>/i,'').replace(/<meta\s+name="robots"[^>]*>/gi,'').replace(/<link\s+rel="canonical"[^>]*>/gi,'').replace('</head>',`${head}</head>`);
  const markup=`<main><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/properties">Listings</a> / ${htmlEscape(property.location)}</nav><article><h1>${htmlEscape(property.title)}</h1><p>${htmlEscape(property.listing_purpose==='rent'?'For rent':'For sale')} · ${htmlEscape(property.property_type||'Property')} · ${htmlEscape(property.location)}, Kenya</p><p><strong>${htmlEscape(price)}</strong></p>${image?`<img src="${htmlEscape(image)}" alt="${htmlEscape(property.title)} in ${htmlEscape(property.location)}" width="1200" height="800">`:''}<p>${htmlEscape(property.description||description)}</p>${property.size?`<p>Size: ${htmlEscape(property.size)}</p>`:''}${property.bedrooms?`<p>Bedrooms: ${htmlEscape(property.bedrooms)}</p>`:''}${property.bathrooms?`<p>Bathrooms: ${htmlEscape(property.bathrooms)}</p>`:''}<p><a href="/contact">Contact Numero Ventures Ltd. about this property</a></p></article></main>`;
  html=html.replace(/<div\s+id="root"[^>]*><\/div>/i,`<div id="root">${markup}</div>`);
  return new Response(html,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=60, stale-while-revalidate=300'}});
});

app.all('/api/events', async (c) => {
  const user = await currentUser(c);
  if (!user || !rolePermissions[user.role]?.includes('analytics')) return c.json({ error:{ message:'Analytics access is required.' } },user ? 403 : 401);
  if (!await withinRateLimit(c,'PUBLIC_WRITE_RATE_LIMIT',`sse:${user.id}`)) return c.json({ error:{ message:'Too many open data streams.' } },429);
  const stream = new ReadableStream({ start(controller) { const enc = new TextEncoder(); controller.enqueue(enc.encode(': connected\n\n')); const timer = setInterval(() => controller.enqueue(enc.encode(': keepalive\n\n')), 25000); c.req.raw.signal.addEventListener('abort', () => { clearInterval(timer); try { controller.close(); } catch {} }, { once:true }); } });
  return new Response(stream,{ headers:{ 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache, no-store', 'Connection':'keep-alive','X-Accel-Buffering':'no' } });
});
app.all('*', async (c) => {
  if (c.req.path.startsWith('/api/')) return c.json({ error:{ message:'Not found.' } },404);
  const response = await c.env.ASSETS.fetch(c.req.raw);
  if (response.status !== 404) return response;
  const assetUrl = new URL('/index.html',c.req.url);
  const shell = await c.env.ASSETS.fetch(new Request(assetUrl,{ headers:c.req.raw.headers }));
  if (!shell.ok) return shell;
  const html = await shell.text();
  if (c.req.path === '/admin' || c.req.path.startsWith('/admin/') || c.req.path === '/staff' || c.req.path.startsWith('/staff/')) return new Response(html.replace('</head>','<meta name="robots" content="noindex, nofollow"></head>'),{ status:200, headers:shell.headers });
  return new Response(html,{ status:200, headers:shell.headers });
});

export default app;
