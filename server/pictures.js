'use strict';
// The still picture and the short clips from Gerda-Server. The page draws them itself.
const { DatabaseSync } = require('node:sqlite');

const MOST_CLIPS = 5; // the newest stay; saved ones stay for good
const KINDS = ['letter', 'attack', 'catch'];

const number = (v) => Number.isFinite(v) && Math.abs(v) < 1e7;
const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const word = (v, max = 64) => typeof v === 'string' && v.length <= max;
const time = (v) => word(v, 40) && !Number.isNaN(Date.parse(v));
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(number);
const list = (v, max, each) => Array.isArray(v) && v.length <= max && v.every(each);

// Each returns a copy with only the known fields, or null when something is wrong.
function frame(f) {
  const animal = (a) => Array.isArray(a) && a.length === 4 && word(a[0]) && number(a[1]) && number(a[2]) && word(a[3]);
  const good = f && word(f.doing) && pair(f.at) && number(f.daylight) && f.daylight >= 0 && f.daylight <= 1
    && list(f.animals, 300, animal);
  return good ? { doing: f.doing, at: f.at, daylight: f.daylight, animals: f.animals } : null;
}

function land(l) {
  if (!l || !pair(l.at) || !whole(l.half, 1, 500) || !whole(l.step, 1, 50)) return null;
  const across = (2 * l.half) / l.step + 1;
  const plant = (p) => Array.isArray(p) && p.length === 3 && number(p[0]) && number(p[1]) && word(p[2]);
  const good = whole(across, 2, 201) && list(l.names, 60, (n) => word(n, 120))
    && Array.isArray(l.ground) && l.ground.length === across * across
    && l.ground.every((i) => whole(i, 0, l.names.length - 1))
    && list(l.plants, 6000, plant);
  if (!good) return null;
  // Where her house stands, in metres from her cave. Left out by an older Gerda-Server.
  const house = pair(l.house) ? { house: l.house } : {};
  return { at: l.at, half: l.half, step: l.step, names: l.names, ground: l.ground, plants: l.plants, ...house };
}

// A missing land is allowed, a broken one is not.
const scene = (s) => s && time(s.time) && whole(s.month, 1, 12) && (s.land === null || land(s.land) !== null);

function still(s) {
  const f = frame(s);
  return f && scene(s) ? { time: s.time, month: s.month, land: s.land && land(s.land), ...f } : null;
}

function clip(c) {
  if (!scene(c) || !word(c.id) || !c.id || !KINDS.includes(c.kind) || !(number(c.step) && c.step > 0 && c.step <= 60)) return null;
  if (!Array.isArray(c.frames) || c.frames.length < 1 || c.frames.length > 60) return null;
  const frames = c.frames.map(frame);
  if (frames.includes(null)) return null;
  return { id: c.id, time: c.time, kind: c.kind, step: c.step, month: c.month, land: c.land && land(c.land), frames };
}

function openPictures(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS clips (id TEXT PRIMARY KEY, at INTEGER NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL);
  `);
  // Databases made before clips could be saved get the column added.
  if (!db.prepare('PRAGMA table_info(clips)').all().some((c) => c.name === 'saved')) {
    db.exec('ALTER TABLE clips ADD COLUMN saved INTEGER NOT NULL DEFAULT 0');
  }
  const keepStill = db.prepare('INSERT INTO snapshot VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data');
  // A clip that is sent again stays saved.
  const keepClip = db.prepare(`INSERT INTO clips (id, at, kind, data) VALUES (?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET at = excluded.at, kind = excluded.kind, data = excluded.data`);
  const prune = db.prepare('DELETE FROM clips WHERE saved = 0 AND id NOT IN (SELECT id FROM clips ORDER BY at DESC, id DESC LIMIT ?)');
  const theStill = db.prepare('SELECT data FROM snapshot');
  const clips = db.prepare('SELECT id, at, kind, saved FROM clips ORDER BY at DESC, id DESC');
  const mark = db.prepare('UPDATE clips SET saved = ? WHERE id = ?');
  const listed = () => clips.all().map((c) => ({ ...c, saved: Boolean(c.saved) }));
  const oneClip = db.prepare('SELECT data FROM clips WHERE id = ?');

  return {
    // A broken picture is skipped, not refused: the log and the letters must still get through.
    receive({ snapshot, clips: sent }) {
      if (snapshot !== undefined) {
        const clean = still(snapshot);
        if (clean) keepStill.run(JSON.stringify(clean));
        else console.warn('Pictures: a broken snapshot was skipped');
      }
      for (const one of Array.isArray(sent) ? sent.slice(0, 20) : []) {
        const clean = clip(one);
        if (clean) keepClip.run(clean.id, Date.parse(clean.time), clean.kind, JSON.stringify(clean));
        else console.warn('Pictures: a broken clip was skipped');
      }
      prune.run(MOST_CLIPS);
    },

    read() {
      const row = theStill.get();
      return { snapshot: row ? JSON.parse(row.data) : null, clips: listed() };
    },

    // Admin: keep a clip for good, or let it go. Returns the new list.
    save(id, saved) {
      if (typeof id !== 'string' || typeof saved !== 'boolean') return { error: 'Bad request' };
      if (!mark.run(Number(saved), id).changes) return { error: 'No such clip' };
      prune.run(MOST_CLIPS);
      return { clips: listed() };
    },

    clip(id) {
      const row = oneClip.get(id);
      return row ? JSON.parse(row.data) : null;
    },

    close() { db.close(); }
  };
}

module.exports = { openPictures };
