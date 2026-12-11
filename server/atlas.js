'use strict';
// The map: the owner's points, where Gerda was last, and what she last thought at each point.
const { DatabaseSync } = require('node:sqlite');
const { metres } = require('./geo');

const RADIUS = 20; // metres, the same as for a letter place
const MAX_TEXT = 1000;

// Added once. After that the owner's changes on the admin page are what counts.
const FIRST = [
  ['Dekanhuset', 55.70458, 13.19650],
  ['Liberiet', 55.70364, 13.19392],
  ['The cathedral', 55.7040, 13.1936],
  ['Kungshuset', 55.70528, 13.19389],
  ["All Saints' monastery", 55.7093, 13.1955],
  ['The market square', 55.7027, 13.1927]
];

const position = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

function openAtlas(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS map_points (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
      radius INTEGER NOT NULL DEFAULT ${RADIUS}, about TEXT NOT NULL DEFAULT '',
      said TEXT, said_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS map_gerda (id INTEGER PRIMARY KEY CHECK (id = 1), lat REAL NOT NULL, lon REAL NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS map_seeded (id INTEGER PRIMARY KEY CHECK (id = 1));
  `);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  if (!db.prepare('SELECT 1 FROM map_seeded').get()) {
    for (const [name, lat, lon] of FIRST) run('INSERT INTO map_points (name, lat, lon) VALUES (?, ?, ?)', name, lat, lon);
    run('INSERT INTO map_seeded VALUES (1)');
  }

  const points = () => all('SELECT id, name, lat, lon, radius, about, said, said_at AS saidAt FROM map_points ORDER BY name')
    .map((p) => ({ ...p }));

  return {
    // What Gerda-Server sent. Anything broken or missing is skipped: the log must still get through.
    receive({ position: where, log }, now = Date.now()) {
      let newest = position(where) ? { lat: where.lat, lon: where.lon, at: now } : null;
      const here = points();
      for (const row of Array.isArray(log) ? log : []) {
        const at = Date.parse(row?.at);
        if (!position(row) || !(at <= now + 3600000)) continue;
        if (!position(where) && (!newest || at > newest.at)) newest = { lat: row.lat, lon: row.lon, at };
        if (typeof row.said !== 'string' || !row.said || row.said.length > MAX_TEXT) continue;
        for (const p of here) {
          if (metres(p, row) <= p.radius) {
            run('UPDATE map_points SET said = ?, said_at = ? WHERE id = ? AND (said_at IS NULL OR said_at <= ?)', row.said, at, p.id, at);
          }
        }
      }
      if (newest) {
        run(`INSERT INTO map_gerda VALUES (1, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET lat = excluded.lat, lon = excluded.lon,
          at = excluded.at WHERE excluded.at >= at`, newest.lat, newest.lon, newest.at);
      }
    },

    read() {
      const she = db.prepare('SELECT lat, lon, at FROM map_gerda').get();
      return { points: points(), gerda: she ? { ...she } : null };
    },

    // Admin: adds a point, or changes the one with this id.
    save({ id, name, lat, lon, radius, about = '' }) {
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) return { error: 'Name: 1 to 40 characters' };
      if (!position({ lat, lon })) return { error: 'Coordinates like 55.7040, 13.1936' };
      if (!Number.isInteger(radius) || radius < 1 || radius > 1000) return { error: 'Distance: 1 to 1000 metres' };
      if (typeof about !== 'string' || about.length > MAX_TEXT) return { error: `Text: at most ${MAX_TEXT} characters` };
      const fields = [name.trim(), lat, lon, radius, about.trim()];
      if (id === null || id === undefined) {
        run('INSERT INTO map_points (name, lat, lon, radius, about) VALUES (?, ?, ?, ?, ?)', ...fields);
        return { ok: true };
      }
      // A thought belongs to where the point was. Move the point and it goes.
      const done = run(`UPDATE map_points SET said = CASE WHEN lat = ? AND lon = ? THEN said END,
        said_at = CASE WHEN lat = ? AND lon = ? THEN said_at END, name = ?, lat = ?, lon = ?, radius = ?, about = ? WHERE id = ?`,
      lat, lon, lat, lon, ...fields, id);
      return done.changes ? { ok: true } : { error: 'No such point' };
    },

    remove(id) {
      return run('DELETE FROM map_points WHERE id = ?', id).changes ? { ok: true } : { error: 'No such point' };
    },

    close() { db.close(); }
  };
}

module.exports = { openAtlas };
