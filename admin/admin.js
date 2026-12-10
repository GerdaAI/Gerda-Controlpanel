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

call('api/accounts').then(({ accounts }) => show(accounts))
  .catch((error) => { $('message').textContent = error.message; });
