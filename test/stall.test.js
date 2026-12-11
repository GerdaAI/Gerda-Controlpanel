'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server/server');

const KEY = 'k'.repeat(40);

test('a member builds a stall from the lists; the square and the Pi see it', async () => {
  const server = createServer({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-')), piKey: KEY, adminUsers: ['owner'] });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (route, body, headers = {}) => fetch(url + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const stall = { place: 2, spot: 1, table: 'wood', roof: 'none', cloth: 'red', ornament: 'lantern' };
  try {
    assert.equal((await post('/api/stall', stall)).status, 401);
    const made = await post('/api/accounts', { language: 'en' });
    const cookie = { Cookie: made.headers.get('set-cookie').split(';')[0] };
    assert.equal((await (await fetch(`${url}/api/stalls`, { headers: cookie })).json()).mine, null);

    for (const bad of [{ place: 99 }, { table: 'give me your things' }, { ornament: '' }]) {
      assert.equal((await post('/api/stall', { ...stall, ...bad }, cookie)).status, 409);
    }
    assert.equal((await post('/api/stall', stall, cookie)).status, 200);
    assert.equal((await post('/api/stall', { ...stall, cloth: 'blue' }, cookie)).status, 200);

    const seen = await (await fetch(`${url}/api/stalls`)).json();
    assert.equal(seen.stalls.length, 1);
    assert.equal(seen.stalls[0].cloth, 'blue');
    assert.equal(seen.stalls[0].mine, false);

    const other = await post('/api/accounts', { language: 'en' });
    const second = { Cookie: other.headers.get('set-cookie').split(';')[0] };
    assert.equal((await post('/api/stall', stall, second)).status, 409); // taken
    assert.equal((await post('/api/stall', { ...stall, spot: 6 }, second)).status, 409); // only 5
    const free = (await (await fetch(`${url}/api/stalls`, { headers: second })).json()).places.find((p) => p.id === 2).free;
    assert.deepEqual(free, [2, 3, 4, 5]);

    // The owner gives the place a single spot: the one who is there stays.
    // A place can have no stalls at all: it is then not offered.
    const cave = { name: "Gerda's cave", lat: 55.721, lon: 13.233, radius: 20, spots: 0 };
    assert.equal((await post('/admin/api/place', cave, { 'Remote-User': 'owner' })).status, 200);
    const offered = (await (await fetch(`${url}/api/stalls`, { headers: second })).json()).places;
    assert.ok(!offered.some((p) => p.name === cave.name));
    const square = { id: 2, name: 'The market square', lat: 55.7, lon: 13.2, radius: 20, spots: 1 };
    assert.equal((await post('/admin/api/place', square, { 'Remote-User': 'owner' })).status, 200);
    assert.equal((await post('/api/stall', stall, cookie)).status, 200);
    assert.equal((await post('/api/stall', { ...stall, spot: 2 }, second)).status, 409);

    const log = [{ at: new Date().toISOString(), did: 'sat' }];
    assert.equal((await post('/api/pi', { log }, { Authorization: `Bearer ${KEY}` })).status, 200);
    assert.equal((await post('/admin/api/log/clear', {})).status, 403);
    assert.deepEqual(await (await post('/admin/api/log/clear', {}, { 'Remote-User': 'owner' })).json(), { removed: 1 });
    assert.deepEqual((await (await fetch(`${url}/api/world`)).json()).log, []);

    const pi = await (await post('/api/pi', {}, { Authorization: `Bearer ${KEY}` })).json();
    assert.deepEqual({ spot: pi.stalls[0].spot, placeId: pi.stalls[0].placeId, table: pi.stalls[0].table, level: pi.stalls[0].level }, { spot: 1, placeId: 2, table: 'wood', level: 1 });
  } finally { server.close(); server.closeAllConnections(); }
});
