'use strict';

// Names of the levels are still drafts. Level 11 is the owner's.
const WORLD_LEVELS = ['Loner', 'Crofter', 'Farmer', 'Apprentice', 'Journeyman', 'Master', 'Burgher', 'Alderman', 'Squire', 'Knight', 'Cardinal Archbishop'];

const $ = (id) => document.getElementById(id);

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
    el('td', {}, String(account.logins)),
    el('td', {}, new Date(account.lastLoginAt).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })),
    el('td', {}, el('div', { class: 'give' }, amount, give)),
    el('td', {}, remove));
}

function show(accounts) {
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
    el('td', {}, el('strong', {}, item.name), el('div', { class: 'muted' }, item.description)),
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

call('api/accounts').then(({ accounts }) => show(accounts))
  .catch((error) => { $('message').textContent = error.message; });
