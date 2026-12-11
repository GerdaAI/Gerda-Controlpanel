'use strict';

// Names of the levels are still drafts. Level 11 is the owner's.
const WORLD_LEVELS = ['Loner', 'Crofter', 'Farmer', 'Apprentice', 'Journeyman', 'Master', 'Burgher', 'Alderman', 'Squire', 'Knight', 'Cardinal Archbishop'];

const $ = (id) => document.getElementById(id);

// One page at a time. The address remembers it, so a reload stays there.
function showTab(id) {
  const tabs = [...$('admin-tabs').children];
  const chosen = tabs.some((tab) => tab.dataset.id === id) ? id : tabs[0].dataset.id;
  for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.id === chosen);
  for (const section of document.querySelectorAll('section[data-tab]')) section.hidden = section.dataset.tab !== chosen;
}

for (const tab of $('admin-tabs').children) {
  tab.addEventListener('click', () => {
    window.history.replaceState(null, '', `#${tab.dataset.id}`);
    showTab(tab.dataset.id);
  });
}
showTab(window.location.hash.slice(1));

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

async function call(route, body) {
  const response = await fetch(route, body === undefined ? undefined
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  // An expired Authelia login answers with something that is not JSON.
  const result = await response.json().catch(() => ({ error: 'No answer. Reload the page and sign in again.' }));
  if (!response.ok || result.error) throw new Error(result.error || `HTTP ${response.status}`);
  return result;
}

async function change(route, body, done) {
  try {
    show((await call(route, body)).accounts);
    $('message').textContent = done;
  } catch (error) {
    $('message').textContent = error.message;
  }
}

function row(account) {
  const level = el('select', { 'aria-label': `World level for ${account.name}` },
    ...WORLD_LEVELS.map((name, i) => el('option', { value: String(i + 1) }, `${i + 1} · ${name}`)));
  level.value = String(account.worldLevel);
  level.addEventListener('change', () => change('api/level', { id: account.id, level: Number(level.value) },
    `${account.name} is now level ${level.value}.`));

  const amount = el('input', { type: 'number', min: '-1000', max: '1000', value: '1', 'aria-label': `Coins for ${account.name}` });
  const give = el('button', { type: 'button', class: 'action' }, 'Give');
  give.addEventListener('click', () => change('api/coins', { id: account.id, coins: Number(amount.value) },
    `${account.name}: ${amount.value} coins.`));

  const remove = el('button', { type: 'button', class: 'action' }, 'Delete');
  remove.addEventListener('click', () => {
    if (!window.confirm(`Delete ${account.name} for good?`)) return;
    change('api/delete', { id: account.id }, `${account.name} is deleted.`);
  });

  return el('tr', {},
    el('td', {}, el('strong', {}, account.name), el('div', { class: 'muted' }, account.loginName)),
    el('td', {}, String(account.coins)),
    el('td', {}, level),
    el('td', {}, String(account.points)),
    el('td', {}, String(account.logins)),
    el('td', {}, new Date(account.lastLoginAt).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })),
    el('td', {}, el('div', { class: 'give' }, amount, give)),
    el('td', {}, remove));
}

function show(accounts) {
  const select = $('secret-sender');
  const before = select.value;
  select.replaceChildren(el('option', { value: '' }, 'Without a name'),
    ...accounts.map((a) => el('option', { value: String(a.id) }, a.name)));
  select.value = accounts.some((a) => String(a.id) === before) ? before : '';
  $('accounts').replaceChildren(...accounts.map(row));
  if (!accounts.length) $('message').textContent = 'No citizens yet.';
}

let editing = null; // the number of the item in the form, or null for a new one

const field = (name) => $(`item-${name}`);
const checks = () => [...field('movements').querySelectorAll('input')];

function fill(item) {
  editing = item ? item.id : null;
  $('item-form').reset();
  field('title').textContent = item ? `Change ${item.name}` : 'New item';
  field('cancel').hidden = !item;
  if (!item) return;
  field('name').value = item.name;
  field('description').value = item.description;
  field('price').value = item.price;
  field('stock').value = item.stock;
  field('wear').value = item.wear || '';
  field('wear-level').value = item.wearLevel;
  for (const box of checks()) box.checked = item.movements.includes(box.value);
  field('name').focus();
}

async function changeItem(route, body, done) {
  try {
    showItems(await call(route, body));
    field('message').textContent = done;
    return true;
  } catch (error) {
    field('message').textContent = error.message;
    return false;
  }
}

