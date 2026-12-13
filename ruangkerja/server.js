import http from 'node:http';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { extname } from 'node:path';
import { openDatabase } from './database.js';

const production = process.env.NODE_ENV === 'production';
const password = process.env.ADMIN_PASSWORD || '';
if (production && !process.env.DATABASE_URL) throw new Error('Isi DATABASE_URL untuk mode produksi.');
if ((production || process.env.DATABASE_URL || password) && password.length < 12) {
  throw new Error('Isi ADMIN_PASSWORD dengan minimal 12 karakter.');
}
const host = production ? '0.0.0.0' : '127.0.0.1';
const db = await openDatabase();
const sessions = new Map();
const attempts = new Map();
const fail = (status, message) => Object.assign(new Error(message), { status });
const digest = (value) => createHash('sha256').update(value).digest();
const cookie = 'rk_session';
const cookieFlags = '; Path=/; HttpOnly; SameSite=Strict' + (production ? '; Secure' : '');
const sessionKey = req => (req.headers.cookie || '').split('; ').find(v => v.startsWith(cookie + '='))?.slice(cookie.length+1);
const authenticated = req => !password || (sessions.get(sessionKey(req)) || 0) > Date.now();
setInterval(() => {
  for (const [key, end] of sessions) if (end <= Date.now()) sessions.delete(key);
  for (const [key, item] of attempts) if (item.until <= Date.now()) attempts.delete(key);
}, 60000).unref();

async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw fail(415, 'Kirim data dalam format JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16384) throw fail(413, 'Data terlalu panjang.');
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString());
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw fail(400, 'Format data tidak valid.'); }
}

function employee(data) {
  const fields = { name: 100, email: 254, role: 100, department: 80, employment: 10, joined: 10 };
  const result = {};
  for (const [key, max] of Object.entries(fields)) {
    const value = data[key];
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw fail(400, 'Periksa kembali isian formulir.');
    result[key] = value.trim();
  }
  result.email = result.email.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(result.email)) throw fail(400, 'Alamat email tidak valid.');
  if (!['Tetap','Kontrak','Magang'].includes(result.employment)) throw fail(400, 'Status kerja tidak valid.');
  const date = new Date(result.joined + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result.joined) || !Number.isFinite(+date) || date.toISOString().slice(0,10) !== result.joined) throw fail(400, 'Tanggal bergabung tidak valid.');
  return result;
}
const iconStylesheet = new URL(import.meta.resolve('@tabler/icons-webfont/dist/tabler-icons.min.css'));
const assets = new Map([
  ['/', new URL('./public/index.html', import.meta.url)],
  ['/app.js', new URL('./public/app.js', import.meta.url)],
  ['/demo.js', new URL('./public/demo.js', import.meta.url)],
  ['/style.css', new URL('./public/style.css', import.meta.url)],
  ['/icons.css', iconStylesheet]
]);
const iconDirectory = new URL('./fonts/', iconStylesheet);
for (const file of await readdir(iconDirectory)) {
  if (/^tabler-icons[.][a-z0-9-]+[.]woff2$/.test(file)) assets.set('/fonts/' + file, new URL(file, iconDirectory));
}
for (const weight of [400,500,600,700]) {
  const font = import.meta.resolve('@fontsource/dm-sans/files/dm-sans-latin-' + weight + '-normal.woff2');
  assets.set('/fonts/dm-' + weight + '.woff2', new URL(font));
}
const types = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff2':'font/woff2' };

const server = http.createServer(async (req, res) => {
  const json = (code, value) => {
    res.writeHead(code, { 'Content-Type':'application/json; charset=utf-8' });
    res.end(JSON.stringify(value));
  };
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try {
    const path = new URL(req.url,'http://localhost').pathname;
    const method = req.method;
    if (!production && !['localhost','127.0.0.1'].includes((req.headers.host || '').split(':')[0])) throw fail(403, 'Akses lokal diperlukan.');
    if (method === 'GET' && path === '/health') { await db.listHealth(); return json(200, { ok:true }); }
    if (method === 'GET' && assets.has(path)) {
      const file = assets.get(path);
      const content = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[extname(file.pathname)] });
      return res.end(content);
    }
    if (method === 'GET' && path === '/api/session') return json(200, { authenticated: authenticated(req), demo: !password });
    if (method === 'POST' && path === '/api/login') {
      const { password: input } = await body(req);
      const key = req.socket.remoteAddress;
      const now = Date.now();
      let count = attempts.get(key);
      if (!count || count.until <= now) count = { total:0, until:now + 5 * 60000 };
      if (count.total >= 10) throw fail(429, 'Terlalu banyak percobaan. Coba lagi dalam 5 menit.');
      if (typeof input !== 'string' || !password || !timingSafeEqual(digest(input),digest(password))) {
        count.total++;
        attempts.set(key, count);
        throw fail(401, 'Kata sandi salah.');
      }
      attempts.delete(key);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, now + 8 * 3600000);
      res.setHeader('Set-Cookie', cookie + '=' + token + cookieFlags + '; Max-Age=28800');
      return json(200, {ok:true});
    }
    if (!authenticated(req)) throw fail(401, 'Silakan masuk kembali.');
    if (method === 'POST' && path === '/api/logout') {
      await body(req);
      sessions.delete(sessionKey(req));
      res.setHeader('Set-Cookie', cookie + '=' + cookieFlags + '; Max-Age=0');
      return json(200, {ok:true});
    }
    if (path === '/api/employees' && method === 'GET') return json(200, await db.list());
    if (path === '/api/employees' && method === 'POST') return json(201, await db.add(employee(await body(req))));
    const match = path.match(/^\/api\/employees\/([a-f0-9-]{36})$/);
    if (match && ['PUT','DELETE'].includes(method)) {
      const data = await body(req);
      if (!Number.isSafeInteger(data.version) || data.version < 1) throw fail(400,'Versi data tidak valid.');
      const row = method === 'PUT' ? await db.update(match[1], {...employee(data), version:data.version}) : await db.remove(match[1],data.version);
      if (!row) throw fail(409, 'Data sudah berubah. Tutup formulir dan muat ulang direktori.');
      return json(200, row);
    }
    throw fail(404, 'Halaman tidak ditemukan.');
  } catch (error) {
    if (error.code === '23505' || error.errcode === 2067) return json(409, { error:'Email sudah terdaftar.' });
    if (!error.status) console.error('Permintaan gagal', error.code || error.name);
    json(error.status || 500, {error:error.status ? error.message : 'Terjadi gangguan pada server.'});
  }
});
server.listen(Number(process.env.PORT || 3000), host, () => {
  console.log('Ruangkerja berjalan di http://' + host + ':' + server.address().port);
});
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => server.close(async () => { await db.close(); process.exit(0); }));
