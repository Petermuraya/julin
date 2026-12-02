import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';

const app = new Hono();
const allowedTables = new Set(['properties','site_settings','buyer_inquiries','property_submissions','contact_submissions','site_visits','lead_activities','blogs','profiles','user_roles','page_views','chat_conversations','chat_messages']);
const publicReadable = new Set(['properties','blogs','site_settings']);
const publicInsert = new Set(['buyer_inquiries','property_submissions','contact_submissions','site_visits','page_views','chat_conversations','chat_messages']);
const adminOnly = new Set(['site_settings','property_submissions','blogs','profiles','user_roles','page_views','chat_conversations','chat_messages']);
const staffRoles = new Set(['admin','sales_agent','sales_manager','marketing_manager','listing_manager','content_manager']);
const fileBuckets = new Set(['properties','property-images','blog-images']);
const mediaLimit = 1_450_000;
const utf8 = new TextEncoder();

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
  const bits = await crypto.subtle.deriveBits({ name:'PBKDF2', salt:utf8.encode(salt), iterations:100_000, hash:'SHA-256' }, key, 256);
  return [...new Uint8Array(bits)].map((n) => n.toString(16).padStart(2,'0')).join('');
}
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
  return user;
}
const staff = (user) => user && staffRoles.has(user.role);
const admin = (user) => user?.role === 'admin';
function access(table, method, user) {
  if (!allowedTables.has(table)) return 'Unknown data collection.';
  if (method === 'GET') {
    if (user) return staff(user) ? null : 'Staff access required.';
    return publicReadable.has(table) ? null : 'Authentication required.';
  }
  if (method === 'POST' && publicInsert.has(table) && !user) return null;
  if (method === 'PATCH' && table === 'chat_conversations' && !user) return null;
  if (!staff(user)) return 'Authentication required.';
  if (adminOnly.has(table) && !admin(user)) return 'Administrator access required.';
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
function publicFields(table, row) {
  if (table === 'buyer_inquiries') return Object.fromEntries(Object.entries(row).filter(([key]) => ['id','buyer_name','buyer_phone','buyer_email','property_id','message','lead_status','created_at','stage'].includes(key)));
  return row;
}
async function canSee(c, table, row, user) {
  if (!user) {
    if (table === 'properties') return row.status === 'available';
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
  if (user.role !== 'admin' && !['buyer_inquiries','lead_activities','properties','site_settings'].includes(table)) return false;
  return true;
}
async function selectRecords(c, table) { return (await records(c, table)).map(decode); }
async function saveRecord(c, table, record, ownerId = null, existingId = null) {
  const now = record.updated_at || new Date().toISOString();
  record.updated_at = now;
  if (existingId) await run(c, 'UPDATE records SET payload=?,updated_at=? WHERE table_name=? AND id=?', JSON.stringify(record), now, table, existingId);
  else await run(c, 'INSERT INTO records(table_name,id,payload,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?)', table, record.id, JSON.stringify(record), ownerId, record.created_at, now);
}

app.onError((error, c) => {
  console.error('[api]', error);
  return c.json({ error:{ message:'The request could not be completed.' } }, 500);
});
app.get('/api/health', (c) => c.json({ ok:true, name:'Numero Ventures API' }));
app.get('/api/auth/session', async (c) => c.json({ user:await currentUser(c) }));
app.post('/api/auth/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const user = await first(c, 'SELECT * FROM users WHERE email=? AND active=1', email);
  const salt = user?.password_salt || 'numero-unknown-user-salt';
  const actual = await passwordHash(password, salt);
  const expected = user?.password_hash || '0'.repeat(64);
  if (!user || !equal(actual, expected)) return c.json({ error:{ message:'Email or password is incorrect.' } }, 401);
  const token = randomToken();
  const expires = Date.now() + 7 * 24 * 60 * 60 * 1000;
  await run(c, 'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', await digest(token), user.id, expires);
  setCookie(c, 'nv_session', token, { httpOnly:true, secure:new URL(c.req.url).protocol === 'https:', sameSite:'Lax', path:'/', maxAge:7 * 24 * 60 * 60 });
  return c.json({ user:{ id:user.id, email:user.email, full_name:user.full_name, role:user.role, phone:user.phone }, expires_at:expires });
});
app.post('/api/auth/logout', async (c) => {
  const token = getCookie(c, 'nv_session');
  if (token) await run(c, 'DELETE FROM sessions WHERE token_hash=?', await digest(token));
  deleteCookie(c, 'nv_session', { path:'/' });
  return c.json({ ok:true });
});
app.patch('/api/auth/password', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error:{ message:'Authentication required.' } }, 401);
  const body = await c.req.json().catch(() => ({}));
  if (typeof body.password !== 'string' || body.password.length < 12) return c.json({ error:{ message:'Use a password with at least 12 characters.' } }, 400);
  const salt = randomToken(18);
  await run(c, 'UPDATE users SET password_hash=?,password_salt=? WHERE id=?', await passwordHash(body.password, salt), salt, user.id);
  await run(c, 'DELETE FROM sessions WHERE user_id=?', user.id);
  deleteCookie(c, 'nv_session', { path:'/' });
  return c.json({ ok:true });
});
app.get('/api/config', (c) => c.json({ mapboxToken:c.env.MAPBOX_TOKEN || null }));
app.post('/api/functions/:name', async (c) => {
  const name = c.req.param('name');
  if (name === 'get-mapbox-token') return c.json({ token:c.env.MAPBOX_TOKEN || null });
  if (name !== 'chat') return c.json({ error:'Unknown API function.' }, 404);
  if (!c.env.OPENAI_API_KEY) return c.json({ error:'Set OPENAI_API_KEY to enable the chat assistant.' }, 503);
  const body = await c.req.json().catch(() => ({}));
  const messages = Array.isArray(body.messages) ? body.messages : [{ role:'user', content:body.type === 'generate_description' ? `Write an accurate property description using only these supplied facts: ${body.propertyDetails || JSON.stringify(body)}` : String(body.message || body.prompt || JSON.stringify(body)) }];
  const response = await fetch('https://api.openai.com/v1/chat/completions', { method:'POST', headers:{ Authorization:`Bearer ${c.env.OPENAI_API_KEY}`, 'Content-Type':'application/json' }, body:JSON.stringify({ model:c.env.OPENAI_MODEL || 'gpt-4o-mini', messages, temperature:0.4, max_tokens:700 }) });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return c.json({ error:result?.error?.message || 'The assistant could not respond.' }, 502);
  const reply = result.choices?.[0]?.message?.content || '';
  return c.json(body.type === 'generate_description' ? { description:reply, reply } : { reply, session_id:body.session_id });
});