function itemRow(item) {
  const edit = el('button', { type: 'button', class: 'action' }, 'Change');
  edit.addEventListener('click', () => fill(item));
  const remove = el('button', { type: 'button', class: 'action' }, 'Remove');
  remove.addEventListener('click', () => {
    if (!window.confirm(`Remove ${item.name} from the shop? Those who own it keep it.`)) return;
    if (editing === item.id) fill(null);
    changeItem('api/item/remove', { id: item.id }, `${item.name} is removed.`);
  });
  return el('tr', {},
    el('td', {}, el('strong', {}, item.name), el('div', { class: 'muted' }, item.description),
      ...(item.wear ? [el('div', { class: 'muted' }, `Worn: ${item.wear}, from level ${item.wearLevel}`)] : [])),
    el('td', {}, item.movements.join(', ')),
    el('td', {}, item.stock ? String(item.stock) : 'Sold out'),
    el('td', {}, String(item.sold)),
    el('td', {}, String(item.priceNow)),
    el('td', {}, el('div', { class: 'give' }, edit, remove)));
}

function showItems({ items, movements }) {
  if (!checks().length) {
    field('movements').replaceChildren(...movements.map((name) =>
      el('label', {}, el('input', { type: 'checkbox', value: name }), ` ${name}`)));
  }
  $('items').replaceChildren(...items.map(itemRow));
}

$('item-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const item = {
    name: field('name').value,
    description: field('description').value,
    price: Number(field('price').value),
    stock: Number(field('stock').value),
    wear: field('wear').value,
    wearLevel: Number(field('wear-level').value),
    movements: checks().filter((box) => box.checked).map((box) => box.value)
  };
  const done = `${item.name} is saved.`;
  const saved = editing === null
    ? await changeItem('api/item/add', item, done)
    : await changeItem('api/item/change', { ...item, id: editing }, done);
  if (saved) fill(null);
});
field('cancel').addEventListener('click', () => fill(null));

call('api/items').then(showItems).catch((error) => { field('message').textContent = error.message; });

let editingPlace = null;

function fillPlace(place) {
  editingPlace = place?.id ?? null;
  $('place-form').reset();
  $('place-title').textContent = editingPlace === null ? 'New place' : `Change ${place.name}`;
  $('place-cancel').hidden = editingPlace === null && !place;
  if (!place) return;
  $('place-name').value = place.name || '';
  $('place-position').value = `${place.lat}, ${place.lon}`;
  $('place-radius').value = place.radius || 20;
  $('place-spots').value = place.spots ?? 5;
  $('place-name').focus();
}

async function changeTown(route, body, messageId, done) {
  try {
    showTown(await call(route, body));
    $(messageId).textContent = done;
    return true;
  } catch (error) {
    $(messageId).textContent = error.message;
    return false;
  }
}

function action(label, onClick) {
  const button = el('button', { type: 'button', class: 'action' }, label);
  button.addEventListener('click', onClick);
  return button;
}

function showTown({ places, suggestions, letters, settings }) {
  $('places').replaceChildren(...places.map((p) => el('tr', {},
    el('td', {}, p.name), el('td', {}, `${p.lat}, ${p.lon}`), el('td', {}, String(p.radius)), el('td', {}, String(p.spots)),
    el('td', {}, el('div', { class: 'give' }, action('Change', () => fillPlace(p)), action('Remove', () => {
      if (window.confirm(`Remove ${p.name}? Letters already waiting there stay.`)) {
        changeTown('api/place/remove', { id: p.id }, 'place-message', `${p.name} is removed.`);
      }
    }))))));
  $('suggestions').replaceChildren(...(suggestions.length ? [el('strong', {}, 'Gerda often visits')] : []),
    ...suggestions.map((s) => el('div', { class: 'give' },
      el('span', {}, `${s.lat}, ${s.lon} · ${s.visits} visits`),
      action('Name and add', () => fillPlace({ lat: s.lat, lon: s.lon })))));

  const select = $('secret-place');
  const before = select.value;
  select.replaceChildren(...places.map((p) => el('option', { value: String(p.id) }, p.name)));
  if (places.some((p) => String(p.id) === before)) select.value = before;

  $('price-now').textContent = `${settings.price} ${settings.price === 1 ? 'coin' : 'coins'}`;
  $('price-step').value = settings.step;
  $('price-max').value = settings.max;

  $('letters').replaceChildren(...letters.map((l) => el('tr', {},
    el('td', {}, l.text, ...(l.gift ? [el('div', { class: 'muted' }, `Gift: ${l.gift}`)] : [])),
    el('td', {}, l.from || 'Unsigned', ...(l.secret ? [el('div', { class: 'muted' }, 'Secret')] : [])),
    el('td', {}, l.place),
    el('td', {}, l.foundAt ? 'Found' : 'Waiting'),
    el('td', {}, action('Delete', () => {
      if (window.confirm('Delete this letter? A gift that is not found goes back. No coins are returned.')) {
        changeTown('api/letter/remove', { id: l.id }, 'letter-message', 'The letter is deleted.');
      }
    })))));
}

