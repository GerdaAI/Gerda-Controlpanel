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

test('the Pi sends wants and longings; a sent list replaces the old one', async () => {
  const server = await start(KEY);
  try {
    const wants = [{ id: 'a', text: 'Taste honey', strength: 20 }, { id: 'b', text: 'See the sea', strength: 80 }];
    const longings = [{ id: 'c', kind: 'save', text: 'An axe' }, { id: 'd', kind: 'practice', text: 'Drawing', progress: 35 }];
    assert.equal((await server.post({ wants, longings })).status, 200);
    let world = await server.read();
    assert.deepEqual(world.wants.map((w) => w.id), ['b', 'a']);
    assert.deepEqual(world.longings, [{ ...longings[0], saved: 0, price: null }, longings[1]]);

    assert.equal((await server.post({})).status, 200); // left out: kept
    assert.equal((await server.read()).wants.length, 2);
    assert.equal((await server.post({ wants: [] })).status, 200);
    world = await server.read();
    assert.deepEqual(world.wants, []);
    assert.equal(world.longings.length, 2);

    for (const bad of [
      { wants: [{ id: 'a', text: 'x' }] },
      { wants: [wants[0], wants[0]] },
      { longings: [{ id: 'e', kind: 'other', text: 'x' }] },
      { longings: [{ id: 'e', kind: 'practice', text: 'x' }] }
    ]) assert.equal((await server.post(bad)).status, 400);
  } finally { server.stop(); }
});

test('tokens: one row per day and level, a new one replaces the old', async () => {
  const server = await start(KEY);
  try {
    const row = { date: '2026-12-10', level: 'everyday', asks: 3, in: 639, out: 147 };
    const deep = { ...row, level: 'deep', asks: 1 };
    assert.equal((await server.post({ tokens: [row, deep] })).status, 200);
    assert.equal((await server.post({ tokens: [{ ...row, asks: 5 }] })).status, 200);
    assert.equal((await server.post({})).status, 200);
    assert.deepEqual((await server.read()).tokens, [{ ...row, asks: 5 }, deep]);
    for (const bad of [{ level: 'x' }, { date: '10/12' }, { asks: -1 }, { in: 1.5 }]) {
      assert.equal((await server.post({ tokens: [{ ...row, ...bad }] })).status, 400);
    }
  } finally { server.stop(); }
});
