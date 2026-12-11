'use strict';
// Life among the citizens: letters, places, the square, coins, levels, rankings and the economy.
const { DatabaseSync } = require('node:sqlite');
const { openLooks } = require('./looks');

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const OFFER_DAYS = 3;
const LETTER_MAX = 500;
const OWNER_LEVEL = 11;
// Stalls there is room for at a place until the owner says otherwise.
const SPOTS = 5;
// Points needed for world level 1 to 10.
const THRESHOLDS = [0, 10, 25, 50, 80, 120, 170, 230, 300, 400];
const POINTS = { visit: 1, letter: 2, gift: 3 };

// What a stall can look like. Chosen from lists only, so no member's own words ever reach Gerda.
const STALL_PARTS = {
  table: ['wood', 'stone', 'woven branches'],
  roof: ['cloth', 'straw', 'wood', 'none'],
  cloth: ['red', 'blue', 'green', 'yellow', 'brown', 'undyed'],
  ornament: ['flowers', 'ribbons', 'lantern', 'sign', 'none']
};

const levelFor = (points) => THRESHOLDS.filter((needed) => points >= needed).length;
const weeklyCoins = (level) => 1 + Math.ceil(level / 2);
const graceDays = (level) => 14 + 7 * level;
const lifeMonths = (peak) => 3 + (peak - 1);
const letterPrice = (sent, step, max) => Math.min(max, 1 + Math.floor(sent / step));
const dayOf = (time) => new Date(time).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

const whole = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const text = (value, max) => (typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null);

function addColumn(db, table, name, definition) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    return true;
  }
  return false;
}

// Brings the database of an earlier version up to date. Accounts and shop must exist first.
function migrate(db) {
  db.exec('BEGIN IMMEDIATE');
  if (addColumn(db, 'accounts', 'points', 'INTEGER NOT NULL DEFAULT 0')) {
    // Keep the level an account already has.
    const set = db.prepare('UPDATE accounts SET points = ? WHERE world_level = ?');
    THRESHOLDS.forEach((points, i) => set.run(points, i + 1));
  }
  if (addColumn(db, 'accounts', 'peak_level', 'INTEGER NOT NULL DEFAULT 1')) db.exec('UPDATE accounts SET peak_level = world_level');
  if (addColumn(db, 'accounts', 'last_visit', 'INTEGER NOT NULL DEFAULT 0')) db.exec('UPDATE accounts SET last_visit = last_login_at');
  addColumn(db, 'accounts', 'last_payout', 'INTEGER NOT NULL DEFAULT 0');
  addColumn(db, 'accounts', 'decayed', 'INTEGER NOT NULL DEFAULT 0');
  // The level at the last visit decides how long an absence is free.
  if (addColumn(db, 'accounts', 'visit_level', 'INTEGER NOT NULL DEFAULT 1')) db.exec('UPDATE accounts SET visit_level = world_level');
  // Where an owned thing is: in the backpack, listed at the square or sent to Gerda.
  addColumn(db, 'bought', 'state', "TEXT NOT NULL DEFAULT 'bag'");
  db.exec(`
    CREATE TABLE IF NOT EXISTS coin_log (at INTEGER NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS places (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
      radius INTEGER NOT NULL DEFAULT 20, removed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS letters (
      id INTEGER PRIMARY KEY,
      account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      from_name TEXT,
      from_level INTEGER,
      place_id INTEGER NOT NULL REFERENCES places(id),
      text TEXT NOT NULL,
      secret INTEGER NOT NULL DEFAULT 0,
      gift_id INTEGER REFERENCES bought(id),
      sent_at INTEGER NOT NULL,
      found_at INTEGER,
      removed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS listings (
      id INTEGER PRIMARY KEY,
      unit_id INTEGER NOT NULL REFERENCES bought(id),
      seller_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      price INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS offers (
      id INTEGER PRIMARY KEY,
      listing_id INTEGER NOT NULL REFERENCES listings(id),
      buyer_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS stalls (
      account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      place_id INTEGER NOT NULL REFERENCES places(id),
      desk TEXT NOT NULL, roof TEXT NOT NULL, cloth TEXT NOT NULL, ornament TEXT NOT NULL
    );
  `);
  addColumn(db, 'places', 'spots', `INTEGER NOT NULL DEFAULT ${SPOTS}`);
  // Stalls made before there were spots get the first free one at their place.
  if (addColumn(db, 'stalls', 'spot', 'INTEGER')) {
    const next = new Map();
    for (const { account_id: id, place_id: at } of db.prepare('SELECT account_id, place_id FROM stalls ORDER BY account_id').all()) {
      next.set(at, (next.get(at) || 0) + 1);
      if (next.get(at) <= SPOTS) db.prepare('UPDATE stalls SET spot = ? WHERE account_id = ?').run(next.get(at), id);
    }
  }
  // A thing she longs for, bought whole and sent with a letter. "paid" is what it cost.
  addColumn(db, 'letters', 'longing_id', 'TEXT');
  addColumn(db, 'letters', 'longing_name', 'TEXT');
  addColumn(db, 'letters', 'paid', 'INTEGER');
  db.exec(`CREATE TABLE IF NOT EXISTS coin_gifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    longing_id TEXT NOT NULL,
    account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
    from_name TEXT NOT NULL,
    amount INTEGER NOT NULL,
    day TEXT NOT NULL,
    taken INTEGER NOT NULL DEFAULT 0
  )`);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS stall_spot ON stalls (place_id, spot)');
  // The two places to begin with. Added once, so removing them is final.
  if (!db.prepare("SELECT 1 FROM settings WHERE key = 'seeded'").get()) {
    const add = db.prepare('INSERT INTO places (name, lat, lon) VALUES (?, ?, ?)');
    add.run('The cathedral', 55.7040, 13.1936);
    add.run('The market square', 55.7027, 13.1927);
    db.prepare("INSERT INTO settings VALUES ('seeded', '1')").run();
  }
  db.exec('COMMIT');
}

