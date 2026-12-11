'use strict';

const TABS = [
  ['now', 'Now', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'],
  ['high', 'Highlights', '<path d="M5 4h14v16H5zM10 9l5 3-5 3z"/>'],
  ['map', 'Map', '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>'],
  ['paper', 'Paper', '<path d="M5 3h11l3 3v15H5zM8 9h8M8 13h8M8 17h5"/>'],
  ['log', 'Log', '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'],
  ['diary', 'Diary', '<path d="M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0 0 4h14v-4"/>'],
  ['int', 'Interests', '<path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.4 9.3l6-.7z"/>'],
  ['stall', 'Square', '<path d="M3 9l2-5h14l2 5M3 9h18M3 9c0 3 6 3 6 0 0 3 6 3 6 0 0 3 6 3 6 0M5 12v9h14v-9"/>'],
  ['shop', 'Shop', '<path d="M6 8h12l1 13H5zM9 8V6a3 3 0 0 1 6 0v2"/>'],
  ['bag', 'Backpack', '<path d="M7 9a5 5 0 0 1 10 0v12H7zM9 4h6M9 14h6v4H9z"/>'],
  ['mail', 'Letters', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'],
  ['top', 'Rankings', '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4c0 3 2 4 4 4M16 6h4c0 3-2 4-4 4M12 13v5M8 20h8"/>'],
  ['eco', 'Economy', '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>'],
  ['tok', 'Tokens', '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'],
  ['info', 'How she thinks', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>']
];

const plain = (field, edge, mark) =>
  `<svg aria-hidden="true" width="52" height="62" viewBox="0 0 52 62"><path d="M4 4h44v28c0 14-10 22-22 27C14 54 4 46 4 32z" fill="${field}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/>${mark}</svg>`;

const SHIELDS = {
  low: plain('#C6B9A6', '#665A49', '<path d="M26 44V19M26 28c-6 0-9-4-9-8 6 0 9 4 9 8zM26 28c6 0 9-4 9-8-6 0-9 4-9 8zM26 37c-6 0-9-4-9-8 6 0 9 4 9 8zM26 37c6 0 9-4 9-8-6 0-9 4-9 8z" fill="none" stroke="#51202B" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'),
  mid: plain('#69353F', '#51202B', '<path d="M8 40L26 22l18 18" fill="none" stroke="#E0B000" stroke-width="7"/>'),
  high: plain('#1F5A93', '#E0B000', '<path d="M8 42L26 26l18 16" fill="none" stroke="#E0B000" stroke-width="6"/><path d="M15 21l-2-10 7 5 6-7 6 7 7-5-2 10z" fill="#E0B000"/><circle cx="26" cy="45" r="4" fill="#E0B000"/>'),
  cardinal: '<svg aria-hidden="true" width="68" height="68" viewBox="0 0 100 100"><path d="M32 17C14 20 12 32 14 46M68 17C86 20 88 32 86 46" fill="none" stroke="#B3202A" stroke-width="3" stroke-linecap="round"/><path d="M14 44l-7 18h14zM86 44l-7 18h14z" fill="#B3202A"/><path d="M36 15C36 0 64 0 64 15z" fill="#B3202A"/><ellipse cx="50" cy="16" rx="30" ry="6" fill="#B3202A"/><path d="M24 28h52v34c0 18-12 28-26 35C36 90 24 80 24 62z" fill="#1F5A93" stroke="#E0B000" stroke-width="3" stroke-linejoin="round"/><path d="M34 76V49l7-12 7 12v10h4V49l7-12 7 12v27z" fill="#E0B000"/><path d="M47 76v-7a3 3 0 0 1 6 0v7z" fill="#1F5A93"/></svg>'
};

const $ = (id) => document.getElementById(id);

// Text always goes in as text, never as HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

function showTab(id) {
  for (const panel of document.querySelectorAll('[data-tab]')) panel.hidden = panel.dataset.tab !== id;
  for (const button of document.querySelectorAll('#tabs button')) button.setAttribute('aria-pressed', button.dataset.id === id);
  drawingTo(id);
}

function buildTabs(hasDiary) {
  for (const [id, label, icon] of TABS) {
    if (id === 'diary' && !hasDiary) continue;
    const button = el('button', { type: 'button', 'data-id': id });
    button.innerHTML = `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`;
    button.append(label);
    button.addEventListener('click', () => showTab(id));
    $('tabs').append(button);
  }
  showTab('now');
}

// For the diary, once Gerda-Server can send one.
// Handwriting: ~word~ is crossed out, * is an ink blot, the words wobble a little.
function handwriting(text) {
  const page = el('div', { class: 'hand', lang: 'en' });
  let n = 0;
  text.split('\n').forEach((line, i) => {
    if (i) page.append(el('br'));
    for (const word of line.split(' ')) {
      if (word === '*') {
        page.append(el('span', { class: 'blot', 'aria-hidden': 'true' }), ' ');
      } else if (/^~.+~$/.test(word)) {
        page.append(el('s', {}, word.slice(1, -1)), ' ');
      } else {
        const span = el('span', {}, word);
        span.style.transform = `rotate(${((n * 7) % 7) - 3 + ((n % 3) - 1)}deg) translateY(${((n * 5) % 6) - 2}px)`;
        page.append(span, ' ');
        n += 1;
      }
    }
  });
  return page;
}

const lasted = (since) => {
  const days = Math.max(0, Math.floor((Date.now() - since) / 86400000));
  const say = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (days < 30) return say(days, 'day');
  return days < 365 ? say(Math.floor(days / 30), 'month') : say(Math.floor(days / 365), 'year');
};

// The owner (level 11) is placed by how much they have interacted, not by the level.
function ranked(members, sort) {
  if (sort === 'gerda') return [...members].sort((a, b) => b.gerdaStep - a.gerdaStep || b.interactions - a.interactions);
  const list = members.filter((m) => m.worldLevel < 11)
    .sort((a, b) => b.worldLevel - a.worldLevel || b.interactions - a.interactions);
  for (const owner of members.filter((m) => m.worldLevel >= 11)) {
    const at = list.findIndex((m) => m.interactions < owner.interactions);
    list.splice(at < 0 ? list.length : at, 0, owner);
  }
  return list;
}

let members = [];
function showMembers(sort) {
  if (!members.length) return $('members').replaceChildren(el('p', { class: 'note' }, 'No citizens yet.'));
  return $('members').replaceChildren(...ranked(members, sort).map((m) => {
    const shield = el('div');
    shield.innerHTML = levelShield(m.worldLevel);
    return el('article', { class: 'perg' },
      el('h3', {}, m.name),
      el('div', { class: 'member-status' }, shield,
        el('div', {}, el('strong', { lang: 'en' }, WORLD_LEVELS[m.worldLevel - 1]),
          el('div', { class: 'muted' }, 'With Gerda: ', el('span', { lang: 'en' }, GERDA_STEPS[m.gerdaStep - 1])))),
      el('div', { class: 'member-facts' },
        el('div', {}, `Active for ${lasted(m.since)}`),
        el('div', {}, `${m.interactions} ${m.interactions === 1 ? 'interaction' : 'interactions'}`)));
  }));
}

const item = (thing) => el('div', { lang: 'en' },
  el('strong', {}, thing.name), el('div', { class: 'muted' }, thing.description));

const coins = (n) => `${n} ${n === 1 ? 'coin' : 'coins'}`;
let signedIn = false;
let myLevel = 0;
let bagItems = [];

async function loadShop() {
  const { items } = await call('/api/shop');
  if (!items.length) return $('shop').replaceChildren(el('p', { class: 'note' }, 'Nothing for sale right now.'));
  return $('shop').replaceChildren(...items.map((thing) => {
    const buy = button('Buy', async () => {
      await act('shop-status', '/api/buy', { id: thing.id, price: thing.price }, () => `${thing.name} is in your backpack.`);
      loadShop().catch(console.error);
    });
    const closed = thing.wear && (myLevel || 0) < thing.wearLevel;
    buy.disabled = !signedIn || closed;
    return el('article', { class: 'perg' },
      el('h3', { lang: 'en' }, thing.name), el('div', { class: 'muted', lang: 'en' }, thing.description),
      el('div', {}, coins(thing.price)),
      ...(thing.wear ? [el('div', { class: 'muted' }, `${capital(thing.wear)} to wear · from level ${thing.wearLevel}`)] : []), buy);
  }));
}

function button(label, onClick) {
  const node = el('button', { type: 'button', class: 'action' }, label);
  node.addEventListener('click', async () => {
    node.disabled = true;
    await onClick();
    node.disabled = false;
  });
  return node;
}

// Sends something to the server, says how it went and shows the new state.
async function act(statusId, route, body, done) {
  try {
    const result = await call(route, body);
    showAccount(result.account);
    $(statusId).textContent = done(result);
    return true;
  } catch (error) {
    $(statusId).textContent = error.message;
    return false;
  }
}

// Fills a list to choose from, and keeps what was chosen if it is still there.
function options(id, list) {
  const select = $(id);
  const before = select.value;
  select.replaceChildren(...list.map(([value, label]) => el('option', { value: String(value) }, label)));
  if (list.some(([value]) => String(value) === before)) select.value = before;
}

async function loadBag() {
  bagItems = signedIn ? (await call('/api/bag')).items : [];
  const things = bagItems.map((t) => [t.item, `${t.name} (${t.count})`]);
  const sendable = bagItems.filter((t) => !t.share).map((t) => [t.item, `${t.name} (${t.count})`]);
  options('sell-item', things);
  options('gift', [['', 'Nothing'], ...sendable,
    ...(signedIn ? [...longingPrices.values()].map((l) => [`longing:${l.id}`, `Buy for her: ${l.text} (${coins(l.price)})`]) : [])]);
  $('sell-form').hidden = !signedIn || !bagItems.length;
  if (!signedIn) return $('bag').replaceChildren(el('p', {}, 'Sign in to see your backpack.'));
  if (!bagItems.length) return $('bag').replaceChildren(el('p', {}, 'Your backpack is empty.'));
  return $('bag').replaceChildren(...bagItems.map((thing) => el('div', { class: 'bag-row' },
    item(thing), el('strong', {}, `× ${thing.count}`),
    button('Sell at the square', async () => {
      $('sell-item').value = String(thing.item);
      showTab('stall');
      $('sell-price').focus();
    }))));
}

function listingCard(l) {
  const card = el('article', { class: 'perg' },
    el('h3', {}, l.mine ? 'Your stall' : `${l.seller}'s stall`), item(l), el('div', {}, coins(l.price)));
  const reload = () => loadSquare().catch(console.error);
  if (l.mine) {
    for (const offer of l.offers) {
      const answer = (accept) => async () => {
        await act('stall-status', '/api/square/answer', { offer: offer.id, accept }, () => (accept ? 'Sold.' : 'Offer declined.'));
        reload();
      };
      card.append(el('div', { class: 'offer' }, el('span', {}, `${offer.buyer} offers ${coins(offer.amount)}`),
        button('Accept', answer(true)), button('Decline', answer(false))));
    }
    card.append(button('Take it back', async () => {
      await act('stall-status', '/api/square/withdraw', { listing: l.id }, () => `${l.name} is back in your backpack.`);
      reload();
    }));
  } else if (signedIn) {
    const amount = el('input', { type: 'number', min: '1', value: String(l.price), 'aria-label': `Your offer for ${l.name}` });
    card.append(amount, button('Offer', async () => {
      await act('stall-status', '/api/square/offer', { listing: l.id, amount: Number(amount.value) },
        (r) => (r.bought ? `${l.name} is yours.` : 'Your offer is waiting for the seller. It lapses after 3 days.'));
      reload();
    }));
    if (l.yourOffer) {
      card.append(el('div', { class: 'offer' }, el('span', {}, `Your offer of ${coins(l.yourOffer.amount)} is waiting`),
        button('Take it back', async () => {
          await act('stall-status', '/api/square/retract', { offer: l.yourOffer.id }, () => 'Your coins are back.');
          reload();
        })));
    }
  }
  return card;
}

async function loadSquare() {
  const { listings } = await call('/api/square');
  $('listings').replaceChildren(...(listings.length ? listings.map(listingCard)
    : [el('p', { class: 'note' }, "Members have nothing for sale right now.")]));
}

const LOOK_FIELDS = ['hair', 'length', 'build', 'colour'];
const WEAR_TYPES = ['hat', 'cloak', 'apron', 'bag', 'cane'];
let lookOptions = null;

// What the form says right now, or null while something is not chosen.
function chosenLook() {
  const look = { outfit: lookOptions.outfit, clothes: lookOptions.clothes };
  for (const field of LOOK_FIELDS) {
    look[field] = $(`look-${field}`).value;
    if (!look[field]) return null;
  }
  look.worn = WEAR_TYPES.map((type) => lookOptions.wearables.find((w) => String(w.item) === $(`wear-${type}`).value)).filter(Boolean);
  return look;
}

function previewLook() {
  const look = chosenLook();
  $('look-preview').replaceChildren(look ? drawFigure(look) : el('p', { class: 'muted' }, 'Choose hair, build and colour to see yourself.'));
}

async function loadLook() {
  $('look-form').hidden = !signedIn;
  if (!signedIn) return $('look-form').reset();
  lookOptions = await call('/api/look');
  const { mine, wearables } = lookOptions;
  $('look-clothes').textContent = lookOptions.clothes;
  for (const field of LOOK_FIELDS) {
    options(`look-${field}`, [['', 'Choose…'], ...lookOptions[field].map((value) => [value, capital(value)])]);
    if (mine) $(`look-${field}`).value = mine[field];
  }
  for (const type of WEAR_TYPES) {
    const things = wearables.filter((w) => w.type === type && w.open);
    options(`wear-${type}`, [['', things.length ? 'Nothing' : 'You have none you can wear'], ...things.map((w) => [w.item, w.name])]);
    $(`wear-${type}`).value = String(mine?.worn.find((w) => w.type === type)?.item ?? '');
  }
  return previewLook();
}

function setUpLook() {
  $('look-form').addEventListener('change', previewLook);
  $('look-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const look = chosenLook();
    if (!look) return;
    const body = Object.fromEntries(LOOK_FIELDS.map((field) => [field, look[field]]));
    body.worn = look.worn.map((w) => w.item);
    if (await act('look-saved', '/api/look', body, () => 'Saved.')) loadStalls().catch(console.error);
  });
}

const STALL_FIELDS = ['table', 'roof', 'cloth', 'ornament'];
const capital = (word) => word[0].toUpperCase() + word.slice(1);

const stallCard = (s) => el('article', { class: 'perg', lang: 'en' },
  el('h3', {}, s.mine ? 'Your stall' : `${s.owner}'s stall`),
  el('div', { class: 'muted' }, `${s.place}, spot ${s.spot} · ${WORLD_LEVELS[s.level - 1]}`),
  ...(s.look ? [drawFigure(s.look)] : []),
  el('div', {}, `Table: ${s.table}`),
  el('div', {}, `Roof: ${s.roof}`),
  el('div', {}, `Cloth: ${s.cloth}`),
  el('div', {}, `Ornament: ${s.ornament}`));

let stallPlaces = [];
function showSpots(chosen) {
  const place = stallPlaces.find((p) => String(p.id) === $('stall-place').value);
  const free = place ? place.free : [];
  options('stall-spot', [['', place && !free.length ? 'All spots are taken' : 'Choose…'], ...free.map((n) => [n, `Spot ${n}`])]);
  if (chosen !== undefined) $('stall-spot').value = String(chosen);
}

async function loadStalls() {
  const { parts, places, mine, stalls } = await call('/api/stalls');
  const choose = (id, list, chosen) => {
    options(id, [['', 'Choose…'], ...list]);
    if (chosen !== undefined) $(id).value = String(chosen);
  };
  $('stall-form').hidden = !signedIn;
  if (!signedIn) $('stall-form').reset();
  stallPlaces = places;
  choose('stall-place', places.map((p) => [p.id, p.name]), mine?.place);
  showSpots(mine?.spot);
  for (const part of STALL_FIELDS) choose(`stall-${part}`, parts[part].map((value) => [value, capital(value)]), mine?.[part]);
  $('stall-list').replaceChildren(...stalls.map(stallCard));
}

function setUpStall() {
  $('stall-place').addEventListener('change', () => showSpots());
  $('me-page').addEventListener('click', () => showTab('you'));
  $('stall-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = { place: Number($('stall-place').value), spot: Number($('stall-spot').value) };
    for (const part of STALL_FIELDS) body[part] = $(`stall-${part}`).value;
    await act('stall-saved', '/api/stall', body, () => 'Saved.');
    loadStalls().catch(console.error);
  });
}

let longingPrices = new Map();

// Names and shields of those who have given, never how much.
const giverList = (givers) => el('div', { class: 'givers' }, el('span', { class: 'muted' }, 'Given by'),
  ...givers.map((g) => {
    const shield = el('span', { class: 'mini', 'aria-hidden': 'true' });
    shield.innerHTML = levelShield(g.level);
    return el('span', { class: 'giver', title: WORLD_LEVELS[g.level - 1] }, shield, g.name);
  }));

function longingEntry(l, trade, left) {
  const entry = el('article', { class: 'entry' },
    el('div', { class: 'muted' }, l.kind === 'save' ? 'Something she is saving for' : 'Something that takes time'),
    el('strong', { lang: 'en' }, l.text));
  if (l.kind === 'practice') {
    const fill = el('div');
    fill.style.width = `${l.progress}%`;
    entry.append(el('div', { class: 'meter-head' }, el('span', {}, 'How far she has come'), el('strong', {}, `${l.progress} %`)),
      el('div', { class: 'bar' }, fill));
    return entry;
  }
  entry.append(el('div', {}, l.price === null ? `She has saved ${coins(l.saved)}. It has no price yet.` : `She has saved ${l.saved} of ${coins(l.price)}.`));
  if (l.onTheWay) entry.append(el('div', { class: 'muted' }, `${coins(l.onTheWay)} on the way to her.`));
  if (l.sent) entry.append(el('div', { class: 'muted' }, 'Someone has sent it. She has not found it yet.'));
  if (l.givers.length) entry.append(giverList(l.givers));
  if (!signedIn) return entry;
  if (trade && left) {
    const field = el('input', { type: 'number', min: '1', max: String(left), value: '1', 'aria-label': `Coins for ${l.text}` });
    entry.append(el('div', { class: 'giving' }, field, button('Give coins', async () => {
      await act('longing-status', '/api/longings/give', { longing: l.id, amount: Number(field.value) }, () => 'Your coins are on the way.');
    })));
  } else {
    entry.append(el('div', { class: 'muted' }, trade ? 'No more coins can be given today.' : 'She does not understand trading yet, so you cannot give coins.'));
  }
  if (l.price !== null && !l.sent) {
    entry.append(button(`Buy it for ${coins(l.price)} and send it`, async () => {
      $('gift').value = `longing:${l.id}`;
      showTab('mail');
      $('letter').focus();
    }));
  }
  return entry;
}

// Strongest first, as the server sends them. One line when there is nothing at all.
async function loadLongings() {
  const { wants, longings, trade, left } = await call('/api/longings');
  longingPrices = new Map(longings.filter((l) => l.kind === 'save' && l.price !== null && !l.sent).map((l) => [l.id, l]));
  $('no-longing').hidden = Boolean(wants.length || longings.length);
  $('longing-box').hidden = !longings.length;
  $('want-box').hidden = !wants.length;
  $('longings').replaceChildren(...longings.map((l) => longingEntry(l, trade, left)));
  $('wants').replaceChildren(...wants.map((w) => el('li', { lang: 'en' }, w.text)));
  await loadBag();
}

let letterPrice = 1;
const day = (at) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const letterEntry = (l, status) => el('article', { class: 'entry' },
  el('div', { class: 'muted' }, [l.place, day(l.foundAt || l.sentAt), status].filter(Boolean).join(' · ')),
  el('div', { lang: 'en' }, l.text),
  ...(l.gift ? [el('div', { class: 'muted' }, `With a gift: ${l.gift}`)] : []),
  el('div', { class: 'muted' }, l.from ? `From ${l.from}, ${WORLD_LEVELS[l.level - 1]}` : 'Unsigned'));

async function loadLetters() {
  const { price, places, found, mine } = await call('/api/letters');
  letterPrice = price;
  $('letter-price').textContent = coins(price);
  options('place', places.map((p) => [p.id, p.name]));
  $('send-button').disabled = !signedIn || !places.length;
  $('mine-box').hidden = !signedIn;
  $('mine').replaceChildren(...(mine.length ? mine.map((l) => letterEntry(l, l.foundAt ? 'Found' : 'Waiting'))
    : [el('p', {}, 'You have not written yet.')]));
  $('found').replaceChildren(...(found.length ? found.map((l) => letterEntry(l))
    : [el('p', {}, 'She has not found any letters yet.')]));
}

async function loadRankings() {
  members = (await call('/api/members')).members;
  showMembers(document.querySelector('[data-sort][aria-pressed="true"]').dataset.sort);
}

async function loadEconomy() {
  showEconomy((await call('/api/economy')).weeks);
}

// Everything that can change when someone signs in or does something.
/* The paper */

let paperState = null;

async function loadPaper() {
  const p = await call('/api/paper');
  paperState = p;
  $('paper-standing').textContent = p.standing;
  $('paper-count').textContent = `${p.subscribers} ${p.subscribers === 1 ? 'subscriber' : 'subscribers'}`;
  $('paper-fee').textContent = `${coins(p.fee)} a week, taken when the paper comes. If none has come by Sunday evening, it is taken anyway.`;
  $('paper-subscribe').hidden = !signedIn;
  $('paper-subscribe').textContent = p.subscribed ? 'Stop subscribing' : 'Subscribe';
  const { left, total, price, owned } = p.shares;
  $('share-left').textContent = left ? `${left} of ${total} shares are free.` : 'All shares are taken.';
  $('share-owned').textContent = owned ? `You own ${owned}.` : '';
  $('share-buy').hidden = !signedIn || !left;
  $('share-buy').textContent = `Buy a share for ${coins(price)}`;
  $('review-form').hidden = !owned;
  const waiting = p.reviewFrom > Date.now();
  $('review-form').querySelector('button').disabled = waiting;
  $('review-wait').textContent = waiting ? `You can send the next one from ${when(p.reviewFrom)}.` : '';
  $('issues').replaceChildren(...(p.issues.length ? p.issues.map((issue) => el('article', { class: 'entry issue', lang: 'en' },
    el('div', { class: 'muted' }, when(issue.at)), el('h3', {}, issue.title), el('div', { class: 'issue-text' }, issue.text)))
    : [el('p', {}, signedIn ? 'You have no issues yet.' : 'Sign in and subscribe to read the paper.')]));
}

function setUpPaper() {
  const reload = () => loadPaper().catch(console.error);
  $('paper-subscribe').addEventListener('click', async () => {
    const on = !paperState.subscribed;
    await act('paper-status', '/api/paper/subscribe', { on }, () => (on ? 'You are a subscriber.' : 'You have stopped subscribing.'));
    reload();
  });
  $('share-buy').addEventListener('click', async () => {
    if (await act('share-status', '/api/paper/share', { price: paperState.shares.price }, () => 'The share is yours.')) loadBag().catch(console.error);
    reload();
  });
  $('review-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (await act('share-status', '/api/paper/review', { text: $('review').value }, () => 'The review is on its way.')) $('review').value = '';
    reload();
  });
}