app.all('/api/data/:table', async (c) => {
  const table = c.req.param('table');
  const user = await currentUser(c);
  const method = c.req.method;
  const accessError = access(table, method, user);
  if (accessError) return c.json({ error:{ message:accessError } }, user ? 403 : 401);
  const mutation = method === 'PATCH' ? await c.req.json().catch(() => ({})) : {};
  if (method === 'GET') {
    const filters = JSON.parse(c.req.query('filters') || '[]');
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
    return c.json({ data:rows.slice(offset, offset + Math.min(limit,1000)).map((row) => publicFields(table,row)), count }, 200, { 'Cache-Control':'no-store, max-age=0' });
  }
  if (method === 'POST') {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error:{ message:'Expected a JSON body.' } }, 400);
    const result = []; const now = new Date().toISOString();
    for (const input of (Array.isArray(body) ? body : [body])) {
      const id = input.id || uuid();
      const existing = table === 'chat_conversations' && input.conversation_id ? (await selectRecords(c,table)).find((row) => row.conversation_id === input.conversation_id) : null;
      const record = { ...existing, ...input, id:existing?.id || id, created_at:input.created_at || existing?.created_at || now, updated_at:now };
      if (table === 'buyer_inquiries') {
        if (!String(record.buyer_name || '').trim() || !String(record.buyer_phone || '').trim()) return c.json({ error:{ message:'Name and phone are required.' } }, 400);
        record.source ||= record.inquiry_source || 'Website enquiry'; record.stage ||= 'New'; record.priority ||= 'normal'; record.lead_status ||= 'warm';
      }
      if (table === 'contact_submissions' && (!String(record.name || '').trim() || !String(record.phone || '').trim() || !String(record.message || '').trim())) return c.json({ error:{ message:'Name, phone, and message are required.' } }, 400);
      if (table === 'blogs' && !user) return c.json({ error:{ message:'Authentication required.' } }, 401);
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
    }
    return c.json({ data:result });
  }
  if (method === 'PATCH' || method === 'DELETE') {
    if (table === 'chat_conversations' && !user && method === 'PATCH') {
      const allowed = new Set(['last_message','ended_at','completed_at','rating','rating_feedback','summary']);
      if (Object.keys(mutation).some((key) => !allowed.has(key))) return c.json({ error:{ message:'That chat update is not allowed.' } }, 403);
    }
    const filters = JSON.parse(c.req.query('filters') || '[]');
    const rows = [];
    for (const row of await selectRecords(c,table)) if (matches(row,filters) && await canSee(c,table,row,user)) rows.push(row);
    const changed = [];
    for (const row of rows) {
      if (method === 'DELETE') await run(c,'DELETE FROM records WHERE table_name=? AND id=?',table,row.id);
      else { const updated = { ...row, ...mutation, updated_at:new Date().toISOString() }; await saveRecord(c,table,updated,null,row.id); changed.push(updated); }
    }
    return c.json({ data:changed });
  }
  return c.json({ error:{ message:'Method not supported.' } }, 405);
});

