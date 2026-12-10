'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server/server');
const { priceNow } = require('../server/shop');

test('the price moves up with sales, at most to twice the base', () => {
  assert.deepEqual([0, 2, 3, 6, 15, 90].map((sold) => priceNow(5, sold)), [5, 5, 6, 7, 10, 10]);
});

test('the owner makes items; members buy them', async () => {
  const server = createServer({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-')), adminUsers: ['owner'] });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (route, body, headers = {}) => fetch(url + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const admin = (route, body) => post(route, body, { 'Remote-User': 'owner' });
  const get = async (route, headers) => (await fetch(url + route, { headers })).json();
  try {
    const axe = { name: 'Axe', description: 'Used for chopping', price: 2, stock: 4, movements: ['chop'] };
    assert.equal((await post('/admin/api/item/add', axe)).status, 403);
    assert.equal((await admin('/admin/api/item/add', { ...axe, movements: ['fly'] })).status, 400);
    assert.equal((await admin('/admin/api/item/add', axe)).status, 200);
    const [shown] = (await get('/api/shop')).items;
    assert.deepEqual(shown, { id: 1, name: 'Axe', description: 'Used for chopping', price: 2 }); // no movements

    assert.equal((await post('/api/buy', { id: 1, price: 2 })).status, 401);
    const joined = await post('/api/accounts', { language: 'en' });
    const cookie = { Cookie: joined.headers.get('set-cookie').split(';')[0] };
    const buy = (price) => post('/api/buy', { id: 1, price }, cookie);
    assert.equal((await joined.json()).account.coins, 2); // the first weekly coins
    await admin('/admin/api/coins', { id: 1, coins: -2 });
    assert.equal((await buy(2)).status, 409); // no coins
    await admin('/admin/api/coins', { id: 1, coins: 20 });
    for (const price of [2, 2, 2]) assert.equal((await buy(price)).status, 200);
    assert.equal((await buy(2)).status, 409); // the price went up
    assert.equal((await (await buy(3)).json()).account.coins, 11);

    assert.deepEqual((await get('/api/shop')).items, []); // sold out
    assert.deepEqual((await get('/api/bag', cookie)).items, [{ item: 1, name: 'Axe', description: 'Used for chopping', count: 4 }]);

    await admin('/admin/api/item/change', { ...axe, id: 1, stock: 2, movements: ['chop', 'hit'] });
    assert.equal((await get('/api/shop')).items.length, 1);
    await admin('/admin/api/item/remove', { id: 1 });
    assert.deepEqual((await get('/api/shop')).items, []);
    assert.equal((await get('/api/bag', cookie)).items[0].count, 4); // owners keep it
    assert.equal((await admin('/admin/api/delete', { id: 1 })).status, 200); // account with purchases
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