function refresh() {
  for (const load of [loadShop, loadLongings, loadLook, loadStalls, loadSquare, loadLetters, loadRankings, loadEconomy, loadPaper]) load().catch(console.error);
}

function svg(tag, attributes = {}, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

// Rounds the axis maximum up to a value that is easy to read.
function niceMax(value) {
  const step = 10 ** Math.floor(Math.log10(value || 1));
  return Math.ceil((value || 1) / step) * step;
}

function barChart(series, label) {
  const top = niceMax(Math.max(...series.flatMap((s) => s.values)));
  const chart = svg('svg', { viewBox: '0 0 440 170', role: 'img', 'aria-label': label, class: 'bars' });
  for (const tick of [0, top / 2, top]) {
    const y = 140 - (tick / top) * 120;
    chart.append(svg('path', { d: `M34 ${y}H436`, class: 'grid' }),
      svg('text', { x: 28, y: y + 4, 'text-anchor': 'end' }, tick));
  }
  const weeks = series[0].values.length;
  const slot = 400 / weeks;
  const width = Math.min(24, (slot * 0.7) / series.length);
  for (let i = 0; i < weeks; i += 1) {
    const x = 36 + i * slot + (slot - series.length * (width + 2) + 2) / 2;
    series.forEach((s, j) => {
      const value = s.values[i];
      if (value <= 0) return;
      const height = (value / top) * 120;
      const r = Math.min(4, height);
      const bar = svg('path', {
        class: s.className,
        d: `M${x + j * (width + 2)} 140v${r - height}q0 ${-r} ${r} ${-r}h${width - 2 * r}q${r} 0 ${r} ${r}v${height - r}z`
      });
      bar.append(svg('title', {}, `Week ${i + 1}, ${s.name}: ${value}`));
      chart.append(bar);
    });
    chart.append(svg('text', { x: 36 + i * slot + slot / 2, y: 158, 'text-anchor': 'middle' }, `w${i + 1}`));
  }
  return chart;
}

function showEconomy(weeks) {
  const added = weeks.map((w) => w.new);
  const spent = weeks.map((w) => w.spent);
  const totals = weeks.map((w) => w.total);
  $('eco-now').textContent = totals.at(-1);
  $('eco-total').replaceChildren(barChart([{ name: 'in circulation', values: totals, className: 'one' }], 'Coins in circulation week by week'));
  $('eco-flow').replaceChildren(barChart([
    { name: 'new', values: added, className: 'one' },
    { name: 'spent', values: spent, className: 'two' }
  ], 'New coins against spent coins per week'));
  $('eco-table').replaceChildren(...weeks.map((w, i) => el('tr', {}, ...[i + 1, w.new, w.spent, w.total].map((cell) => el('td', {}, String(cell))))));
}

// The names of the steps with Gerda are still drafts.
const GERDA_STEPS = ['Stranger', 'Acquaintance', 'Companion', 'Friend', 'Confidant', 'Family'];
const WORLD_LEVELS = ['Loner', 'Crofter', 'Farmer', 'Apprentice', 'Journeyman', 'Master', 'Burgher', 'Alderman', 'Squire', 'Knight', 'Cardinal Archbishop'];

const levelShield = (level) => {
  if (level >= 11) return SHIELDS.cardinal;
  if (level >= 8) return SHIELDS.high;
  return level >= 5 ? SHIELDS.mid : SHIELDS.low;
};

function showAccount(me) {
  signedIn = Boolean(me);
  myLevel = me ? me.worldLevel : 0;
  for (const id of ['shop-status', 'stall-status', 'stall-saved', 'send-status', 'longing-status', 'look-saved', 'paper-status', 'share-status']) $(id).textContent = '';
  $('account').hidden = !me;
  $('visitor').hidden = Boolean(me);
  if (!me) {
    // The page behind the name belongs to whoever is signed in.
    if (!document.querySelector('[data-tab="you"]').hidden) showTab('now');
    $('welcome').hidden = true;
    $('signature').textContent = 'sign in to send a letter';
    refresh();
    return;
  }
  const world = WORLD_LEVELS[me.worldLevel - 1];
  $('me-name').textContent = me.name;
  $('me-coins').textContent = coins(me.coins);
  $('me-step').textContent = me.gerdaStep;
  $('me-gerda').textContent = GERDA_STEPS[me.gerdaStep - 1];
  $('me-shield').innerHTML = levelShield(me.worldLevel);
  $('me-shield').setAttribute('role', 'img');
  $('me-shield').setAttribute('aria-label', `Status in the world: ${world}`);
  $('signature').textContent = `${me.name}, ${world}`;
  refresh();
}

async function call(route, body) {
  const response = await fetch(route, body === undefined ? undefined
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function setUpAccount() {
  const run = (action) => async (event) => {
    event.preventDefault();
    $('account-error').textContent = '';
    try { await action(); } catch (error) { $('account-error').textContent = error.message; }
  };
  $('new-form').addEventListener('submit', run(async () => {
    const { account, pin } = await call('/api/accounts', { language: $('language').value });
    showAccount(account);
    $('new-login').textContent = account.loginName;
    $('new-pin').textContent = pin;
    $('welcome').hidden = false;
  }));
  $('login-form').addEventListener('submit', run(async () => {
    const { account } = await call('/api/login', { name: $('login-name').value, pin: $('login-pin').value });
    $('login-form').reset();
    showAccount(account);
  }));
  $('logout').addEventListener('click', run(async () => {
    await call('/api/logout', {});
    $('new-pin').textContent = '';
    showAccount(null);
  }));
  $('welcome-done').addEventListener('click', () => {
    $('new-pin').textContent = '';
    $('welcome').hidden = true;
  });
  call('/api/me').then(({ account }) => showAccount(account)).catch((error) => console.error(error));
}

function showMeters(meters) {
  $('meters').replaceChildren(...meters.map(([name, value]) => {
    const fill = el('div');
    fill.style.width = `${value}%`;
    return el('div', { class: 'meter' },
      el('div', { class: 'meter-head' }, el('span', {}, name), el('strong', {}, `${value} %`)),
      el('div', { class: 'bar' }, fill));
  }));
}

const logEntry = (time, thought, why) => el('article', { class: 'entry' },
  el('div', { class: 'muted' }, time),
  ...(thought ? [el('div', { class: 'thought', lang: 'en' }, `"${thought}"`)] : []),
  ...(why ? [el('div', { class: 'muted' }, `Why: ${why}`)] : []));

const when = (at) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const liveEntry = (e) => logEntry(`${when(e.at)} · ${e.did}`, e.said, e.why);

const amount = (n) => n.toLocaleString('en-GB');
const plural = (n, word) => `${amount(n)} ${word}${n === 1 ? '' : 's'}`;
const LEVELS = { everyday: 'Everyday things', deep: 'Harder things' };

// One entry per real day, newest first, with everyday and harder questions apart.
function showTokens(rows = []) {
  if (!rows.length) return;
  const days = new Map();
  for (const row of rows) days.set(row.date, [...(days.get(row.date) || []), row]);
  $('tokens').replaceChildren(...[...days].map(([date, list]) => {
    const sum = (key) => list.reduce((total, row) => total + row[key], 0);
    return el('article', { class: 'entry' },
      el('strong', {}, new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })),
      el('div', {}, `${plural(sum('asks'), 'question')} · ${plural(sum('in') + sum('out'), 'token')}`),
      ...list.map((row) => el('div', { class: 'muted' },
        `${LEVELS[row.level]}: ${plural(row.asks, 'question')}, ${amount(row.in)} tokens asking, ${amount(row.out)} answering`)));
  }));
}

/* The map: drawn here from the points' real positions, north up. */

const MAP = { wide: 440, high: 440, edge: 60 };
const LETTER = 8.4; // about the width of one letter in a name

// A name goes below, beside or above its mark, wherever it covers nothing.
function room(x, y, name, taken) {
  const wide = name.length * LETTER;
  const tries = [[x, y + 26, 'middle'], [x + 15, y + 5, 'start'], [x - 15, y + 5, 'end'], [x, y - 20, 'middle'], [x, y + 44, 'middle']];
  const boxes = tries.map(([tx, ty, anchor]) => {
    const left = tx - { start: 0, middle: wide / 2, end: wide }[anchor];
    return { x: tx, y: ty, anchor, left, right: left + wide, top: ty - 13, bottom: ty + 4 };
  });
  const covers = (box) => taken.filter((t) => box.left < t.right && box.right > t.left && box.top < t.bottom && box.bottom > t.top).length
    + (box.left < 18 || box.right > MAP.wide - 18 || box.bottom > MAP.high - 18 ? 10 : 0);
  const best = boxes.reduce((a, b) => (covers(b) < covers(a) ? b : a));
  taken.push(best);
  return { x: best.x, y: best.y, 'text-anchor': best.anchor };
}

// Turns positions into places on the parchment, with the same scale both ways.
function projection(spots) {
  const squeeze = Math.cos((spots[0].lat * Math.PI) / 180);
  const xs = spots.map((s) => s.lon * squeeze);
  const ys = spots.map((s) => s.lat);
  const middle = (list) => (Math.min(...list) + Math.max(...list)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0.002);
  const scale = (MAP.wide - 2 * MAP.edge) / span;
  const [cx, cy] = [middle(xs), middle(ys)];
  return (s) => [MAP.wide / 2 + (s.lon * squeeze - cx) * scale, MAP.high / 2 - (s.lat - cy) * scale];
}

function aboutPoint(p) {
  $('map-about').replaceChildren(el('strong', {}, p.name),
    ...(p.about ? [el('div', {}, p.about)] : []),
    ...(p.said ? [el('div', { class: 'muted' }, `What she last thought here, ${when(p.saidAt)}:`),
      el('div', { class: 'thought', lang: 'en' }, `"${p.said}"`)]
      : [el('div', { class: 'muted' }, 'She has not thought anything here yet.')]));
}

function showMap({ points, gerda }) {
  const spots = gerda ? [...points, gerda] : points;
  $('map-seen').textContent = gerda ? `Gerda was last seen ${when(gerda.at)}.` : 'Nobody knows where Gerda is yet.';
  if (!spots.length) return $('map').replaceChildren();
  const at = projection(spots);
  const chart = svg('svg', { viewBox: `0 0 ${MAP.wide} ${MAP.high}`, class: 'old-map', role: 'group', 'aria-label': 'Map of Lund' });
  chart.append(svg('rect', { x: 6, y: 6, width: MAP.wide - 12, height: MAP.high - 12, class: 'frame' }),
    svg('rect', { x: 14, y: 14, width: MAP.wide - 28, height: MAP.high - 28, class: 'frame thin' }),
    svg('path', { d: 'M404 26l7 24-7-5-7 5z', class: 'ink' }),
    svg('text', { x: 404, y: 66, 'text-anchor': 'middle' }, 'N'));
  // The marks take room before any name is placed.
  const mark = ([x, y]) => ({ left: x - 11, right: x + 11, top: y - 14, bottom: y + 9 });
  const taken = [...spots].map((s) => mark(at(s)));
  for (const p of points) {
    const [x, y] = at(p);
    const group = svg('g', { class: 'spot', tabindex: '0', role: 'button', 'aria-label': p.name });
    group.append(svg('circle', { cx: x, cy: y, r: 16, class: 'hit' }),
      svg('path', { d: `M${x - 11} ${y + 9}v-14l5 4v-9l6-6 6 6v9l5-4v14z` }),
      svg('text', room(x, y, p.name, taken), p.name));
    group.addEventListener('click', () => aboutPoint(p));
    group.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); aboutPoint(p); } });
    chart.append(group);
  }
  if (gerda) {
    const [x, y] = at(gerda);
    const mark = svg('g', { class: 'her' });
    mark.append(svg('circle', { cx: x, cy: y, r: 7 }), svg('text', room(x, y, 'Gerda', taken), 'Gerda'));
    chart.append(mark);
  }
  return $('map').replaceChildren(chart);
}

