'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server/server');

const KEY = 'k'.repeat(40);

test('coins and the whole thing for what she longs for', async () => {
  const server = createServer({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-')), piKey: KEY, adminUsers: ['owner'] });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (route, body, headers = {}) => fetch(url + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const pi = async (body) => (await post('/api/pi', body, { Authorization: `Bearer ${KEY}` })).json();
  const get = async (route, headers) => (await fetch(url + route, { headers })).json();
  const axe = (price, saved = 0) => ({ id: 'l1', kind: 'save', text: 'An axe', saved, price });
  try {
    const made = await post('/api/accounts', { language: 'en' });
    const me = { Cookie: made.headers.get('set-cookie').split(';')[0] };
    await post('/admin/api/coins', { id: 1, coins: 30 }, { 'Remote-User': 'owner' });
    const purse = async () => (await get('/api/me', me)).account.coins;
    const before = await purse();
    const give = async (amount, longing = 'l1') => (await post('/api/longings/give', { longing, amount }, me)).status;

    await pi({ longings: [axe(null)], trade: false, coinLimit: 5 });
    assert.equal(await give(1), 409); // she does not understand trade
    await pi({ trade: true });
    assert.equal(await give(1, 'nope'), 409);
    assert.equal(await give(3), 200);
    assert.equal(await give(3), 409); // only room for 2
    assert.equal(await give(2), 200);
    assert.equal(await give(1), 409);
    assert.equal(await purse(), before - 5);

    const first = await pi({});
    assert.deepEqual(first.coins.map((c) => [c.id, c.longingId, c.amount]), [[1, 'l1', 3], [2, 'l1', 2]]);
    assert.deepEqual((await pi({ coinsTaken: [1] })).coins.map((c) => c.id), [2]);
    const seen = await get('/api/longings');
    assert.equal(seen.longings[0].onTheWay, 2);
    assert.deepEqual(Object.keys(seen.longings[0].givers[0]).sort(), ['level', 'name']);

    const letter = { place: 1, text: 'Here you are.', price: 1, gift: null, longing: 'l1', thingPrice: 8 };
    assert.equal((await post('/api/letters', letter, me)).status, 409); // no price yet
    await pi({ longings: [axe(8, 5)] });
    assert.equal((await post('/api/letters', { ...letter, thingPrice: 1 }, me)).status, 409);
    assert.equal((await post('/api/letters', letter, me)).status, 200);
    assert.equal(await purse(), before - 5 - 8 - 1);
    assert.equal((await post('/api/letters', letter, me)).status, 409); // already on its way
    const waiting = (await pi({})).letters[0];
    assert.deepEqual(waiting.gift, { name: 'An axe', longingId: 'l1' });

    // The owner removes the unfound letter: the thing is paid back.
    assert.equal((await post('/admin/api/letter/remove', { id: waiting.id }, { 'Remote-User': 'owner' })).status, 200);
    assert.equal(await purse(), before - 5 - 1);
  } finally { server.close(); server.closeAllConnections(); }
});
