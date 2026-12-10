'use strict';
// What Gerda-Server (the Pi) has sent: her log and her meters.
const { DatabaseSync } = require('node:sqlite');

const KEEP_MS = 60 * 24 * 60 * 60 * 1000;
const PAGE = 50;
const MAX_ENTRIES = 1000;
const MAX_TEXT = 1000;
const MAX_WISHES = 100;
const MAX_WISH_TEXT = 200;
const METERS = ['fullness', 'energy', 'wonder', 'joy', 'calm', 'hygiene'];

const percent = (value) => Number.isInteger(value) && value >= 0 && value <= 100;
const short = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;

// A list of wants or longings, cleaned by "pick". Null when something is wrong.
function wishes(list, pick) {
  if (!Array.isArray(list) || list.length > MAX_WISHES) return null;
  const clean = list.map((one) => (one && short(one.id, 64) && short(one.text, MAX_WISH_TEXT) ? pick(one) : null));
  return clean.includes(null) || new Set(clean.map((one) => one.id)).size !== clean.length ? null : clean;
}

const want = ({ id, text, strength }) => (percent(strength) ? { id, text, strength } : null);

function longing({ id, kind, text, progress }) {
  if (kind === 'save') return { id, kind, text };
  return kind === 'practice' && percent(progress) ? { id, kind, text, progress } : null;
}

// One row per real day and level: how often the language model was asked, and the tokens in and out.
function usage(list) {
  if (!Array.isArray(list) || list.length > MAX_ENTRIES) return null;
  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  const day = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
  const clean = list.map((row) => (row && day(row.date) && ['everyday', 'deep'].includes(row.level)
    && count(row.asks) && count(row.in) && count(row.out)
    ? { date: row.date, level: row.level, asks: row.asks, in: row.in, out: row.out } : null));
  return clean.includes(null) ? null : clean;
}

// Returns the cleaned data, or a string that says what is wrong.
function check(data, now) {
  const { meters, log = [] } = data;
  if (meters !== undefined) {
    const good = meters && METERS.every((name) => Number.isInteger(meters[name]) && meters[name] >= 0 && meters[name] <= 100);
    if (!good) return `meters needs ${METERS.join(', ')} as whole numbers 0 to 100`;
  }
  if (!Array.isArray(log) || log.length > MAX_ENTRIES) return `log must be a list of at most ${MAX_ENTRIES} entries`;
  const text = (value) => typeof value === 'string' && value.length <= MAX_TEXT;
  const entries = [];
  for (const entry of log) {
    const at = typeof entry?.at === 'string' ? Date.parse(entry.at) : NaN;
    const { did, said = '', why = '' } = entry || {};
    if (Number.isNaN(at) || at > now + 60 * 60 * 1000) return 'every entry needs "at" as an ISO time that is not in the future';
    if (!text(did) || !did || !text(said) || !text(why)) return `every entry needs "did"; "said" and "why" are optional text, at most ${MAX_TEXT} characters`;
    entries.push({ at, did, said, why });
  }
  // A list that is sent replaces the old one. A list that is left out stays as it was.
  const wants = data.wants === undefined ? undefined : wishes(data.wants, want);
  if (wants === null) return `wants must be at most ${MAX_WISHES} of { id, text, strength 0 to 100 }, each id once`;
  const longings = data.longings === undefined ? undefined : wishes(data.longings, longing);
  if (longings === null) return `longings must be at most ${MAX_WISHES} of { id, kind "save" or "practice", text; progress 0 to 100 for practice }, each id once`;
  const tokens = data.tokens === undefined ? [] : usage(data.tokens);
  if (tokens === null) return `tokens must be at most ${MAX_ENTRIES} of { date "2026-12-10", level "everyday" or "deep", asks, in, out as whole numbers }`;
  return { meters, entries, wants, longings, tokens };
}