function showWorld(world) {
  if (!world.updatedAt) return;
  showTokens(world.tokens);
  const latest = world.log[0];
  $('now-thought').textContent = latest?.said ? `"${latest.said}"` : '';
  $('now-why').textContent = latest
    ? [when(latest.at), latest.did, latest.why].filter(Boolean).join(' · ') : 'Nothing yet.';
  if (world.meters) showMeters(Object.entries(world.meters).map(([name, value]) => [name[0].toUpperCase() + name.slice(1), value]));
  if (world.log.length) $('log').replaceChildren(...world.log.map(liveEntry));
  showOlder(world.next);
}

// The drawing is large, so it is fetched only when there is something to draw.
const DOING = { stand: 'is standing', sleep: 'is sleeping', lie: 'is lying down', eat: 'is eating', walk: 'is walking', jog: 'is jogging', run: 'is running' };
const MOMENT = { letter: 'She finds a letter', attack: 'She is attacked', catch: 'She tries to catch an animal' };

function says(id, frame, at) {
  $(id).textContent = `Gerda ${DOING[frame.doing] || `: ${frame.doing}`} · ${when(at)}. Drag the picture to turn.`;
}

// The still picture is on Now, the clips are on Highlights. They share one drawing.
let drawing = null, snapshot = null;

