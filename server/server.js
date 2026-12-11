'use strict';
const crypto = require('node:crypto');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { openAccounts } = require('./accounts');
const { openWorld } = require('./world');
const { openShop, MOVEMENTS } = require('./shop');
const { openTown } = require('./town');
const { openPictures } = require('./pictures');
const { openAtlas } = require('./atlas');
const { openPaper } = require('./paper');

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
const MIN_KEY = 32;

function createServer({ dataDir, adminUsers = [], piKey = '', siteDir = path.join(__dirname, '..', 'site') }) {
  const adminDir = path.join(__dirname, '..', 'admin');
  fs.mkdirSync(dataDir, { recursive: true });
  const accounts = openAccounts(path.join(dataDir, 'gerda.db'));
  const world = openWorld(path.join(dataDir, 'gerda.db'));
  const shop = openShop(path.join(dataDir, 'gerda.db'));
  // After accounts and shop: it adds to their tables.
  const town = openTown(path.join(dataDir, 'gerda.db'));
  town.tidy();
  const pictures = openPictures(path.join(dataDir, 'gerda.db'));
  const atlas = openAtlas(path.join(dataDir, 'gerda.db'));
  const paper = openPaper(path.join(dataDir, 'gerda.db'));
  const hourly = setInterval(() => {
    try { town.tidy(); paper.settle(); } catch (error) { console.error(error); }
  }, 60 * 60 * 1000);
  hourly.unref();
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

  async function readJson(req, max = 4096) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > max) throw new Error('too large');
      chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    if (body === null || typeof body !== 'object') throw new Error('not an object');
    return body;
  }

  // Reads a JSON body, or answers the request and returns null.
  async function body(req, res, max) {
    // A form on another site cannot send this content type, so this blocks forged requests.
    if (!String(req.headers['content-type']).startsWith('application/json')) {
      send(res, 415, { error: 'JSON only' });
      return null;
    }
    try { return await readJson(req, max); } catch { send(res, 400, { error: 'Bad request' }); return null; }
  }

  // Authelia (through Caddy) sets Remote-User. The name must also be listed in ADMIN_USERS,
  // so the admin page is closed until that is set.
  const isAdmin = (req) => adminUsers.includes(req.headers['remote-user']);

  async function adminApi(req, res, route) {
    if (!isAdmin(req)) return send(res, 403, { error: `Not an admin: ${req.headers['remote-user'] || 'no user from Authelia'}` });
    if (req.method === 'GET' && route === '/admin/api/accounts') return send(res, 200, { accounts: accounts.list() });
    const items = () => ({ items: shop.list(), movements: MOVEMENTS });
    if (req.method === 'GET' && route === '/admin/api/items') return send(res, 200, items());
    if (req.method === 'GET' && route === '/admin/api/town') return send(res, 200, town.admin());
    if (req.method === 'GET' && route === '/admin/api/map') return send(res, 200, atlas.read());
    if (req.method === 'GET' && route === '/admin/api/clips') return send(res, 200, { clips: pictures.read().clips });
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    const data = await body(req, res);
    if (!data) return undefined;
    const { id, coins, level } = data;
    if (route === '/admin/api/clip') {
      const result = pictures.save(id, data.saved);
      if (result.error) return send(res, 400, result);
      console.log(`admin ${req.headers['remote-user']}: ${route} ${id} saved=${data.saved}`);
      return send(res, 200, result);
    }
    if (route === '/admin/api/log/clear') {
      const removed = world.clearLog();
      console.log(`admin ${req.headers['remote-user']}: ${route} ${removed} rows`);
      return send(res, 200, { removed });
    }
    if (route === '/admin/api/map/point' || route === '/admin/api/map/point/remove') {
      const result = route.endsWith('remove') ? atlas.remove(id) : atlas.save(data);
      if (result.error) return send(res, 400, result);
      console.log(`admin ${req.headers['remote-user']}: ${route} ${id ?? data.name}`);
      return send(res, 200, atlas.read());
    }
    const townData = () => ({ ...town.admin() });
    const townChanges = {
      '/admin/api/place': () => town.savePlace(data),
      '/admin/api/place/remove': () => town.removePlace(id),
      '/admin/api/letter': () => town.secretLetter(data),
      '/admin/api/letter/remove': () => town.removeLetter(id),
      '/admin/api/settings': () => town.saveSettings(data)
    };
    if (Object.hasOwn(townChanges, route)) {
      const result = townChanges[route]();
      if (result.error) return send(res, 400, result);
      console.log(`admin ${req.headers['remote-user']}: ${route} ${id ?? ''}`);
      return send(res, 200, townData());
    }
    if (route.startsWith('/admin/api/item')) {
      let result;
      if (route === '/admin/api/item/add') result = shop.add(data);
      else if (route === '/admin/api/item/change') result = shop.change(id, data);
      else if (route === '/admin/api/item/remove') result = shop.remove(id) ? { ok: true } : { error: 'No such item' };
      else return send(res, 404, { error: 'Not found' });
      if (result.error) return send(res, 400, result);
      console.log(`admin ${req.headers['remote-user']}: ${route} ${id ?? data.name}`);
      return send(res, 200, items());
    }
    const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
    if (!whole(id, 1, Number.MAX_SAFE_INTEGER)) return send(res, 400, { error: 'Bad account' });

    let found;
    if (route === '/admin/api/coins') {
      if (!whole(coins, -1000, 1000) || coins === 0) return send(res, 400, { error: 'Coins: -1000 to 1000, not 0' });
      found = town.addCoins(id, coins);
    } else if (route === '/admin/api/level') {
      if (!whole(level, 1, 11)) return send(res, 400, { error: 'Level: 1 to 11' });
      found = town.setLevel(id, level);
    } else if (route === '/admin/api/delete') {
      found = town.removeAccount(id);
    } else {
      return send(res, 404, { error: 'Not found' });
    }
    if (!found) return send(res, 404, { error: 'No such account' });
    console.log(`admin ${req.headers['remote-user']}: ${route} account ${id}`);
    return send(res, 200, { accounts: accounts.list() });
  }

  // Gerda-Server cannot sign in through Authelia, so it has its own key.
  // Without a long enough PI_KEY the door is closed.
  const hash = (value) => crypto.createHash('sha256').update(value).digest();
  const isPi = (req) => piKey.length >= MIN_KEY
    && crypto.timingSafeEqual(hash(req.headers.authorization || ''), hash(`Bearer ${piKey}`));

  async function api(req, res, route) {
    if (req.method === 'GET' && route === '/api/world') {
      return send(res, 200, world.read(new URL(req.url, 'http://x').searchParams.get('before')));
    }
    if (req.method === 'POST' && route === '/api/pi') {
      if (!isPi(req)) return send(res, 401, { error: 'Wrong key' });
      // Log rows, clips and the picture of the land together pass half a megabyte.
      const sent = await body(req, res, 1024 * 1024);
      if (!sent) return undefined;
      const result = world.receive(sent);
      if (result.error) return send(res, 400, result);
      const wrong = town.fromPi(sent);
      if (wrong) return send(res, 400, { error: wrong });
      pictures.receive(sent);
      atlas.receive(sent);
      paper.fromPi(sent);
      return send(res, 200, { ...result, ...town.forPi(), ...paper.forPi() });
    }
    if (req.method === 'GET' && route === '/api/paper') return send(res, 200, paper.read(accounts.idFromToken(token(req))));
    if (req.method === 'GET' && route === '/api/map') return send(res, 200, atlas.read());
    if (req.method === 'GET' && route === '/api/pictures') return send(res, 200, pictures.read());
    if (req.method === 'GET' && route === '/api/clip') {
      const clip = pictures.clip(new URL(req.url, 'http://x').searchParams.get('id') || '');
      return clip ? send(res, 200, clip) : send(res, 404, { error: 'No such moment' });
    }
    if (req.method === 'GET' && route === '/api/me') {
      const me = accounts.idFromToken(token(req));
      if (me) town.visit(me);
      return send(res, 200, { account: accounts.fromToken(token(req)) });
    }
    if (req.method === 'GET') {
      const viewer = accounts.idFromToken(token(req));
      if (route === '/api/letters') return send(res, 200, town.letters(viewer));
      if (route === '/api/longings') return send(res, 200, town.longings(world.wishes()));
      if (route === '/api/look') return viewer ? send(res, 200, town.lookOptions(viewer)) : send(res, 401, { error: 'Sign in first.' });
      if (route === '/api/stalls') return send(res, 200, town.stalls(viewer));
      if (route === '/api/square') return send(res, 200, { listings: town.square(viewer) });
      if (route === '/api/members') return send(res, 200, { members: town.members() });
      if (route === '/api/economy') return send(res, 200, { weeks: town.economy() });
    }
    if (req.method === 'GET' && route === '/api/shop') return send(res, 200, { items: shop.forSale() });
    if (req.method === 'GET' && route === '/api/bag') {
      const owner = accounts.idFromToken(token(req));
      return owner ? send(res, 200, { items: shop.bag(owner).map((t) => (paper.isShare(t.item) ? { ...t, share: true } : t)) }) : send(res, 401, { error: 'Sign in first.' });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
    const data = await body(req, res);
    if (!data) return undefined;

    // Signing in counts as a visit, which may bring coins.
    const signedIn = (result) => {
      town.visit(accounts.idFromToken(result.token));
      return send(res, 200, { account: accounts.fromToken(result.token), pin: result.pin },
        { 'Set-Cookie': cookie(req, result.token, 31536000) });
    };

    if (route === '/api/accounts') {
      if (!accounts.languages.includes(data.language)) return send(res, 400, { error: 'Unknown language' });
      if (tooMany(address(req))) return send(res, 429, { error: 'Too many new names from here. Try again in an hour.' });
      return signedIn(accounts.create(data.language));
    }
    if (route === '/api/login') {
      const result = accounts.login(String(data.name || ''), String(data.pin || ''));
      if (!result) return send(res, 401, { error: 'Wrong name or PIN.' });
      if (result.locked) return send(res, 429, { error: 'Too many wrong tries. Wait 15 minutes.' });
      return signedIn(result);
    }
    if (route === '/api/buy') {
      const buyer = accounts.idFromToken(token(req));
      if (!buyer) return send(res, 401, { error: 'Sign in to buy.' });
      if (!Number.isInteger(data.id) || !Number.isInteger(data.price)) return send(res, 400, { error: 'Bad request' });
      const result = shop.buy(buyer, data.id, data.price);
      if (result.error) return send(res, 409, result);
      return send(res, 200, { account: accounts.fromToken(token(req)) });
    }
    const member = {
      '/api/letters': (me) => {
        // Name and price of a longed-for thing come from Gerda-Server, never from the browser.
        if (paper.isShare(data.gift)) return { error: 'A share cannot be sent.' };
        if (!data.longing) return town.send(me, { ...data, thing: null });
        const thing = world.wishes().longings.find((l) => l.id === data.longing && l.kind === 'save');
        if (!thing || thing.price === null) return { error: 'It cannot be bought right now.' };
        if (data.thingPrice !== thing.price) return { error: 'The price has changed. Look again.' };
        return town.send(me, { ...data, gift: null, thing });
      },
      '/api/longings/give': (me) => town.giveCoins(me, world.wishes(), data.longing, data.amount),
      '/api/paper/subscribe': (me) => paper.subscribe(me, data.on === true),
      '/api/paper/share': (me) => paper.buyShare(me, data.price),
      '/api/paper/review': (me) => paper.review(me, data.text),
      '/api/stall': (me) => town.saveStall(me, data),
      '/api/look': (me) => town.saveLook(me, data),
      '/api/square/sell': (me) => town.sellItem(me, data.item, data.price),
      '/api/square/offer': (me) => town.offer(me, data.listing, data.amount),
      '/api/square/answer': (me) => town.answer(me, data.offer, data.accept === true),
      '/api/square/withdraw': (me) => town.withdraw(me, data.listing),
      '/api/square/retract': (me) => town.retract(me, data.offer)
    };
    if (Object.hasOwn(member, route)) {
      const me = accounts.idFromToken(token(req));
      if (!me) return send(res, 401, { error: 'Sign in first.' });
      const result = member[route](me);
      if (result.error) return send(res, 409, result);
      return send(res, 200, { ...result, account: accounts.fromToken(token(req)) });
    }
    if (route === '/api/logout') {
      accounts.logout(token(req));
      return send(res, 200, { account: null }, { 'Set-Cookie': cookie(req, '', 0) });
    }
    return send(res, 404, { error: 'Not found' });
  }

  function file(req, res, route, root = siteDir) {
    const notFound = () => { res.writeHead(404, HEADERS); res.end('Not found'); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return notFound();
    let name;
    try { name = decodeURIComponent(route === '/' ? '/index.html' : route); } catch { return notFound(); }
    const full = path.join(root, path.normalize(name));
    if (!full.startsWith(root + path.sep) || !TYPES[path.extname(full)]) return notFound();
    return fs.readFile(full, (error, content) => {
      if (error) return notFound();
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[path.extname(full)], 'Cache-Control': 'no-cache' });
      return res.end(req.method === 'HEAD' ? undefined : content);
    });
  }

  const server = http.createServer((req, res) => {
    const route = req.url.split('?')[0];
    const failed = (error) => {
      console.error(error);
      if (!res.headersSent) send(res, 500, { error: 'Something went wrong' });
    };
    if (route.startsWith('/api/')) return api(req, res, route).catch(failed);
    if (route.startsWith('/admin/api/')) return adminApi(req, res, route).catch(failed);
    if (route === '/admin') { res.writeHead(308, { ...HEADERS, Location: '/admin/' }); return res.end(); }
    if (route.startsWith('/admin/')) return file(req, res, route.slice('/admin'.length), adminDir);
    return file(req, res, route);
  });
  server.on('close', () => { clearInterval(hourly); accounts.close(); world.close(); shop.close(); town.close(); pictures.close(); atlas.close(); paper.close(); });
  return server;
}

if (require.main === module) {
  const server = createServer({
    dataDir: process.env.DATA_DIR || path.join(__dirname, '..', 'data'),
    adminUsers: (process.env.ADMIN_USERS || '').split(',').map((user) => user.trim()).filter(Boolean),
    piKey: process.env.PI_KEY || ''
  });
  const port = Number(process.env.PORT || 8080);
  server.listen(port, () => console.log(`Gerda listens on ${port}`));
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
  }
}

module.exports = { createServer };
