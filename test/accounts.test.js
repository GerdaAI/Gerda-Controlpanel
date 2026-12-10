'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openAccounts, loginKey, MAX_FAILED, LOCK_MS } = require('../server/accounts');
const { createServer } = require('../server/server');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-'));

test('login name ignores spaces, case and accents', () => {
  assert.equal(loginKey('Åke Björnfot'), loginKey('akebjornfot'));
  assert.equal(loginKey("Aubin Pied-d'Argile"), 'aubinpieddargile');
});

test('create, log in, lock after wrong PINs, log out', () => {
  const accounts = openAccounts(path.join(tmp(), 'a.db'));
  const made = accounts.create('sv', 1000);
  assert.match(made.pin, /^\d{6}$/);
  assert.equal(made.account.coins, 0);
  assert.equal(accounts.fromToken(made.token, 2000).name, made.account.name);
  assert.ok(accounts.login(made.account.loginName.toLowerCase(), made.pin, 2000).token);

  const wrong = made.pin === '000000' ? '111111' : '000000';
  for (let i = 1; i < MAX_FAILED; i += 1) assert.equal(accounts.login(made.account.name, wrong, 3000), null);
  assert.deepEqual(accounts.login(made.account.name, wrong, 3000), { locked: true });
  assert.deepEqual(accounts.login(made.account.name, made.pin, 4000), { locked: true });
  assert.ok(accounts.login(made.account.name, made.pin, 3000 + LOCK_MS + 1).token);

  accounts.logout(made.token);
  assert.equal(accounts.fromToken(made.token, 5000), null);
  assert.equal(accounts.create('xx'), null);
  accounts.close();
});

test('web server: files, API and limits', async () => {
  const server = createServer({ dataDir: tmp() });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (route, body, headers = {}) => fetch(url + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  try {
    assert.equal((await fetch(`${url}/`)).status, 200);
    assert.equal((await fetch(`${url}/..%2fserver%2fserver.js`)).status, 404);
    assert.equal((await fetch(`${url}/api/accounts`, { method: 'POST', body: 'language=sv' })).status, 415);

    const made = await post('/api/accounts', { language: 'en' }, { 'X-Forwarded-Proto': 'https' });
    const cookie = made.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly; SameSite=Strict.*Secure/);
    const me = await fetch(`${url}/api/me`, { headers: { Cookie: cookie.split(';')[0] } });
    assert.equal((await me.json()).account.name, (await made.json()).account.name);

    for (let i = 0; i < 4; i += 1) assert.equal((await post('/api/accounts', { language: 'da' })).status, 200);
    assert.equal((await post('/api/accounts', { language: 'da' })).status, 429);
    assert.equal((await post('/api/login', { name: 'Nobody', pin: '123456' })).status, 401);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
