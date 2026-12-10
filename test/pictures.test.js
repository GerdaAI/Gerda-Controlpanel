'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server/server');

const KEY = 'k'.repeat(40);
const land = { at: [0, 0], half: 4, step: 4, names: ['Sand'], ground: Array(9).fill(0), plants: [[1, 2, 'oak']] };
const moment = { doing: 'stand', at: [1.5, -2], daylight: 0.4, animals: [['a', 3, 4, 'hare']] };
const snapshot = { time: '2026-12-10T20:00:00+00:00', month: 12, land, ...moment };
const clip = (n) => ({
  id: `c${n}`, time: `2026-12-10T20:0${n}:00+00:00`, kind: 'attack', step: 2, month: 12, land: null, frames: [moment, moment]
});

test('the still picture and the clips are kept and can be read', async () => {
  const server = createServer({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-')), piKey: KEY, adminUsers: ['boss'] });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (body) => fetch(`${url}/api/pi`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` }, body: JSON.stringify(body)
  });
  const get = async (route) => (await fetch(url + route)).json();
  try {
    assert.deepEqual(await get('/api/pictures'), { snapshot: null, clips: [] });
    assert.equal((await post({ snapshot, clips: [clip(1), clip(2)] })).status, 200);
    let now = await get('/api/pictures');
    assert.deepEqual(now.snapshot, snapshot);
    assert.deepEqual(now.clips.map((c) => c.id), ['c2', 'c1']);
    assert.deepEqual(await get('/api/clip?id=c1'), clip(1));
    assert.equal((await fetch(`${url}/api/clip?id=nope`)).status, 404);

    // Broken ones are skipped, the rest of the contact still goes through.
    const broken = { ...snapshot, land: { ...land, ground: [0] } };
    assert.equal((await post({ snapshot: broken, clips: [{ ...clip(3), kind: 'dance' }, null] })).status, 200);
    now = await get('/api/pictures');
    assert.deepEqual(now.snapshot, snapshot);
    assert.equal(now.clips.length, 2);

    // Nothing sent leaves them as they were; only the five newest clips stay.
    await post({});
    await post({ clips: [3, 4, 5, 6, 7].map(clip) });
    now = await get('/api/pictures');
    assert.deepEqual(now.clips.map((c) => c.id), ['c7', 'c6', 'c5', 'c4', 'c3']);
    assert.deepEqual(now.snapshot, snapshot);

    // A saved clip stays past the five, also when sent again; let go, an old one is removed.
    const admin = (body, user = 'boss') => fetch(`${url}/admin/api/clip`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Remote-User': user }, body: JSON.stringify(body)
    });
    assert.equal((await admin({ id: 'c3', saved: true }, 'someone')).status, 403);
    assert.equal((await admin({ id: 'nope', saved: true })).status, 400);
    assert.equal((await admin({ id: 'c3', saved: true })).status, 200);
    await post({ clips: [clip(3), clip(8)] });
    now = await get('/api/pictures');
    assert.deepEqual(now.clips.map((c) => [c.id, c.saved]),
      [['c8', false], ['c7', false], ['c6', false], ['c5', false], ['c4', false], ['c3', true]]);
    assert.equal((await admin({ id: 'c3', saved: false })).status, 200);
    assert.deepEqual((await get('/api/pictures')).clips.map((c) => c.id), ['c8', 'c7', 'c6', 'c5', 'c4']);
  } finally { server.close(); server.closeAllConnections(); }
});
