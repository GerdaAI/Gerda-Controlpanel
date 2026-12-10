'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openAccounts } = require('./accounts');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer'
};
const NEW_ACCOUNTS_PER_HOUR = 5;
const COOKIE = 'gerda_session';

function createServer({ dataDir, siteDir = path.join(__dirname, '..', 'site') }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const accounts = openAccounts(path.join(dataDir, 'gerda.db'));
  const created = new Map(); // address -> times of new accounts, kept in memory

  function send(res, status, body, extra = {}) {
    res.writeHead(status, { ...HEADERS, 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store', ...extra });
    res.end(JSON.stringify(body));
  }

  const token = (req) => new RegExp(`(?:^|; )${COOKIE}=([\\w-]+)`).exec(req.headers.cookie || '')?.[1];

  // Caddy sets X-Forwarded-Proto and appends the real address to X-Forwarded-For.
  const cookie = (req, value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`
    + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');
  const address = (req) => (req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress;

  function tooMany(who, now = Date.now()) {
    const recent = (created.get(who) || []).filter((t) => t > now - 3600000);
    created.set(who, recent);
    if (recent.length >= NEW_ACCOUNTS_PER_HOUR) return true;
    recent.push(now);
    return false;
  }

  async function readJson(req) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 4096) throw new Error('too large');
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    if (body === null || typeof body !== 'object') throw new Error('not an object');
    return body;
  }

  async function api(req, res, route) {
    if (req.method === 'GET' && route === '/api/me') {
      return send(res, 200, { account: accounts.fromToken(token(req)) });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    // A form on another site cannot send this content type, so this blocks forged requests.
    if (!String(req.headers['content-type']).startsWith('application/json')) {
      return send(res, 415, { error: 'JSON only' });
    }
    let body;
    try { body = await readJson(req); } catch { return send(res, 400, { error: 'Bad request' }); }

    const signedIn = (result) => send(res, 200, { account: result.account, pin: result.pin },
      { 'Set-Cookie': cookie(req, result.token, 31536000) });

    if (route === '/api/accounts') {
      if (!accounts.languages.includes(body.language)) return send(res, 400, { error: 'Unknown language' });
      if (tooMany(address(req))) return send(res, 429, { error: 'Too many new names from here. Try again in an hour.' });
      return signedIn(accounts.create(body.language));
    }
    if (route === '/api/login') {
      const result = accounts.login(String(body.name || ''), String(body.pin || ''));
      if (!result) return send(res, 401, { error: 'Wrong name or PIN.' });
      if (result.locked) return send(res, 429, { error: 'Too many wrong tries. Wait 15 minutes.' });
      return signedIn(result);
    }
    if (route === '/api/logout') {
      accounts.logout(token(req));
      return send(res, 200, { account: null }, { 'Set-Cookie': cookie(req, '', 0) });
    }
    return send(res, 404, { error: 'Not found' });
  }

  function file(req, res, route) {
    const notFound = () => { res.writeHead(404, HEADERS); res.end('Not found'); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return notFound();
    let name;
    try { name = decodeURIComponent(route === '/' ? '/index.html' : route); } catch { return notFound(); }
    const full = path.join(siteDir, path.normalize(name));
    if (!full.startsWith(siteDir + path.sep) || !TYPES[path.extname(full)]) return notFound();
    return fs.readFile(full, (error, content) => {
      if (error) return notFound();
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(full)], 'Cache-Control': 'no-cache' });
      return res.end(req.method === 'HEAD' ? undefined : content);
    });
  }

  const server = http.createServer((req, res) => {
    const route = req.url.split('?')[0];
    if (!route.startsWith('/api/')) return file(req, res, route);
    return api(req, res, route).catch((error) => {
      console.error(error);
      if (!res.headersSent) send(res, 500, { error: 'Something went wrong' });
    });
  });
  server.on('close', () => accounts.close());
  return server;
}

if (require.main === module) {
  const server = createServer({ dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data') });
  const port = Number(process.env.PORT || 8080);
  server.listen(port, () => console.log(`Gerda listens on ${port}`));
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
  }
}

module.exports = { createServer };
