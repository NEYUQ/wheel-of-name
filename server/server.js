const http = require('http');
const fs = require('fs');
const crypto = require('crypto');

const path = require('path');

// The built Angular app is loaded once; only these exact paths can ever be served.
const WEB = path.join(__dirname, '..', 'dist', 'wheel', 'browser');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const files = new Map(fs.readdirSync(WEB, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => {
  const full = path.join(f.parentPath, f.name);
  return ['/' + path.relative(WEB, full).replaceAll('\\', '/'), fs.readFileSync(full)];
}));
const TAU = Math.PI * 2;
const SPIN_MS = Number(process.env.SPIN_MS) || 8000;
const MAX_ROOMS = 1000, MAX_VIEWERS = 500, IDLE_MS = 24 * 3600e3;
// shortcut: rooms live in memory, so a restart/redeploy drops them; use Redis/SQLite if rooms must survive.
const rooms = new Map();

function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do code = Array.from({ length: 6 }, () => abc[crypto.randomInt(abc.length)]).join('');
  while (rooms.has(code));
  return code;
}

function cleanNames(list) {
  if (!Array.isArray(list)) return null;
  return list.map(n => String(n).trim().slice(0, 60)).filter(Boolean).slice(0, 500);
}

function snapshot(room) {
  const s = room.spin;
  return {
    names: room.names, rotation: room.rotation, history: room.history, viewers: room.clients.size,
    spin: s && { from: s.from, to: s.to, winner: s.winner, duration: SPIN_MS, elapsed: Date.now() - s.start },
    last: room.last,
  };
}

function broadcast(room) {
  const msg = `data: ${JSON.stringify(snapshot(room))}\n\n`;
  for (const res of room.clients) res.write(msg);
}

function startSpin(room) {
  const n = room.names.length;
  // The host can preset the next winner (see /pick); used once, ignored if that name is gone.
  const picked = room.names.flatMap((name, i) => (name === room.pick ? [i] : []));
  const winner = picked.length ? picked[crypto.randomInt(picked.length)] : crypto.randomInt(n);
  room.pick = null;
  const at = winner + 0.05 + 0.9 * (crypto.randomInt(1000) / 1000);
  // Pointer sits at angle 0, so the slice under it is at wheel angle -rotation.
  const to = (Math.ceil(room.rotation / TAU) + 7) * TAU - at * (TAU / n);
  room.spin = { from: room.rotation, to, winner, start: Date.now() };
  room.last = null;
  setTimeout(() => {
    const name = room.names[winner];
    room.rotation = to % TAU;
    room.spin = null;
    room.last = { name, index: winner, id: room.history.length ? room.history[0].id + 1 : 1 };
    room.history = [{ id: room.last.id, name }, ...room.history].slice(0, 50);
    broadcast(room);
  }, SPIN_MS);
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > 200e3) { reject(new Error('too large')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}') || {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

async function handle(req, res) {
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && !url.startsWith('/api/')) {
    // Anything that is not a file is an Angular route.
    const name = files.has(url) ? url : path.extname(url) ? null : '/index.html';
    if (!name) return send(res, 404, { error: 'Không tìm thấy' });
    const hashed = /-[A-Z0-9]{8}\./.test(name);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] || 'application/octet-stream', 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' });
    return res.end(files.get(name));
  }
  if (req.method === 'POST' && url === '/api/rooms') {
    if (rooms.size >= MAX_ROOMS) {
      const stale = [...rooms].filter(([, r]) => !r.clients.size).sort((a, b) => a[1].seen - b[1].seen)[0];
      if (!stale) return send(res, 503, { error: 'Máy chủ đã đầy phòng' });
      rooms.delete(stale[0]);
    }
    const names = cleanNames((await readJson(req)).names) || [];
    const code = newCode(), token = crypto.randomBytes(16).toString('hex');
    rooms.set(code, { token, names, rotation: 0, spin: null, last: null, history: [], clients: new Set(), seen: Date.now() });
    return send(res, 201, { code, token });
  }
  const m = url.match(/^\/api\/rooms\/([A-Z0-9]{6})\/(events|names|spin|pick)$/);
  const room = m && rooms.get(m[1]);
  if (!room) return send(res, 404, { error: 'Không tìm thấy phòng' });
  room.seen = Date.now();

  if (req.method === 'GET' && m[2] === 'events') {
    if (room.clients.size >= MAX_VIEWERS) return send(res, 503, { error: 'Phòng đã đầy' });
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    room.clients.add(res);
    res.on('close', () => { room.clients.delete(res); room.seen = Date.now(); broadcast(room); });
    return broadcast(room);
  }
  if (req.method !== 'POST' || m[2] === 'events') return send(res, 405, { error: 'Sai phương thức' });
  if (req.headers['x-host-token'] !== room.token) return send(res, 403, { error: 'Chỉ chủ phòng được điều khiển' });
  const body = await readJson(req);
  // Never broadcast: viewers must not see the pick. {} only reads it.
  if (m[2] === 'pick') {
    if ('pick' in body) room.pick = body.pick === null ? null : String(body.pick);
    return send(res, 200, { pick: room.pick ?? null, names: room.names });
  }
  if (room.spin) return send(res, 409, { error: 'Vòng quay đang chạy' });
  const names = cleanNames(body.names);
  if (!names) return send(res, 400, { error: 'Danh sách không hợp lệ' });
  if (m[2] === 'spin' && names.length < 2) return send(res, 400, { error: 'Cần ít nhất 2 tên' });
  room.names = names;
  room.last = null;
  if (m[2] === 'spin') startSpin(room);
  broadcast(room);
  send(res, 200, { ok: true });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(() => { if (!res.headersSent && !res.destroyed) send(res, 400, { error: 'Yêu cầu không hợp lệ' }); });
});

setInterval(() => {
  for (const [code, room] of rooms) {
    for (const res of room.clients) res.write(': ping\n\n');
    if (!room.clients.size && Date.now() - room.seen > IDLE_MS) rooms.delete(code);
  }
}, 25e3).unref();

server.listen(process.env.PORT || 3000, () => console.log('wheel on :' + server.address().port));
