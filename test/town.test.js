'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createServer } = require('../server/server');
const { openTown, levelFor, weeklyCoins, graceDays, lifeMonths, letterPrice } = require('../server/town');

const DAY = 24 * 60 * 60 * 1000;
const KEY = 'k'.repeat(40);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-'));

test('the rules as decided', () => {
  assert.deepEqual([1, 2, 3, 4, 9, 10, 11].map(weeklyCoins), [2, 2, 3, 3, 6, 6, 7]);
  assert.deepEqual([0, 9, 10, 25, 399, 400, 9999].map(levelFor), [1, 1, 2, 3, 9, 10, 10]);
  assert.deepEqual([2, 10].map(graceDays), [28, 84]);
  assert.deepEqual([1, 10].map(lifeMonths), [3, 12]);
  assert.deepEqual([0, 9, 10, 20, 30, 500].map((n) => letterPrice(n, 10, 4)), [1, 1, 2, 3, 4, 4]);
});

// A running site with one thing in the shop and two citizens with 22 coins.
async function start() {
  const dataDir = tmp();
  const server = createServer({ dataDir, adminUsers: ['owner'], piKey: KEY });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = async (route, body, headers = {}) => {
    const response = await fetch(url + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
    });
    return { status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], ...await response.json() };
  };
  const get = async (route, headers) => (await fetch(url + route, { headers })).json();
  const admin = (route, body) => post(route, body, { 'Remote-User': 'owner' });
  const join = async () => {
    const { cookie } = await post('/api/accounts', { language: 'en' });
    return { Cookie: cookie };
  };
  const ann = await join();
  const bo = await join();
  await admin('/admin/api/coins', { id: 1, coins: 20 });
  await admin('/admin/api/coins', { id: 2, coins: 20 });
  await admin('/admin/api/item/add', { name: 'Axe', description: 'Chops', price: 2, stock: 5, movements: ['chop'] });
  const coins = async (who) => (await get('/api/me', who)).account.coins;
  const bag = async (who) => (await get('/api/bag', who)).items.reduce((n, i) => n + i.count, 0);
  const stop = () => { server.close(); server.closeAllConnections(); };
  return { post, get, admin, ann, bo, coins, bag, stop, dataDir };
}

test('letters wait for her, go public when found, and can carry a gift', async () => {
  const t = await start();
  const pi = (body) => t.post('/api/pi', body, { Authorization: `Bearer ${KEY}` });
  try {
    const { places, price } = await t.get('/api/letters');
    assert.deepEqual(places.map((p) => p.name), ['The cathedral', 'The market square']);
    assert.equal(price, 1);
    await t.post('/api/buy', { id: 1, price: 2 }, t.ann);
    const letter = { place: places[0].id, text: 'Hello Gerda', gift: 1, price: 1 };
    assert.equal((await t.post('/api/letters', letter)).status, 401);
    assert.equal((await t.post('/api/letters', { ...letter, text: 'x'.repeat(501) }, t.ann)).status, 409);
    assert.equal((await t.post('/api/letters', { ...letter, gift: 99 }, t.ann)).status, 409);
    assert.equal(await t.coins(t.ann), 20); // a refused letter costs nothing
    assert.equal((await t.post('/api/letters', letter, t.ann)).status, 200);
    assert.equal(await t.coins(t.ann), 19);
    assert.equal(await t.bag(t.ann), 0);

    assert.equal((await t.admin('/admin/api/letter', { place: places[1].id, text: 'Secret', sender: null })).status, 200);
    assert.deepEqual((await t.get('/api/letters')).found, []);
    assert.equal((await t.get('/api/letters', t.ann)).mine[0].foundAt, null);

    const waiting = await pi({});
    assert.equal(waiting.letters.length, 2);
    assert.deepEqual(waiting.letters[0].gift, { name: 'Axe', description: 'Chops', movements: ['chop'] });
    assert.equal(waiting.letters[1].secret, true);
    assert.equal((await pi({ found: [1, 2], places: [{ lat: 55.71, lon: 13.2, visits: 4 }] })).letters.length, 0);

    const { found } = await t.get('/api/letters');
    assert.deepEqual(found.map((l) => l.text), ['Hello Gerda']); // never the secret one
    assert.equal((await t.get('/admin/api/town', { 'Remote-User': 'owner' })).suggestions.length, 1);

    const [first] = (await t.get('/api/members')).members;
    assert.equal(first.interactions, 2);
  } finally { t.stop(); }
});

