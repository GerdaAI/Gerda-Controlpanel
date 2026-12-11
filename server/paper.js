'use strict';
// Gerda's paper: its purse, the subscribers, the ten shares and the issues.
const { DatabaseSync } = require('node:sqlite');

const DAY = 24 * 60 * 60 * 1000;
const START_PURSE = 100;
const FEE = 1; // coins a week
const SHARES = 10;
const REVIEW_DAYS = 14;
const REVIEW_MAX = 500;
const MAX_ISSUE = 20000;
const SHARE_NAME = 'A share in the paper';
const GRUMBLE = 'No paper this week? I paid for words, not for silence.';
const LIBERIET = [55.70364, 13.19392];

const wage = (paying) => 2 + 2 * Math.floor(paying / 3);
const sharePrice = (purse) => Math.max(1, Math.ceil(purse / SHARES));

// What the next week looks like with the subscribers there are now.
function standing(purse, subscribers) {
  const result = subscribers * FEE - wage(subscribers);
  if (purse <= 0 || (result < 0 && purse + 2 * result <= 0)) return 'Facing bankruptcy';
  if (result < 0) return 'Doing worse than planned';
  return result > 0 ? 'Doing a little better than planned' : 'Going according to plan';
}

// A week ends on Sunday at 20.00, Swedish time. Weeks are numbered so that they can be counted.
function weekOf(time) {
  const wall = new Date(time).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' });
  const shifted = Date.parse(`${wall.replace(' ', 'T')}Z`) + 4 * 60 * 60 * 1000;
  return Math.floor((Math.floor(shifted / DAY) - 4) / 7);
}

const whole = (v) => Number.isSafeInteger(v) && v > 0;

