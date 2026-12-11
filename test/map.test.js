'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openAtlas } = require('../server/atlas');

const open = () => openAtlas(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-map-')), 'gerda.db'));
const home = (atlas) => atlas.read().points.find((p) => p.name === 'Dekanhuset');
const row = (at, said, extra = {}) => ({ at, did: 'stood', said, lat: 55.70458, lon: 13.1965, ...extra });

test('the first points are added', () => {
  assert.equal(open().read().points.length, 6);
});

test('a point keeps the newest thought from nearby, and her last position', () => {
  const atlas = open();
  const now = Date.parse('2026-12-11T12:00:00Z');
  atlas.receive({ log: [row('2026-12-11T10:00:00Z', 'Newer'), row('2026-12-11T09:00:00Z', 'Older'),
    row('2026-12-11T11:00:00Z', 'Far away', { lat: 55.72 })] }, now);
  assert.equal(home(atlas).said, 'Newer');
  assert.equal(atlas.read().gerda.lat, 55.72);
  atlas.receive({ position: { lat: 55.704, lon: 13.1936 }, log: [] }, now + 1000);
  assert.equal(atlas.read().gerda.lat, 55.704);
});

test('broken positions are skipped', () => {
  const atlas = open();
  atlas.receive({ position: { lat: 'x' }, log: [null, row('nonsense', 'No'), row('2026-12-11T09:00:00Z', 'No', { lat: undefined })] });
  assert.equal(atlas.read().gerda, null);
  assert.equal(home(atlas).said, null);
});

test('the owner changes a point', () => {
  const atlas = open();
  const { id } = home(atlas);
  assert.ok(atlas.save({ id, name: 'Home', lat: 55.7, lon: 13.2, radius: 30, about: 'A house.' }).ok);
  assert.equal(atlas.read().points.find((p) => p.id === id).about, 'A house.');
  assert.ok(atlas.save({ name: 'x', lat: 999, lon: 0, radius: 20 }).error);
  assert.ok(atlas.remove(id).ok);
  assert.equal(atlas.read().points.length, 5);
});