test('the square: offers, answers, refunds and expiry', async () => {
  const t = await start();
  const offer = (who, listing, amount) => t.post('/api/square/offer', { listing, amount }, who);
  const list = () => t.post('/api/square/sell', { item: 1, price: 5 }, t.ann);
  const seen = async (who) => (await t.get('/api/square', who)).listings;
  try {
    await t.post('/api/buy', { id: 1, price: 2 }, t.ann); // Ann 20
    assert.equal((await list()).status, 200);
    assert.equal(await t.bag(t.ann), 0);
    assert.equal((await offer(t.ann, 1, 5)).status, 409);
    assert.equal((await offer(t.bo, 1, 3)).bought, false);
    assert.equal(await t.coins(t.bo), 19); // held
    assert.equal((await offer(t.bo, 1, 4)).status, 200); // replaces the first
    assert.equal(await t.coins(t.bo), 18);
    const [mine] = await seen(t.ann);
    assert.equal(mine.offers[0].amount, 4);
    assert.deepEqual((await seen(t.bo))[0].offers, []);
    await t.post('/api/square/answer', { offer: mine.offers[0].id, accept: false }, t.ann);
    assert.equal(await t.coins(t.bo), 22);

    await offer(t.bo, 1, 4);
    const db = new DatabaseSync(path.join(t.dataDir, 'gerda.db'));
    db.prepare("UPDATE offers SET at = at - ? WHERE status = 'pending'").run(4 * DAY);
    db.close();
    assert.deepEqual((await seen(t.ann))[0].offers, []);
    assert.equal(await t.coins(t.bo), 22); // came back

    await offer(t.bo, 1, 4);
    await t.post('/api/square/withdraw', { listing: 1 }, t.ann);
    assert.equal(await t.coins(t.bo), 22);
    assert.equal(await t.bag(t.ann), 1);

    await list();
    assert.equal((await offer(t.bo, 2, 7)).bought, true); // more than asked, all of it paid
    assert.equal(await t.coins(t.bo), 15);
    assert.equal(await t.coins(t.ann), 27);
    assert.equal(await t.bag(t.bo), 1);

    await t.post('/api/square/sell', { item: 1, price: 9 }, t.bo);
    await offer(t.ann, 3, 3);
    await t.admin('/admin/api/delete', { id: 2 }); // the seller disappears
    assert.equal(await t.coins(t.ann), 27);
    assert.deepEqual(await seen(t.ann), []);

    const { weeks } = await t.get('/api/economy');
    assert.equal(weeks.length, 8);
    assert.equal(weeks[7].total, 27);
  } finally { t.stop(); }
});

test('an old database is kept; levels sink and unused accounts go', async () => {
  const dir = tmp();
  const first = createServer({ dataDir: dir });
  await new Promise((done) => first.listen(0, '127.0.0.1', done));
  await fetch(`http://127.0.0.1:${first.address().port}/api/accounts`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"language":"en"}'
  });
  first.close();
  first.closeAllConnections();

  const file = path.join(dir, 'gerda.db');
  const town = openTown(file);
  const db = new DatabaseSync(file);
  const row = () => db.prepare('SELECT * FROM accounts').get();
  try {
    town.setLevel(1, 10);
    const now = Date.now();
    town.tidy(now + 90 * DAY); // 84 days free, then 10 points a week
    assert.equal(row().world_level, 10);
    town.tidy(now + 92 * DAY);
    assert.equal(row().world_level, 9);
    assert.equal(row().points, 390);
    town.tidy(now + 92 * DAY); // not twice
    assert.equal(row().points, 390);
    town.tidy(now + 350 * DAY);
    assert.ok(row()); // 12 months, counted on the highest level
    town.tidy(now + 370 * DAY);
    assert.equal(row(), undefined);
  } finally {
    db.close();
    town.close();
  }
});