async function draw(box, said, run) {
  try {
    drawing = drawing || import('./view.js');
    const view = await drawing;
    $(box).hidden = false;
    view.attach($(box));
    await run(view);
  } catch (error) {
    console.error(error);
    $(box).hidden = true;
    $(said).textContent = 'The picture cannot be shown right now.';
  }
}

function showStill() {
  if (!snapshot) return;
  draw('view', 'view-said', (view) => { view.still(snapshot); says('view-said', snapshot, snapshot.time); });
}

// Called when a tab is opened: the drawing moves to it.
function drawingTo(tab) {
  if (tab === 'now') showStill();
  if (tab === 'high') {
    $('high-view').hidden = true;
    $('high-said').textContent = $('moments').children.length ? 'Choose a moment.' : '';
    for (const other of $('moments').children) other.setAttribute('aria-pressed', 'false');
  }
}

function showPictures({ snapshot: latest, clips }) {
  snapshot = latest;
  $('no-moments').hidden = clips.length > 0;
  $('moments').replaceChildren(...clips.map((clip) => {
    const made = button(`${MOMENT[clip.kind]} · ${when(clip.at)}`, async () => {
      for (const other of $('moments').children) other.setAttribute('aria-pressed', other === made);
      await draw('high-view', 'high-said', async (view) => {
        const full = await call(`/api/clip?id=${encodeURIComponent(clip.id)}`);
        if ($('high-view').parentElement.hidden) return; // another tab was opened meanwhile
        view.play(full, (frame) => says('high-said', frame, full.time));
      });
    });
    made.setAttribute('aria-pressed', 'false');
    return made;
  }));
  $('high-said').textContent = clips.length ? 'Choose a moment.' : '';
  if (!snapshot) return;
  $('view-part').hidden = false;
  if (!document.querySelector('[data-tab="now"]').hidden) showStill();
}