function openTown(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 3000; PRAGMA foreign_keys = ON;');
  migrate(db);
  const looks = openLooks(db);

  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const account = (id) => get('SELECT * FROM accounts WHERE id = ?', id);

  // Runs the change as one piece. Returning { error } undoes it.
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

  const note = (kind, amount, now) => { if (amount) run('INSERT INTO coin_log VALUES (?, ?, ?)', now, kind, amount); };
  const give = (id, coins) => run('UPDATE accounts SET coins = coins + ? WHERE id = ?', coins, id);
  const take = (id, coins) => run('UPDATE accounts SET coins = coins - ? WHERE id = ? AND coins >= ?', coins, id, coins).changes === 1;

  const setting = (key, fallback) => {
    const row = get('SELECT value FROM settings WHERE key = ?', key);
    return row ? JSON.parse(row.value) : fallback;
  };
  const save = (key, value) => run(`INSERT INTO settings VALUES (?, ?)
    ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, JSON.stringify(value));

  /* Levels */

  // Takes the points that a long absence costs. Never touches the owner.
  function settle(row, now) {
    if (row.world_level === OWNER_LEVEL) return row;
    const idle = now - (row.last_visit || row.created_at) - graceDays(row.visit_level) * DAY;
    const weeks = Math.floor(idle / WEEK);
    if (weeks <= row.decayed) return row;
    const points = Math.max(0, row.points - 10 * (weeks - row.decayed));
    run('UPDATE accounts SET points = ?, world_level = ?, decayed = ? WHERE id = ?', points, levelFor(points), weeks, row.id);
    return account(row.id);
  }

  function addPoints(id, points) {
    const row = account(id);
    if (row.world_level === OWNER_LEVEL) return;
    const total = row.points + points;
    const level = levelFor(total);
    run('UPDATE accounts SET points = ?, world_level = ?, visit_level = ?, peak_level = max(peak_level, ?) WHERE id = ?',
      total, level, level, level, id);
  }

  /* The square */

  const refund = (listingId, status) => {
    for (const offer of all("SELECT * FROM offers WHERE listing_id = ? AND status = 'pending'", listingId)) {
      if (offer.buyer_id) give(offer.buyer_id, offer.amount);
      run('UPDATE offers SET status = ? WHERE id = ?', status, offer.id);
    }
  };

  const sell = (listing, buyerId, amount) => {
    if (listing.seller_id) give(listing.seller_id, amount);
    run("UPDATE bought SET account_id = ?, state = 'bag' WHERE id = ?", buyerId, listing.unit_id);
    run("UPDATE listings SET status = 'sold' WHERE id = ?", listing.id);
    refund(listing.id, 'declined');
  };

  const expire = (now) => {
    for (const offer of all("SELECT * FROM offers WHERE status = 'pending' AND at <= ?", now - OFFER_DAYS * DAY)) {
      if (offer.buyer_id) give(offer.buyer_id, offer.amount);
      run("UPDATE offers SET status = 'expired' WHERE id = ?", offer.id);
    }
  };

  const openListing = (id) => get("SELECT * FROM listings WHERE id = ? AND status = 'open'", id);
  const unitInBag = (owner, item) => get("SELECT id FROM bought WHERE account_id = ? AND item_id = ? AND state = 'bag' ORDER BY id", owner, item);

  // Ends everything an account has going at the square, then removes it.
  function drop(id, now) {
    for (const listing of all("SELECT * FROM listings WHERE seller_id = ? AND status = 'open'", id)) {
      refund(listing.id, 'declined');
      run("UPDATE listings SET status = 'withdrawn' WHERE id = ?", listing.id);
    }
    for (const offer of all("SELECT * FROM offers WHERE buyer_id = ? AND status = 'pending'", id)) {
      give(id, offer.amount);
      run("UPDATE offers SET status = 'withdrawn' WHERE id = ?", offer.id);
    }
    const row = account(id);
    if (!row) return false;
    note('gone', row.coins, now);
    run('DELETE FROM accounts WHERE id = ?', id);
    return true;
  }

  /* Letters */

  const priceNow = (now) => letterPrice(
    get('SELECT count(*) AS n FROM letters WHERE sent_at > ?', now - DAY).n,
    setting('letterStep', 10), setting('letterMax', 4));

  const LETTERS = `SELECT l.*, p.name AS place, i.name AS gift, i.description AS gift_description, i.movements AS gift_movements
    FROM letters l JOIN places p ON p.id = l.place_id
    LEFT JOIN bought b ON b.id = l.gift_id LEFT JOIN items i ON i.id = b.item_id`;
  const view = (l) => ({
    id: l.id, from: l.from_name, level: l.from_level, place: l.place, text: l.text, gift: l.gift || l.longing_name,
    sentAt: l.sent_at, foundAt: l.found_at
  });

  function addLetter(sender, placeId, words, secret, giftId, now) {
    return Number(run(`INSERT INTO letters (account_id, from_name, from_level, place_id, text, secret, gift_id, sent_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    sender?.id ?? null, sender?.display_name ?? null, sender?.world_level ?? null, placeId, words, secret, giftId, now).lastInsertRowid);
  }

  const place = (id) => get('SELECT * FROM places WHERE id = ? AND removed = 0', id);

  // A stall at a removed place is not shown until its owner chooses a new one.
  const stallRows = () => all(`SELECT s.*, p.name AS place, a.display_name AS owner, a.world_level AS level
    FROM stalls s JOIN places p ON p.id = s.place_id AND p.removed = 0 JOIN accounts a ON a.id = s.account_id
    WHERE s.spot IS NOT NULL ORDER BY a.display_name`);
  const stallParts = (s) => ({ table: s.desk, roof: s.roof, cloth: s.cloth, ornament: s.ornament });

  return {
    // Called when a signed-in citizen opens the site.
    visit(id, now = Date.now()) {
      return atomic(() => {
        let row = account(id);
        if (!row) return undefined;
        row = settle(row, now);
        if (dayOf(row.last_visit) !== dayOf(now) || row.last_payout === 0) addPoints(id, POINTS.visit);
        run('UPDATE accounts SET last_visit = ?, decayed = 0, visit_level = world_level WHERE id = ?', now, id);
        if (now - row.last_payout >= WEEK) {
          const coins = weeklyCoins(account(id).world_level);
          give(id, coins);
          note('new', coins, now);
          run('UPDATE accounts SET last_payout = ? WHERE id = ?', now, id);
        }
        return undefined;
      });
    },

    // Run now and then: old offers, sinking levels and unused accounts.
    tidy(now = Date.now()) {
      return atomic(() => {
        expire(now);
        for (let row of all('SELECT * FROM accounts')) {
          row = settle(row, now);
          if (row.world_level !== OWNER_LEVEL && now - (row.last_visit || row.created_at) > lifeMonths(row.peak_level) * MONTH) drop(row.id, now);
        }
      });
    },

    // Admin: gives or takes coins. A purse never goes below zero.
    addCoins(id, coins, now = Date.now()) {
      const row = account(id);
      if (!row) return false;
      const change = Math.max(-row.coins, coins);
      give(id, change);
      note(change > 0 ? 'new' : 'gone', Math.abs(change), now);
      return true;
    },

    setLevel(id, level) {
      const points = level === OWNER_LEVEL ? 0 : THRESHOLDS[level - 1];
      return run(`UPDATE accounts SET world_level = ?, visit_level = ?, points = ?, peak_level = max(peak_level, ?), decayed = 0
        WHERE id = ?`, level, level, points, level, id).changes === 1;
    },

    removeAccount(id, now = Date.now()) {
      return atomic(() => (drop(id, now) ? undefined : { error: 'No such account' })).ok === true;
    },

    /* Letters */

    letters(viewer, now = Date.now()) {
      return {
        price: priceNow(now),
        places: all('SELECT id, name FROM places WHERE removed = 0 ORDER BY name'),
        found: all(`${LETTERS} WHERE l.secret = 0 AND l.removed = 0 AND l.found_at IS NOT NULL
          ORDER BY l.found_at DESC LIMIT 50`).map(view),
        mine: viewer ? all(`${LETTERS} WHERE l.account_id = ? AND l.secret = 0 AND l.removed = 0
          ORDER BY l.sent_at DESC LIMIT 50`, viewer).map(view) : []
      };
    },

    // "price" is what the sender saw.
    send(sender, data, now = Date.now()) {
      const words = text(data.text, LETTER_MAX);
      if (!words) return { error: `A letter is 1 to ${LETTER_MAX} characters.` };
      return atomic(() => {
        if (!place(data.place)) return { error: 'Choose a place.' };
        const price = priceNow(now);
        if (data.price !== price) return { error: 'The price has changed. Look again.' };
        if (!take(sender, price)) return { error: 'You do not have enough coins.' };
        note('spent', price, now);
        let gift = null;
        // "thing" is something she longs for, bought here and now.
        const { thing } = data;
        if (thing) {
          if (get('SELECT 1 FROM letters WHERE longing_id = ? AND found_at IS NULL AND removed = 0', thing.id)) {
            return { error: 'Someone has already sent it to her.' };
          }
          if (!take(sender, thing.price)) return { error: 'You do not have enough coins.' };
          note('spent', thing.price, now);
        }
        if (data.gift !== null && data.gift !== undefined) {
          gift = unitInBag(sender, data.gift)?.id;
          if (!gift) return { error: 'You do not have that thing.' };
          run("UPDATE bought SET state = 'sent' WHERE id = ?", gift);
        }
        const letter = addLetter(account(sender), data.place, words, 0, gift, now);
        if (thing) run('UPDATE letters SET longing_id = ?, longing_name = ?, paid = ? WHERE id = ?', thing.id, thing.text, thing.price, letter);
        addPoints(sender, POINTS.letter + (gift || thing ? POINTS.gift : 0));
        return undefined;
      });
    },

    /* Coins for what she longs for */

    // "wishes" is what Gerda-Server last sent: longings, the daily limit and whether she understands trade.
    longings(wishes, now = Date.now()) {
      const used = get('SELECT coalesce(sum(amount), 0) AS n FROM coin_gifts WHERE day = ?', dayOf(now)).n;
      return {
        wants: wishes.wants.map(({ id, text }) => ({ id, text })),
        trade: wishes.trade,
        left: Math.max(0, wishes.coinLimit - used),
        longings: wishes.longings.map((l) => (l.kind !== 'save' ? l : {
          ...l,
          onTheWay: get('SELECT coalesce(sum(amount), 0) AS n FROM coin_gifts WHERE longing_id = ? AND taken = 0', l.id).n,
          sent: Boolean(get('SELECT 1 FROM letters WHERE longing_id = ? AND found_at IS NULL AND removed = 0', l.id)),
          givers: all(`SELECT a.display_name AS name, a.world_level AS level FROM coin_gifts g JOIN accounts a ON a.id = g.account_id
            WHERE g.longing_id = ? GROUP BY a.id ORDER BY min(g.id)`, l.id)
        }))
      };
    },

    giveCoins(giver, wishes, longingId, amount, now = Date.now()) {
      if (!whole(amount, 1, 1000)) return { error: 'Give at least 1 coin.' };
      if (!wishes.trade) return { error: 'She does not understand trading yet.' };
      const longing = wishes.longings.find((l) => l.id === longingId && l.kind === 'save');
      if (!longing) return { error: 'She no longer longs for that.' };
      return atomic(() => {
        const used = get('SELECT coalesce(sum(amount), 0) AS n FROM coin_gifts WHERE day = ?', dayOf(now)).n;
        const left = Math.max(0, wishes.coinLimit - used);
        if (amount > left) return { error: left ? `There is only room for ${left} more today.` : 'No more coins can be given today.' };
        if (!take(giver, amount)) return { error: 'You do not have enough coins.' };
        note('spent', amount, now);
        run('INSERT INTO coin_gifts (longing_id, account_id, from_name, amount, day) VALUES (?, ?, ?, ?, ?)',
          longingId, giver, account(giver).display_name, amount, dayOf(now));
        return undefined;
      });
    },

    /* Looks */

    lookOptions: (id) => looks.options(id),
    saveLook: (id, data) => looks.save(id, data),

    /* Stalls */

    stalls(viewer) {
      const rows = stallRows();
      const mine = rows.find((s) => s.account_id === viewer);
      // Free spots, counting the viewer's own as free so it can be kept.
      const free = ({ id, spots }) => {
        const taken = new Set(rows.filter((s) => s.place_id === id && s !== mine).map((s) => s.spot));
        const own = mine?.place_id === id ? mine.spot : 0;
        return Array.from({ length: Math.max(spots, own) }, (_, i) => i + 1)
          .filter((n) => !taken.has(n) && (n <= spots || n === own));
      };
      return {
        parts: STALL_PARTS,
        places: all('SELECT id, name, spots FROM places WHERE removed = 0 ORDER BY name')
          .filter((p) => p.spots > 0 || mine?.place_id === p.id)
          .map((p) => ({ id: p.id, name: p.name, free: free(p) })),
        mine: mine ? { place: mine.place_id, spot: mine.spot, ...stallParts(mine) } : null,
        stalls: rows.map((s) => ({ owner: s.owner, level: s.level, place: s.place, spot: s.spot, mine: s === mine, ...stallParts(s), look: looks.of(s.account_id) }))
      };
    },

    saveStall(owner, data) {
      for (const [part, allowed] of Object.entries(STALL_PARTS)) {
        if (!allowed.includes(data[part])) return { error: `Choose ${part === 'cloth' ? 'a colour' : `a ${part}`}.` };
      }
      return atomic(() => {
        const at = place(data.place);
        if (!at) return { error: 'Choose a place.' };
        const own = get('SELECT place_id, spot FROM stalls WHERE account_id = ?', owner);
        // A spot you already have stays yours, even if the place now has room for fewer.
        const keeping = own?.place_id === at.id && own.spot === data.spot;
        if (!keeping && !whole(data.spot, 1, at.spots)) return { error: 'Choose a spot.' };
        if (get('SELECT 1 FROM stalls WHERE place_id = ? AND spot = ? AND account_id <> ?', at.id, data.spot, owner)) {
          return { error: 'That spot is taken. Choose another.' };
        }
        run(`INSERT INTO stalls (account_id, place_id, spot, desk, roof, cloth, ornament) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (account_id) DO UPDATE SET place_id = excluded.place_id, spot = excluded.spot,
          desk = excluded.desk, roof = excluded.roof, cloth = excluded.cloth, ornament = excluded.ornament`,
        owner, at.id, data.spot, data.table, data.roof, data.cloth, data.ornament);
        return undefined;
      });
    },

    /* The square */

    sellItem(seller, item, price, now = Date.now()) {
      if (!whole(price, 1, 1000)) return { error: 'Price: 1 to 1000' };
      return atomic(() => {
        const unit = unitInBag(seller, item);
        if (!unit) return { error: 'You do not have that thing.' };
        run("UPDATE bought SET state = 'listed' WHERE id = ?", unit.id);
        run('INSERT INTO listings (unit_id, seller_id, price, at) VALUES (?, ?, ?, ?)', unit.id, seller, price, now);
        return undefined;
      });
    },

    // At or above the price it is sold at once, for the whole offer. Below it, the seller decides.
    offer(buyer, listingId, amount, now = Date.now()) {
      if (!whole(amount, 1, 100000)) return { error: 'Offer at least 1 coin.' };
      return atomic(() => {
        expire(now);
        const listing = openListing(listingId);
        if (!listing) return { error: 'It is no longer for sale.' };
        if (listing.seller_id === buyer) return { error: 'That is your own stall.' };
        // A new offer replaces the buyer's earlier one.
        for (const old of all("SELECT * FROM offers WHERE listing_id = ? AND buyer_id = ? AND status = 'pending'", listingId, buyer)) {
          give(buyer, old.amount);
          run("UPDATE offers SET status = 'withdrawn' WHERE id = ?", old.id);
        }
        if (!take(buyer, amount)) return { error: 'You do not have enough coins.' };
        if (amount >= listing.price) {
          sell(listing, buyer, amount);
          return { ok: true, bought: true };
        }
        run('INSERT INTO offers (listing_id, buyer_id, amount, at) VALUES (?, ?, ?, ?)', listingId, buyer, amount, now);
        return { ok: true, bought: false };
      });
    },

    answer(seller, offerId, accept, now = Date.now()) {
      return atomic(() => {
        expire(now);
        const offer = get("SELECT * FROM offers WHERE id = ? AND status = 'pending'", offerId);
        const listing = offer && openListing(offer.listing_id);
        if (!listing || listing.seller_id !== seller) return { error: 'That offer is gone.' };
        if (accept) {
          run("UPDATE offers SET status = 'accepted' WHERE id = ?", offer.id);
          sell(listing, offer.buyer_id, offer.amount);
        } else {
          if (offer.buyer_id) give(offer.buyer_id, offer.amount);
          run("UPDATE offers SET status = 'declined' WHERE id = ?", offer.id);
        }
        return undefined;
      });
    },

    // The seller takes the thing home.
    withdraw(seller, listingId) {
      return atomic(() => {
        const listing = openListing(listingId);
        if (!listing || listing.seller_id !== seller) return { error: 'It is no longer for sale.' };
        refund(listing.id, 'declined');
        run("UPDATE listings SET status = 'withdrawn' WHERE id = ?", listing.id);
        run("UPDATE bought SET state = 'bag' WHERE id = ?", listing.unit_id);
        return undefined;
      });
    },

    // The buyer takes the offer back.
    retract(buyer, offerId) {
      return atomic(() => {
        const offer = get("SELECT * FROM offers WHERE id = ? AND buyer_id = ? AND status = 'pending'", offerId, buyer);
        if (!offer) return { error: 'That offer is gone.' };
        give(buyer, offer.amount);
        run("UPDATE offers SET status = 'withdrawn' WHERE id = ?", offer.id);
        return undefined;
      });
    },

    square(viewer, now = Date.now()) {
      atomic(() => expire(now));
      return all(`SELECT l.id, l.price, l.seller_id, a.display_name AS seller, i.name, i.description
        FROM listings l JOIN accounts a ON a.id = l.seller_id JOIN bought b ON b.id = l.unit_id JOIN items i ON i.id = b.item_id
        WHERE l.status = 'open' ORDER BY a.display_name, l.id`).map((l) => {
        const mine = l.seller_id === viewer;
        const offers = all(`SELECT o.id, o.amount, o.buyer_id, a.display_name AS buyer FROM offers o
          LEFT JOIN accounts a ON a.id = o.buyer_id WHERE o.listing_id = ? AND o.status = 'pending' ORDER BY o.amount DESC`, l.id);
        const yours = offers.find((o) => o.buyer_id === viewer);
        return {
          id: l.id, seller: l.seller, name: l.name, description: l.description, price: l.price, mine,
          yourOffer: yours ? { id: yours.id, amount: yours.amount } : null,
          offers: mine ? offers.map((o) => ({ id: o.id, buyer: o.buyer, amount: o.amount })) : []
        };
      });
    },

    /* Rankings and economy */

    members() {
      return all(`SELECT a.display_name, a.world_level, a.gerda_step, a.created_at,
          (SELECT count(*) + count(l.gift_id) + count(l.longing_id) FROM letters l WHERE l.account_id = a.id AND l.secret = 0 AND l.removed = 0) AS interactions
        FROM accounts a WHERE a.points > 0 OR a.world_level = ?`, OWNER_LEVEL).map((a) => ({
        name: a.display_name, worldLevel: a.world_level, gerdaStep: a.gerda_step, since: a.created_at, interactions: a.interactions
      }));
    },

    // The last 8 weeks, oldest first. Coins held for offers still count as in circulation.
    economy(now = Date.now()) {
      let total = get('SELECT coalesce(sum(coins), 0) AS n FROM accounts').n
        + get("SELECT coalesce(sum(amount), 0) AS n FROM offers WHERE status = 'pending' AND buyer_id IS NOT NULL").n;
      const weeks = [];
      for (let back = 0; back < 8; back += 1) {
        const end = now - back * WEEK;
        const sum = (kind) => get('SELECT coalesce(sum(amount), 0) AS n FROM coin_log WHERE kind = ? AND at > ? AND at <= ?',
          kind, end - WEEK, end).n;
        const week = { new: sum('new'), spent: sum('spent'), total };
        total -= week.new - week.spent - sum('gone');
        weeks.unshift(week);
      }
      return weeks;
    },

    /* Gerda-Server */

    // What waits for her. Sent every time until the Pi says it is found.
    forPi() {
      return {
        places: all(`SELECT id, name, lat, lon, radius FROM places p WHERE removed = 0
          OR EXISTS (SELECT 1 FROM letters l WHERE l.place_id = p.id AND l.found_at IS NULL AND l.removed = 0)`),
        coins: all('SELECT id, longing_id AS longingId, amount, from_name AS "from" FROM coin_gifts WHERE taken = 0 ORDER BY id')
          .map((c) => ({ ...c })),
        letters: all(`${LETTERS} WHERE l.found_at IS NULL AND l.removed = 0 ORDER BY l.id`).map((l) => ({
          id: l.id, placeId: l.place_id, text: l.text, from: l.from_name, level: l.from_level, secret: Boolean(l.secret),
          gift: l.longing_id ? { name: l.longing_name, longingId: l.longing_id }
            : l.gift ? { name: l.gift, description: l.gift_description, movements: JSON.parse(l.gift_movements) } : null
        })),
        stalls: stallRows().map((s) => ({ id: s.account_id, placeId: s.place_id, spot: s.spot, owner: s.owner, level: s.level, ...stallParts(s), look: looks.of(s.account_id) }))
      };
    },

    // Letters she has found, and places she often visits. Returns what is wrong, or null.
    fromPi({ found = [], places, coinsTaken = [] }, now = Date.now()) {
      if (!Array.isArray(coinsTaken) || !coinsTaken.every((id) => whole(id, 1, Number.MAX_SAFE_INTEGER))) return 'coinsTaken must be a list of coin numbers';
      if (!Array.isArray(found) || !found.every((id) => whole(id, 1, Number.MAX_SAFE_INTEGER))) return 'found must be a list of letter numbers';
      if (places !== undefined) {
        const good = Array.isArray(places) && places.length <= 20 && places.every((p) => p && Number.isFinite(p.lat)
          && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && whole(p.visits, 1, 1000000));
        if (!good) return 'places must be at most 20 of { lat, lon, visits }';
        save('suggestions', places.map(({ lat, lon, visits }) => ({ lat, lon, visits })));
      }
      for (const id of coinsTaken) run('UPDATE coin_gifts SET taken = 1 WHERE id = ?', id);
      for (const id of found) run('UPDATE letters SET found_at = ? WHERE id = ? AND found_at IS NULL', now, id);
      return null;
    },

    /* Admin */

    admin(now = Date.now()) {
      return {
        places: all('SELECT id, name, lat, lon, radius, spots FROM places WHERE removed = 0 ORDER BY name'),
        suggestions: setting('suggestions', []),
        letters: all(`${LETTERS} WHERE l.removed = 0 ORDER BY l.sent_at DESC LIMIT 200`)
          .map((l) => ({ ...view(l), secret: Boolean(l.secret) })),
        settings: { step: setting('letterStep', 10), max: setting('letterMax', 4), price: priceNow(now) }
      };
    },

    // Adds a place, or changes the one with this id.
    savePlace(data) {
      const name = text(data.name, 40);
      const { lat, lon, radius, id, spots } = data;
      if (!name) return { error: 'Name: 1 to 40 characters' };
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return { error: 'Coordinates like 55.7040, 13.1936' };
      if (!whole(radius, 1, 1000)) return { error: 'Distance: 1 to 1000 metres' };
      if (spots !== undefined && !whole(spots, 0, 100)) return { error: 'Stall spots: 0 to 100' };
      if (id === null || id === undefined) {
        run('INSERT INTO places (name, lat, lon, radius, spots) VALUES (?, ?, ?, ?, ?)', name, lat, lon, radius, spots ?? SPOTS);
        return { ok: true };
      }
      const done = run('UPDATE places SET name = ?, lat = ?, lon = ?, radius = ?, spots = coalesce(?, spots) WHERE id = ? AND removed = 0',
        name, lat, lon, radius, spots ?? null, id);
      return done.changes ? { ok: true } : { error: 'No such place' };
    },

    removePlace(id) {
      return run('UPDATE places SET removed = 1 WHERE id = ? AND removed = 0', id).changes ? { ok: true } : { error: 'No such place' };
    },

    // The owner's secret letter: free, with or without a citizen's name.
    secretLetter(data, now = Date.now()) {
      const words = text(data.text, LETTER_MAX);
      if (!words) return { error: `A letter is 1 to ${LETTER_MAX} characters.` };
      if (!place(data.place)) return { error: 'Choose a place.' };
      const sender = data.sender === null ? null : account(data.sender);
      if (data.sender !== null && !sender) return { error: 'No such account' };
      addLetter(sender, data.place, words, 1, null, now);
      return { ok: true };
    },

    // A thing that Gerda has not found yet goes back to its sender.
    removeLetter(id) {
      return atomic(() => {
        const letter = get('SELECT * FROM letters WHERE id = ? AND removed = 0', id);
        if (!letter) return { error: 'No such letter' };
        if (!letter.found_at && letter.gift_id) run("UPDATE bought SET state = 'bag' WHERE id = ?", letter.gift_id);
        // A longed-for thing that is not found is paid back. The letter itself is not.
        if (!letter.found_at && letter.paid && account(letter.account_id)) {
          give(letter.account_id, letter.paid);
          note('new', letter.paid, Date.now());
        }
        run('UPDATE letters SET removed = 1 WHERE id = ?', id);
        return undefined;
      });
    },

    saveSettings({ step, max }) {
      if (!whole(step, 1, 1000) || !whole(max, 1, 100)) return { error: 'Step: 1 to 1000. Highest price: 1 to 100.' };
      save('letterStep', step);
      save('letterMax', max);
      return { ok: true };
    },

    close() { db.close(); }
  };
}

module.exports = { openTown, levelFor, weeklyCoins, graceDays, lifeMonths, letterPrice, THRESHOLDS };
