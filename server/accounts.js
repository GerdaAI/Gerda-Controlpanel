'use strict';
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const NAMES = require('./names');

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;
const SESSION_MS = 365 * 24 * 60 * 60 * 1000;

// "Åke Björnfot", "akebjornfot" and "AkeBjornfot" are the same login.
function loginKey(name) {
  return String(name).toLowerCase()
    .replace(/æ/g, 'ae').replace(/ø/g, 'o')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z]/g, '');
}

const pinHash = (pin, salt) => crypto.scryptSync(pin, salt, 32);
const tokenHash = (token) => crypto.createHash('sha256').update(token).digest('hex');
const pick = (list) => list[crypto.randomInt(list.length)];

function openAccounts(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY,
      display_name TEXT NOT NULL,
      login_key TEXT NOT NULL UNIQUE,
      language TEXT NOT NULL,
      pin_salt BLOB NOT NULL,
      pin_hash BLOB NOT NULL,
      coins INTEGER NOT NULL DEFAULT 0,
      logins INTEGER NOT NULL DEFAULT 0,
      gerda_step INTEGER NOT NULL DEFAULT 1,
      world_level INTEGER NOT NULL DEFAULT 1,
      failed INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      last_login_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
  `);

  const byKey = db.prepare('SELECT * FROM accounts WHERE login_key = ?');

  const publicView = (row) => ({
    name: row.display_name,
    loginName: row.display_name.replace(/[\s'-]/g, ''),
    coins: row.coins,
    gerdaStep: row.gerda_step,
    worldLevel: row.world_level
  });

  function freeName(language) {
    const { first, byname } = NAMES[language];
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const name = `${pick(first)} ${pick(byname)}`;
      if (!byKey.get(loginKey(name))) return name;
    }
    throw new Error('no free names left');
  }

  function newSession(id, now) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(tokenHash(token), id, now + SESSION_MS);
    return token;
  }

  return {
    languages: Object.keys(NAMES),

    create(language, now = Date.now()) {
      if (!Object.hasOwn(NAMES, language)) return null;
      const name = freeName(language);
      const pin = String(crypto.randomInt(1000000)).padStart(6, '0');
      const salt = crypto.randomBytes(16);
      const { lastInsertRowid } = db.prepare(`
        INSERT INTO accounts (display_name, login_key, language, pin_salt, pin_hash, logins, created_at, last_login_at)
        VALUES (?, ?, ?, ?, ?, 1, ?, ?)`).run(name, loginKey(name), language, salt, pinHash(pin, salt), now, now);
      const token = newSession(lastInsertRowid, now);
      const row = db.prepare('SELECT * FROM accounts WHERE id = ?').get(lastInsertRowid);
      return { account: publicView(row), pin, token };
    },

    // Returns { account, token }, { locked: true } or null (wrong name or PIN).
    login(name, pin, now = Date.now()) {
      const row = byKey.get(loginKey(name));
      if (!row) return null;
      if (row.locked_until > now) return { locked: true };
      if (!crypto.timingSafeEqual(pinHash(String(pin), row.pin_salt), row.pin_hash)) {
        const failed = row.failed + 1;
        const lock = failed >= MAX_FAILED;
        db.prepare('UPDATE accounts SET failed = ?, locked_until = ? WHERE id = ?')
          .run(lock ? 0 : failed, lock ? now + LOCK_MS : 0, row.id);
        return lock ? { locked: true } : null;
      }
      db.prepare('UPDATE accounts SET failed = 0, locked_until = 0, logins = logins + 1, last_login_at = ? WHERE id = ?')
        .run(now, row.id);
      return { account: publicView(row), token: newSession(row.id, now) };
    },

    fromToken(token, now = Date.now()) {
      if (!token) return null;
      const row = db.prepare(`
        SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id
        WHERE s.token_hash = ? AND s.expires_at > ?`).get(tokenHash(token), now);
      return row ? publicView(row) : null;
    },

    // The account number behind a session, or null.
    idFromToken(token, now = Date.now()) {
      if (!token) return null;
      return db.prepare('SELECT account_id FROM sessions WHERE token_hash = ? AND expires_at > ?')
        .get(tokenHash(token), now)?.account_id ?? null;
    },

    // The functions below are for the admin page only.
    list() {
      return db.prepare('SELECT * FROM accounts ORDER BY created_at, id').all().map((row) => ({
        id: row.id, ...publicView(row), logins: row.logins, createdAt: row.created_at, lastLoginAt: row.last_login_at
      }));
    },

    // Never lets a purse go below zero.
    addCoins(id, coins) {
      return db.prepare('UPDATE accounts SET coins = max(0, coins + ?) WHERE id = ?').run(coins, id).changes === 1;
    },

    setWorldLevel(id, level) {
      return db.prepare('UPDATE accounts SET world_level = ? WHERE id = ?').run(level, id).changes === 1;
    },

    remove(id) {
      return db.prepare('DELETE FROM accounts WHERE id = ?').run(id).changes === 1;
    },

    logout(token) {
      if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
    },

    close() { db.close(); }
  };
}

module.exports = { openAccounts, loginKey, MAX_FAILED, LOCK_MS };