$('place-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const [lat, lon] = $('place-position').value.split(',').map((part) => (part.trim() ? Number(part) : NaN));
  const place = { id: editingPlace, name: $('place-name').value, lat, lon, radius: Number($('place-radius').value), spots: Number($('place-spots').value) };
  if (await changeTown('api/place', place, 'place-message', `${place.name} is saved.`)) fillPlace(null);
});
$('place-cancel').addEventListener('click', () => fillPlace(null));
$('secret-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const letter = {
    place: Number($('secret-place').value), text: $('secret-text').value,
    sender: $('secret-sender').value ? Number($('secret-sender').value) : null
  };
  if (await changeTown('api/letter', letter, 'letter-message', 'The secret letter is waiting for her.')) $('secret-text').value = '';
});
$('price-form').addEventListener('submit', (event) => {
  event.preventDefault();
  changeTown('api/settings', { step: Number($('price-step').value), max: Number($('price-max').value) },
    'letter-message', 'The price rule is saved.');
});
call('api/town').then(showTown).catch((error) => { $('letter-message').textContent = error.message; });

call('api/accounts').then(({ accounts }) => show(accounts))
  .catch((error) => { $('message').textContent = error.message; });

const MOMENTS = { letter: 'She finds a letter', attack: 'She is attacked', catch: 'She tries to catch an animal' };

function showClips({ clips }) {
  $('clips').replaceChildren(...clips.map((clip) => {
    const keep = el('button', { type: 'button', class: 'action' }, clip.saved ? 'Stop saving' : 'Save');
    keep.addEventListener('click', async () => {
      keep.disabled = true;
      try {
        showClips(await call('api/clip', { id: clip.id, saved: !clip.saved }));
        $('clip-message').textContent = clip.saved ? 'No longer saved.' : 'Saved.';
      } catch (error) {
        keep.disabled = false;
        $('clip-message').textContent = error.message;
      }
    });
    return el('tr', {},
      el('td', {}, MOMENTS[clip.kind], clip.saved ? el('strong', {}, ' · saved') : ''),
      el('td', {}, new Date(clip.at).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })),
      el('td', {}, keep));
  }));
  if (!clips.length) $('clip-message').textContent = 'No clips yet.';
}

call('api/clips').then(showClips).catch((error) => { $('clip-message').textContent = error.message; });

$('log-clear').addEventListener('click', async () => {
  if (!window.confirm('Empty the whole log for good?')) return;
  try {
    const { removed } = await call('api/log/clear', {});
    $('log-message').textContent = `The log is empty. ${removed} ${removed === 1 ? 'row' : 'rows'} removed.`;
  } catch (error) {
    $('log-message').textContent = error.message;
  }
});

/* Map points */

let editingPoint = null;

function fillPoint(point) {
  editingPoint = point ? point.id : null;
  $('point-form').reset();
  $('point-title').textContent = point ? `Change ${point.name}` : 'New point';
  $('point-cancel').hidden = !point;
  if (!point) return;
  $('point-name').value = point.name;
  $('point-position').value = `${point.lat}, ${point.lon}`;
  $('point-radius').value = point.radius;
  $('point-about').value = point.about;
  $('point-name').focus();
}

function showPoints({ points }) {
  $('points').replaceChildren(...points.map((point) => {
    const edit = el('button', { type: 'button', class: 'action' }, 'Change');
    edit.addEventListener('click', () => fillPoint(point));
    const remove = el('button', { type: 'button', class: 'action' }, 'Remove');
    remove.addEventListener('click', () => {
      if (window.confirm(`Remove ${point.name} from the map?`)) changePoint('api/map/point/remove', { id: point.id }, `${point.name} is removed.`);
    });
    return el('tr', {}, el('td', {}, point.name), el('td', {}, `${point.lat}, ${point.lon}`),
      el('td', {}, `${point.radius} m`), el('td', {}, point.about), el('td', {}, edit, ' ', remove));
  }));
}

async function changePoint(route, body, done) {
  try {
    showPoints(await call(route, body));
    $('point-message').textContent = done;
    return true;
  } catch (error) {
    $('point-message').textContent = error.message;
    return false;
  }
}

$('point-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const [lat, lon] = $('point-position').value.split(',').map((part) => Number.parseFloat(part));
  const point = { id: editingPoint, name: $('point-name').value, lat, lon, radius: Number($('point-radius').value), about: $('point-about').value };
  if (await changePoint('api/map/point', point, `${point.name} is saved.`)) fillPoint(null);
});
$('point-cancel').addEventListener('click', () => fillPoint(null));

call('api/map').then(showPoints).catch((error) => { $('point-message').textContent = error.message; });