function openWorld(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS log (
      id INTEGER PRIMARY KEY,
      at INTEGER NOT NULL,
      did TEXT NOT NULL,
      said TEXT NOT NULL,
      why TEXT NOT NULL,
      UNIQUE (at, did, said)
    );
    CREATE TABLE IF NOT EXISTS tokens (
      date TEXT NOT NULL, level TEXT NOT NULL, asks INTEGER NOT NULL, asked INTEGER NOT NULL, answered INTEGER NOT NULL,
      PRIMARY KEY (date, level)
    );
    CREATE TABLE IF NOT EXISTS world (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      meters TEXT,
      updated_at INTEGER NOT NULL
    );
  `);
  // Databases made before wants and longings get the columns added.
  const columns = db.prepare('PRAGMA table_info(world)').all().map((column) => column.name);
  for (const name of ['wants', 'longings']) {
    if (!columns.includes(name)) db.exec(`ALTER TABLE world ADD COLUMN ${name} TEXT`);
  }
  // OR IGNORE: if the Pi sends the same batch twice, nothing is doubled.
  const add = db.prepare('INSERT OR IGNORE INTO log (at, did, said, why) VALUES (?, ?, ?, ?)');
  const count = db.prepare(`INSERT INTO tokens VALUES (?, ?, ?, ?, ?) ON CONFLICT (date, level)
    DO UPDATE SET asks = excluded.asks, asked = excluded.asked, answered = excluded.answered`);
  const counted = db.prepare('SELECT date, level, asks, asked AS "in", answered AS "out" FROM tokens ORDER BY date DESC, level DESC');
  const prune = db.prepare('DELETE FROM log WHERE at < ?');
  const touch = db.prepare(`INSERT INTO world (id, meters, wants, longings, updated_at) VALUES (1, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET meters = coalesce(excluded.meters, meters), wants = coalesce(excluded.wants, wants),
      longings = coalesce(excluded.longings, longings), updated_at = excluded.updated_at`);
  const state = db.prepare('SELECT * FROM world WHERE id = 1');
  const newest = db.prepare('SELECT * FROM log WHERE at >= ? ORDER BY at DESC, id DESC LIMIT ?');
  const older = db.prepare('SELECT * FROM log WHERE at >= ? AND (at < ? OR (at = ? AND id < ?)) ORDER BY at DESC, id DESC LIMIT ?');

  return {
    receive(data, now = Date.now()) {
      const clean = check(data, now);
      if (typeof clean === 'string') return { error: clean };
      db.exec('BEGIN');
      try {
        for (const e of clean.entries) add.run(e.at, e.did, e.said, e.why);
        for (const t of clean.tokens) count.run(t.date, t.level, t.asks, t.in, t.out);
        prune.run(now - KEEP_MS);
        const json = (value) => (value ? JSON.stringify(value) : null);
        touch.run(json(clean.meters), json(clean.wants), json(clean.longings), now);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      return { ok: true };
    },

    // The newest page of the log, or the page after "before" ("time.id").
    read(before, now = Date.now()) {
      const row = state.get();
      const since = now - KEEP_MS;
      const [, at, id] = /^(\d+)\.(\d+)$/.exec(before || '') || [];
      const rows = at ? older.all(since, Number(at), Number(at), Number(id), PAGE + 1) : newest.all(since, PAGE + 1);
      const page = rows.slice(0, PAGE);
      const last = page.at(-1);
      return {
        updatedAt: row ? row.updated_at : null,
        meters: row?.meters ? JSON.parse(row.meters) : null,
        wants: JSON.parse(row?.wants || '[]').sort((a, b) => b.strength - a.strength),
        longings: JSON.parse(row?.longings || '[]'),
        tokens: counted.all().map((t) => ({ ...t })),
        log: page.map((e) => ({ at: e.at, did: e.did, said: e.said, why: e.why })),
        next: rows.length > PAGE ? `${last.at}.${last.id}` : null
      };
    },

    // Admin: for starting over after tests. Returns how many rows went.
    clearLog() { return Number(db.prepare('DELETE FROM log').run().changes); },

    close() { db.close(); }
  };
}

module.exports = { openWorld };
