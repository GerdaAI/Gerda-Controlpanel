'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server/server');

const KEY = 'k'.repeat(40);

async function start(piKey) {
  const server = createServer({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-')), piKey });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (body, key = KEY) => fetch(`${url}/api/pi`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify(body)
  });
  const read = async (query = '') => (await fetch(`${url}/api/world${query}`)).json();
  const stop = () => { server.close(); server.closeAllConnections(); };
  return { post, read, stop };
}

const ago = (ms) => new Date(Date.now() - ms).toISOString();
const DAY = 24 * 60 * 60 * 1000;
const meters = { fullness: 1, energy: 2, wonder: 3, joy: 4, calm: 5, hygiene: 6 };

test('the Pi door is closed without a long key', async () => {
  for (const key of ['', 'short']) {
    const server = await start(key);
    try {
      assert.equal((await server.post({}, key)).status, 401);
    } finally { server.stop(); }
  }
});

test('the Pi sends log and meters; old rows go; the log is paged', async () => {
  const server = await start(KEY);
  try {
    assert.equal((await server.read()).updatedAt, null);
    assert.equal((await server.post({}, 'x'.repeat(40))).status, 401);
    assert.equal((await server.post({ meters: { joy: 1 } })).status, 400);
    assert.equal((await server.post({ log: [{ at: 'no', did: 'sat' }] })).status, 400);
    assert.equal((await server.post({ log: [{ at: ago(-2 * DAY), did: 'sat' }] })).status, 400);

    const log = Array.from({ length: 60 }, (_, i) => ({ at: ago(i * 60000), did: `step ${i}`, said: 'Hm.' }));
    log.push({ at: ago(61 * DAY), did: 'too old' });
    assert.equal((await server.post({ meters, log })).status, 200);
    assert.equal((await server.post({ log })).status, 200); // sent twice

    const first = await server.read();
    assert.deepEqual(first.meters, meters); // kept when a batch has none
    assert.equal(first.log.length, 50);
    assert.equal(first.log[0].did, 'step 0');
    const second = await server.read(`?before=${first.next}`);
    assert.equal(second.log.length, 10);
    assert.equal(second.log.at(-1).did, 'step 59');
    assert.equal(second.next, null);
  } finally { server.stop(); }
});