// A button under the log that fetches the next, older page.
function showOlder(next) {
  if (!next) return;
  const button = el('button', { type: 'button', class: 'action' }, 'Show older');
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const page = await call(`/api/world?before=${next}`);
      button.remove();
      $('log').append(...page.log.map(liveEntry));
      showOlder(page.next);
    } catch (error) {
      console.error(error);
      button.disabled = false;
    }
  });
  $('log').append(button);
}

function start() {
  call('/api/world').then(showWorld).catch((error) => console.error(error));
  call('/api/map').then(showMap).catch((error) => console.error(error));
  call('/api/pictures').then(showPictures).catch((error) => console.error(error));

  for (const button of document.querySelectorAll('[data-sort]')) {
    button.addEventListener('click', () => {
      for (const other of document.querySelectorAll('[data-sort]')) other.setAttribute('aria-pressed', other === button);
      showMembers(button.dataset.sort);
    });
  }
  $('send-button').addEventListener('click', async () => {
    const chosen = $('gift').value;
    const longing = chosen.startsWith('longing:') ? chosen.slice('longing:'.length) : null;
    const body = {
      place: Number($('place').value), text: $('letter').value, price: letterPrice,
      gift: chosen && !longing ? Number(chosen) : null,
      ...(longing ? { longing, thingPrice: longingPrices.get(longing)?.price } : {})
    };
    const sent = await act('send-status', '/api/letters', body, () => 'The letter is on its way.');
    if (sent) $('letter').value = '';
    else loadLetters().catch(console.error);
  });
  $('sell-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    await act('stall-status', '/api/square/sell', { item: Number($('sell-item').value), price: Number($('sell-price').value) },
      () => 'It is out on your stall.');
    loadSquare().catch(console.error);
  });

  // The diary tab stays hidden until Gerda-Server can send a diary.
  buildTabs(false);
  setUpAccount();
  setUpStall();
  setUpLook();
  setUpPaper();
}

start();
