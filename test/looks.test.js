'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server/server');

const KEY = 'k'.repeat(40);

test('appearance: clothes and colours follow the level; worn things are bought', async () => {
  const server = createServer({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-')), piKey: KEY, adminUsers: ['owner'] });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (route, body, headers = {}) => fetch(url + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const admin = (route, body) => post(route, body, { 'Remote-User': 'owner' });
  const get = async (route, headers) => (await fetch(url + route, { headers })).json();
  try {
    const made = await post('/api/accounts', { language: 'en' });
    const me = { Cookie: made.headers.get('set-cookie').split(';')[0] };
    await admin('/admin/api/coins', { id: 1, coins: 20 });
    const thing = { description: 'x', price: 1, stock: 5, movements: ['dress'] };
    await admin('/admin/api/item/add', { ...thing, name: 'Straw hat', wear: 'hat', wearLevel: 1 });
    await admin('/admin/api/item/add', { ...thing, name: 'Fine cane', wear: 'cane', wearLevel: 5 });
    assert.equal((await admin('/admin/api/item/add', { ...thing, name: 'Boat', wear: 'boat' })).status, 400);

    assert.equal((await post('/api/buy', { id: 2, price: 1 }, me)).status, 409); // level too low
    assert.equal((await post('/api/buy', { id: 1, price: 1 }, me)).status, 200);

    const look = { hair: 'black', length: 'short', build: 'tall', colour: 'brown', worn: [1] };
    assert.deepEqual((await get('/api/look', me)).colour, ['undyed', 'brown']);
    for (const bad of [{ colour: 'red' }, { colour: 'purple' }, { worn: [2] }, { worn: [1, 1] }, { hair: 'pink' }]) {
      assert.equal((await post('/api/look', { ...look, ...bad }, me)).status, 409);
    }
    assert.equal((await post('/api/look', look, me)).status, 200);

    await admin('/admin/api/level', { id: 1, level: 11 });
    assert.deepEqual((await get('/api/look', me)).colour, ['undyed', 'brown', 'yellow', 'green', 'blue', 'red', 'purple']);
    assert.equal((await post('/api/look', { ...look, colour: 'purple' }, me)).status, 200);
    await admin('/admin/api/level', { id: 1, level: 1 });
    assert.equal((await get('/api/look', me)).mine.colour, 'undyed'); // closed again

    await post('/api/stall', { place: 1, spot: 1, table: 'wood', roof: 'none', cloth: 'red', ornament: 'sign' }, me);
    assert.deepEqual((await get('/api/stalls')).stalls[0].look.worn, [{ item: 1, type: 'hat', name: 'Straw hat' }]);

    // Sold at the square: no longer worn.
    assert.equal((await post('/api/square/sell', { item: 1, price: 3 }, me)).status, 200);
    const pi = await (await post('/api/pi', {}, { Authorization: `Bearer ${KEY}` })).json();
    assert.deepEqual(pi.stalls[0].look.worn, []);
  } finally { server.close(); server.closeAllConnections(); }
});