// Opened after the shop and the town: it uses their tables.
function openPaper(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS paper (id INTEGER PRIMARY KEY CHECK (id = 1), purse INTEGER NOT NULL,
      settled INTEGER, item_id INTEGER REFERENCES items(id), place_id INTEGER REFERENCES places(id));
    CREATE TABLE IF NOT EXISTS paper_subs (account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS paper_issues (id TEXT PRIMARY KEY, at INTEGER NOT NULL, week INTEGER NOT NULL UNIQUE,
      title TEXT NOT NULL, body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS paper_got (issue_id TEXT NOT NULL, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      PRIMARY KEY (issue_id, account_id));
    CREATE TABLE IF NOT EXISTS paper_salary (id INTEGER PRIMARY KEY AUTOINCREMENT, coins INTEGER NOT NULL, taken INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS paper_grumbles (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, taken INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS paper_reviews (account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, at INTEGER NOT NULL);
  `);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);

  function atomic(change) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = change() || { ok: true };
      db.exec(result.error ? 'ROLLBACK' : 'COMMIT');
      return result;
    } catch (failure) {
      db.exec('ROLLBACK');
      throw failure;
    }
  }

  run('INSERT OR IGNORE INTO paper (id, purse) VALUES (1, ?)', START_PURSE);

  // A share is a thing in the backpack, so that it can be sold at the square. It is never in the shop.
  // Made when the first one is bought.
  function shareItem() {
    const { item_id: made } = state();
    if (made) return made;
    const item = run(`INSERT INTO items (name, description, movements, price, stock, removed) VALUES (?, ?, '[]', 1, 0, 1)`,
      SHARE_NAME, 'One tenth of the paper. Its owner may send a review to the workshop.').lastInsertRowid;
    run('UPDATE paper SET item_id = ?', item);
    return item;
  }

  // Where reviews wait: Liberiet, her workplace. Added when the first one is sent, or if the owner removed it.
  function workshop() {
    const kept = get('SELECT p.id FROM places p JOIN paper ON paper.place_id = p.id WHERE p.removed = 0');
    if (kept) return kept.id;
    const place = run('INSERT INTO places (name, lat, lon, spots) VALUES (?, ?, ?, 0)', 'Liberiet', ...LIBERIET).lastInsertRowid;
    run('UPDATE paper SET place_id = ?', place);
    return place;
  }

  const state = () => get('SELECT * FROM paper');
  const subscribers = () => get('SELECT count(*) AS n FROM paper_subs').n;
  const sold = () => get('SELECT count(*) AS n FROM bought WHERE item_id = ? AND account_id IS NOT NULL', state().item_id).n;
  const holds = (id) => get('SELECT count(*) AS n FROM bought WHERE item_id = ? AND account_id = ?', state().item_id, id).n;
  const pay = (id, coins) => run('UPDATE accounts SET coins = coins - ? WHERE id = ? AND coins >= ?', coins, id, coins).changes === 1;
  const spent = (coins, now) => run("INSERT INTO coin_log VALUES (?, 'spent', ?)", now, coins);

  // One week: subscribers pay, those who paid get the issue, and she gets what the purse can bear.
  function settleWeek(week, issueId, now) {
    let { purse } = state();
    let paying = 0;
    for (const { account_id: id } of all('SELECT account_id FROM paper_subs')) {
      if (!pay(id, FEE)) continue;
      spent(FEE, now);
      paying += 1;
      purse += FEE;
      if (issueId) run('INSERT INTO paper_got VALUES (?, ?)', issueId, id);
    }
    const salary = Math.min(wage(paying), purse);
    if (salary) run('INSERT INTO paper_salary (coins) VALUES (?)', salary);
    if (!issueId && paying) run('INSERT INTO paper_grumbles (text) VALUES (?)', GRUMBLE);
    run('UPDATE paper SET purse = ?, settled = ?', purse - salary, week);
  }

  // Weeks that ended without an issue. The count starts with the first subscriber or issue.
  function catchUp(now) {
    const { settled } = state();
    if (settled === null) return;
    for (let week = settled + 1; week < weekOf(now); week += 1) settleWeek(week, null, now);
  }

  const begin = (now) => run('UPDATE paper SET settled = ? WHERE settled IS NULL', weekOf(now) - 1);

  return {
    settle(now = Date.now()) {
      return atomic(() => { catchUp(now); });
    },

    isShare: (itemId) => Number.isInteger(itemId) && itemId === state().item_id,

    read(viewer, now = Date.now()) {
      atomic(() => { catchUp(now); });
      const { purse } = state();
      const owned = viewer ? holds(viewer) : 0;
      const last = viewer ? get('SELECT at FROM paper_reviews WHERE account_id = ?', viewer)?.at : undefined;
      return {
        fee: FEE,
        subscribers: subscribers(),
        standing: standing(purse, subscribers()),
        shares: { price: sharePrice(purse), left: Math.max(0, SHARES - sold()), total: SHARES, owned },
        subscribed: Boolean(viewer && get('SELECT 1 FROM paper_subs WHERE account_id = ?', viewer)),
        reviewFrom: owned && last ? last + REVIEW_DAYS * DAY : null,
        issues: viewer ? all(`SELECT i.id, i.at, i.title, i.body AS text FROM paper_issues i JOIN paper_got g ON g.issue_id = i.id
          WHERE g.account_id = ? ORDER BY i.at DESC LIMIT 20`, viewer).map((i) => ({ ...i })) : []
      };
    },

    subscribe(id, on, now = Date.now()) {
      return atomic(() => {
        catchUp(now);
        if (on) {
          begin(now);
          run('INSERT OR IGNORE INTO paper_subs VALUES (?)', id);
        } else run('DELETE FROM paper_subs WHERE account_id = ?', id);
        return undefined;
      });
    },

    // "price" is what the buyer saw. The coins go into the paper's purse.
    buyShare(id, price, now = Date.now()) {
      return atomic(() => {
        catchUp(now);
        if (sold() >= SHARES) return { error: 'All shares are taken. Look at the square.' };
        if (sharePrice(state().purse) !== price) return { error: 'The price has changed. Look again.' };
        if (!pay(id, price)) return { error: 'You do not have enough coins.' };
        spent(price, now);
        run('INSERT INTO bought (item_id, account_id, paid, at) VALUES (?, ?, ?, ?)', shareItem(), id, price, now);
        run('UPDATE paper SET purse = purse + ?', price);
        return undefined;
      });
    },

    // A shareholder's letter to the workshop. It waits at Liberiet like any letter.
    review(id, words, now = Date.now()) {
      const clean = typeof words === 'string' ? words.trim() : '';
      if (!clean || clean.length > REVIEW_MAX) return { error: `A review is 1 to ${REVIEW_MAX} characters.` };
      return atomic(() => {
        if (!holds(id)) return { error: 'Only those who own a share can send a review.' };
        const last = get('SELECT at FROM paper_reviews WHERE account_id = ?', id)?.at;
        if (last && now - last < REVIEW_DAYS * DAY) return { error: 'One review every other week.' };
        const sender = get('SELECT display_name, world_level FROM accounts WHERE id = ?', id);
        run(`INSERT INTO letters (account_id, from_name, from_level, place_id, text, secret, sent_at) VALUES (?, ?, ?, ?, ?, 0, ?)`,
          id, sender.display_name, sender.world_level, workshop(), clean, now);
        run('INSERT INTO paper_reviews VALUES (?, ?) ON CONFLICT (account_id) DO UPDATE SET at = excluded.at', id, now);
        return undefined;
      });
    },

    // What Gerda-Server sent. A broken issue is skipped: the log must still get through.
    fromPi({ paper, salaryTaken, grumblesTaken }, now = Date.now()) {
      return atomic(() => {
        for (const id of Array.isArray(salaryTaken) ? salaryTaken.filter(whole) : []) run('UPDATE paper_salary SET taken = 1 WHERE id = ?', id);
        for (const id of Array.isArray(grumblesTaken) ? grumblesTaken.filter(whole) : []) run('UPDATE paper_grumbles SET taken = 1 WHERE id = ?', id);
        catchUp(now);
        const text = (v, max) => typeof v === 'string' && v.trim() && v.length <= max;
        if (paper && text(paper.id, 64) && text(paper.title, 200) && text(paper.text, MAX_ISSUE)) {
          const week = weekOf(now);
          begin(now);
          // At most one issue a week, and one that is sent again changes nothing.
          if (!get('SELECT 1 FROM paper_issues WHERE id = ? OR week = ?', paper.id, week)) {
            run('INSERT INTO paper_issues VALUES (?, ?, ?, ?, ?)', paper.id, now, week, paper.title.trim(), paper.text.trim());
            settleWeek(week, paper.id, now);
          }
        } else if (paper !== undefined) console.warn('Paper: a broken issue was skipped');
        return undefined;
      });
    },

    forPi() {
      return {
        salary: all('SELECT id, coins FROM paper_salary WHERE taken = 0 ORDER BY id').map((r) => ({ ...r })),
        grumbles: all('SELECT id, text FROM paper_grumbles WHERE taken = 0 ORDER BY id').map((r) => ({ ...r }))
      };
    },

    // For tests.
    purse: () => state().purse,

    close() { db.close(); }
  };
}

module.exports = { openPaper, wage, sharePrice, standing, weekOf };