app.post('/api/storage/:bucket/*', async (c) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error:{ message:'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket'); const path = wildcardPath(c,`/api/storage/${bucket}/`);
  if (!fileBuckets.has(bucket)) return c.json({ error:{ message:'Unknown file collection.' } }, 404);
  if (!path || path.split('/').some((part) => !part || part === '.' || part === '..')) return c.json({ error:{ message:'Invalid file path.' } }, 400);
  const form = await c.req.parseBody(); const file = form.file;
  if (!(file instanceof File)) return c.json({ error:{ message:'File field is required.' } }, 400);
  if (!['image/webp','video/mp4','video/webm'].includes(file.type)) return c.json({ error:{ message:'Upload a WebP image or an MP4/WebM video.' } }, 415);
  if (file.size > mediaLimit) return c.json({ error:{ message:'Files stored in D1 must be 1.45 MB or smaller.' } }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const validWebp = bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  const validMp4 = bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70;
  const validWebm = bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if ((file.type === 'image/webp' && !validWebp) || (file.type === 'video/mp4' && !validMp4) || (file.type === 'video/webm' && !validWebm)) return c.json({ error:{ message:'The uploaded file does not match its media type.' } }, 415);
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
  const response = await fetch(source, { headers:{ Accept:'image/webp' }, cf:{ cacheTtl:86400, cacheEverything:true } });
  if (!response.ok || !(response.headers.get('content-type') || '').includes('image/webp')) return c.json({ error:{ message:'The source did not return a WebP image.' } }, 502);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const validWebp = bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  if (!validWebp || bytes.length > mediaLimit) return c.json({ error:{ message:'The optimized image is invalid or exceeds the D1 media limit.' } }, 413);
  await run(c,'INSERT INTO media(bucket,path,content_type,body,size,body_base64) VALUES(?, ?, ?, X\'\', ?, ?) ON CONFLICT(bucket,path) DO UPDATE SET content_type=excluded.content_type,body=X\'\',size=excluded.size,body_base64=excluded.body_base64,created_at=CURRENT_TIMESTAMP','properties',String(path),'image/webp',bytes.length,encodeBase64(bytes));
  return c.json({ data:{ path:String(path), size:bytes.length, content_type:'image/webp' } });
});
app.delete('/api/storage/:bucket', async (c) => {
  if (!(await currentUser(c))) return c.json({ error:{ message:'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket'); if (!fileBuckets.has(bucket)) return c.json({ error:{ message:'Unknown file collection.' } }, 404);
  const body = await c.req.json().catch(() => ({})); const removed = [];
  for (const path of Array.isArray(body.paths) ? body.paths : []) {
    await run(c,'DELETE FROM media WHERE bucket=? AND path=?',bucket,String(path)); removed.push({ name:String(path) });
  }
  return c.json({ data:removed });
});
app.get('/api/storage/:bucket', async (c) => {
  if (!(await currentUser(c))) return c.json({ error:{ message:'Authentication required.' } }, 401);
  const bucket = c.req.param('bucket'); if (!fileBuckets.has(bucket)) return c.json({ error:{ message:'Unknown file collection.' } }, 404);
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
  if (!property || !['available','sold'].includes(property.status)) return c.json({ error:{ message:'Property not found.' } },404);
  return c.json({ data:property, canonical_slug:propertySlug(property) },200,{ 'Cache-Control':'public, max-age=60, stale-while-revalidate=300' });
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

app.all('/api/events', (c) => {
  const stream = new ReadableStream({ start(controller) { const enc = new TextEncoder(); controller.enqueue(enc.encode(': connected\n\n')); const timer = setInterval(() => controller.enqueue(enc.encode(': keepalive\n\n')), 25000); c.req.raw.signal.addEventListener('abort', () => { clearInterval(timer); try { controller.close(); } catch {} }, { once:true }); } });
  return new Response(stream,{ headers:{ 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', 'Connection':'keep-alive' } });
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
