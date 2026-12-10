'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server/server');

const KEY = 'k'.repeat(40);

test('a member builds a stall from the lists; the square and the Pi see it', async () => {
  const server = createServer({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-')), piKey: KEY });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (route, body, headers = {}) => fetch(url + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const stall = { place: 2, table: 'wood', roof: 'none', cloth: 'red', ornament: 'lantern' };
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

    const pi = await (await post('/api/pi', {}, { Authorization: `Bearer ${KEY}` })).json();
    assert.deepEqual({ placeId: pi.stalls[0].placeId, table: pi.stalls[0].table, level: pi.stalls[0].level }, { placeId: 2, table: 'wood', level: 1 });
  } finally { server.close(); server.closeAllConnections(); }
});
