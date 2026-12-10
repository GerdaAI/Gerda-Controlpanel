'use strict';
// The shop: the owner's items, who bought what, and the moving price.
const { DatabaseSync } = require('node:sqlite');
const { TYPES } = require('./looks');

// The movements decided for Gerda. An item gets one or more of them.
const MOVEMENTS = [
  'walk', 'jog', 'run', 'jump', 'climb', 'crawl', 'slither', 'wade', 'float', 'swim',
  'stand', 'sit', 'lie', 'bend', 'crouch',
  'lift', 'carry', 'pull', 'push', 'throw', 'dig', 'chop', 'hit', 'cut', 'snip', 'grip', 'squeeze',
  'twist', 'braid', 'tie', 'pour', 'rub',
  'eat', 'drink', 'dress', 'look', 'point', 'wave', 'dance', 'sleep', 'rest'
];
const DAY_MS = 24 * 60 * 60 * 1000;

// +1 coin for every 3 sold in the last 24 hours, at most twice the base price.
const priceNow = (base, sold) => Math.min(base * 2, base + Math.floor(sold / 3));

// Returns the cleaned item, or a string that says what is wrong.
function check(data) {
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const description = typeof data.description === 'string' ? data.description.trim() : '';
  const { price, stock, movements } = data;
  const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  if (!name || name.length > 60) return 'Name: 1 to 60 characters';
  if (!description || description.length > 300) return 'Description: 1 to 300 characters';
  if (!whole(price, 1, 1000)) return 'Price: 1 to 1000';
  if (!whole(stock, 0, 1000)) return 'Quantity: 0 to 1000';
  if (!Array.isArray(movements) || !movements.length || !movements.every((m) => MOVEMENTS.includes(m))) {
    return 'Choose at least one movement';
  }
  const wear = data.wear || null;
  const wearLevel = wear ? data.wearLevel ?? 1 : 1;
  if (wear && !TYPES.includes(wear)) return 'Unknown kind of thing to wear';
  if (!whole(wearLevel, 1, 11)) return 'From level: 1 to 11';
  return { name, description, price, stock, movements: JSON.stringify([...new Set(movements)]), wear, wearLevel };
}

function openShop(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      movements TEXT NOT NULL,
      price INTEGER NOT NULL,
      stock INTEGER NOT NULL,
      removed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS bought (
      id INTEGER PRIMARY KEY,
      item_id INTEGER NOT NULL REFERENCES items(id),
      account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      paid INTEGER NOT NULL,
      at INTEGER NOT NULL
    );
  `);

  const columns = db.prepare('PRAGMA table_info(items)').all().map((c) => c.name);
  if (!columns.includes('wear')) db.exec('ALTER TABLE items ADD COLUMN wear TEXT');
  if (!columns.includes('wear_level')) db.exec('ALTER TABLE items ADD COLUMN wear_level INTEGER NOT NULL DEFAULT 1');

  db.exec(`UPDATE items SET movements = replace(movements, '"creep"', '"slither"')`);

  const all = db.prepare(`
    SELECT i.*, (SELECT count(*) FROM bought b WHERE b.item_id = i.id AND b.at > ?) AS sold
    FROM items i WHERE i.removed = 0 ORDER BY i.name, i.id`);
  const one = db.prepare(`
    SELECT i.*, (SELECT count(*) FROM bought b WHERE b.item_id = i.id AND b.at > ?) AS sold
    FROM items i WHERE i.removed = 0 AND i.id = ?`);

  const list = (now) => all.all(now - DAY_MS).map((i) => ({
    id: i.id, name: i.name, description: i.description, movements: JSON.parse(i.movements),
    price: i.price, stock: i.stock, sold: i.sold, priceNow: priceNow(i.price, i.sold),
    wear: i.wear, wearLevel: i.wear_level
  }));

  return {
    // What visitors see: nothing sold out, and never the movements.
    forSale: (now = Date.now()) => list(now).filter((i) => i.stock > 0)
      .map((i) => ({
        id: i.id, name: i.name, description: i.description, price: i.priceNow,
        ...(i.wear ? { wear: i.wear, wearLevel: i.wearLevel } : {})
      })),

    list: (now = Date.now()) => list(now),

    add(data) {
      const item = check(data);
      if (typeof item === 'string') return { error: item };
      db.prepare('INSERT INTO items (name, description, movements, price, stock, wear, wear_level) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(item.name, item.description, item.movements, item.price, item.stock, item.wear, item.wearLevel);
      return { ok: true };
    },

    change(id, data) {
      const item = check(data);
      if (typeof item === 'string') return { error: item };
      const done = db.prepare(`UPDATE items SET name = ?, description = ?, movements = ?, price = ?, stock = ?, wear = ?, wear_level = ?
        WHERE id = ? AND removed = 0`).run(item.name, item.description, item.movements, item.price, item.stock,
        item.wear, item.wearLevel, id);
      return done.changes ? { ok: true } : { error: 'No such item' };
    },

    // The row stays, so those who already own the item keep it.
    remove(id) {
      return db.prepare('UPDATE items SET removed = 1 WHERE id = ? AND removed = 0').run(id).changes === 1;
    },

    // "price" is what the buyer saw, so nobody pays more than the button said.
    buy(accountId, id, price, now = Date.now()) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const item = one.get(now - DAY_MS, id);
        let error;
        if (!item || item.stock < 1) error = 'Sold out.';
        else if (item.wear && db.prepare('SELECT world_level FROM accounts WHERE id = ?').get(accountId).world_level < item.wear_level) {
          error = `That opens at level ${item.wear_level}.`;
        }
        else if (priceNow(item.price, item.sold) !== price) error = 'The price has changed. Look again.';
        else if (!db.prepare('UPDATE accounts SET coins = coins - ? WHERE id = ? AND coins >= ?')
          .run(price, accountId, price).changes) error = 'You do not have enough coins.';
        else {
          db.prepare('UPDATE items SET stock = stock - 1 WHERE id = ?').run(id);
          db.prepare('INSERT INTO bought (item_id, account_id, paid, at) VALUES (?, ?, ?, ?)').run(id, accountId, price, now);
          db.prepare("INSERT INTO coin_log VALUES (?, 'spent', ?)").run(now, price);
        }
        db.exec(error ? 'ROLLBACK' : 'COMMIT');
        return error ? { error } : { ok: true };
      } catch (failure) {
        db.exec('ROLLBACK');
        throw failure;
      }
    },

    bag(accountId) {
      return db.prepare(`SELECT i.id, i.name, i.description, count(*) AS count FROM bought b JOIN items i ON i.id = b.item_id
        WHERE b.account_id = ? AND b.state = 'bag' GROUP BY i.id ORDER BY i.name, i.id`).all(accountId)
        .map((row) => ({ item: row.id, name: row.name, description: row.description, count: row.count }));
    },

    close() { db.close(); }
  };
}

module.exports = { openShop, priceNow, MOVEMENTS };
