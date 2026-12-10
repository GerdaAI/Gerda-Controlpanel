'use strict';
// What a citizen looks like: basic clothes follow the world level, the rest is chosen.
const OWNER_LEVEL = 11;
const MAX_WORN = 4;

const HAIR = ['black', 'dark brown', 'light brown', 'blond', 'red', 'grey'];
const LENGTHS = ['shaved', 'short', 'shoulder length', 'long', 'braid'];
const BUILDS = ['short', 'tall', 'slim', 'sturdy'];
const TYPES = ['hat', 'cloak', 'apron', 'bag', 'cane'];

// The level at which a colour for the clothes opens. Purple is the owner's alone.
const COLOURS = { undyed: 1, brown: 1, yellow: 3, green: 5, blue: 7, red: 9, purple: OWNER_LEVEL };

// [highest level, basic clothes]
const CLOTHES = [
  [2, 'a plain sack tunic tied with rope, barefoot'],
  [4, 'a whole woollen tunic and leather shoes'],
  [6, 'a belted tunic with a hood'],
  [8, 'a long gown with a border at the hem'],
  [9, 'a fine gown with a border and a short mantle'],
  [10, "a knight's surcoat with arms on the chest"],
  [OWNER_LEVEL, "a cardinal's robes"]
];
const outfit = (level) => CLOTHES.findIndex(([top]) => level <= top);
const colours = (level) => Object.keys(COLOURS).filter((colour) => COLOURS[colour] <= level);

// Shares the town's connection. Accounts, items and what is bought must already exist.
function openLooks(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS looks (
    account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    hair TEXT NOT NULL, length TEXT NOT NULL, build TEXT NOT NULL, colour TEXT NOT NULL, worn TEXT NOT NULL
  )`);

  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const levelOf = (id) => get('SELECT world_level FROM accounts WHERE id = ?', id)?.world_level;

  // The wearable things in the backpack. Something sold or sent is no longer here, so no longer worn.
  const owned = (id) => db.prepare(`SELECT DISTINCT i.id, i.name, i.wear, i.wear_level FROM bought b JOIN items i ON i.id = b.item_id
    WHERE b.account_id = ? AND b.state = 'bag' AND i.wear IS NOT NULL ORDER BY i.name, i.id`).all(id);

  // How a citizen looks right now, or null before they have chosen.
  function of(id) {
    const row = get('SELECT * FROM looks WHERE account_id = ?', id);
    if (!row) return null;
    const level = levelOf(id);
    const wanted = JSON.parse(row.worn);
    const worn = owned(id).filter((t) => wanted.includes(t.id) && t.wear_level <= level);
    return {
      level, outfit: outfit(level), clothes: CLOTHES[outfit(level)][1],
      hair: row.hair, length: row.length, build: row.build,
      // A colour can close again if the level sinks.
      colour: colours(level).includes(row.colour) ? row.colour : 'undyed',
      worn: worn.map((t) => ({ item: t.id, type: t.wear, name: t.name }))
    };
  }

  return {
    of,

    options(id) {
      const level = levelOf(id);
      return {
        level, outfit: outfit(level), clothes: CLOTHES[outfit(level)][1],
        hair: HAIR, length: LENGTHS, build: BUILDS, colour: colours(level), types: TYPES,
        wearables: owned(id).map((t) => ({ item: t.id, name: t.name, type: t.wear, from: t.wear_level, open: t.wear_level <= level })),
        mine: of(id)
      };
    },

    save(id, data) {
      if (!HAIR.includes(data.hair)) return { error: 'Choose a hair colour.' };
      if (!LENGTHS.includes(data.length)) return { error: 'Choose a hair length.' };
      if (!BUILDS.includes(data.build)) return { error: 'Choose a build.' };
      if (!colours(levelOf(id)).includes(data.colour)) return { error: 'Choose a colour for your clothes.' };
      const worn = Array.isArray(data.worn) ? data.worn : null;
      if (!worn || worn.length > MAX_WORN) return { error: `You can wear at most ${MAX_WORN} things.` };
      const mine = owned(id);
      const things = worn.map((item) => mine.find((t) => t.id === item));
      if (things.some((t) => !t || t.wear_level > levelOf(id))) return { error: 'You cannot wear that.' };
      if (new Set(things.map((t) => t.wear)).size !== things.length) return { error: 'Only one of each kind.' };
      db.prepare(`INSERT INTO looks VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (account_id) DO UPDATE SET hair = excluded.hair,
        length = excluded.length, build = excluded.build, colour = excluded.colour, worn = excluded.worn`)
        .run(id, data.hair, data.length, data.build, data.colour, JSON.stringify(worn));
      return { ok: true };
    }
  };
}

module.exports = { openLooks, TYPES };
