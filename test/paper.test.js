'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openAccounts } = require('../server/accounts');
const { openShop } = require('../server/shop');
const { openTown } = require('../server/town');
const { openPaper, wage, sharePrice, standing, weekOf } = require('../server/paper');

const DAY = 24 * 60 * 60 * 1000;
const WEDNESDAY = Date.parse('2026-12-09T12:00:00+01:00');

function setUp(citizens = 3) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gerda-paper-')), 'gerda.db');
  const accounts = openAccounts(file);
  const shop = openShop(file);
  const town = openTown(file);
  const paper = openPaper(file);
  const ids = Array.from({ length: citizens }, (_, i) => i + 1);
  for (const id of ids) {
    accounts.create('en');
    town.addCoins(id, 30);
  }
  const purse = (id) => accounts.list().find((a) => a.id === id).coins;
  return { accounts, shop, town, paper, ids, purse };
}
const issue = (id) => ({ paper: { id, title: 'News', text: 'Something happened.' } });

test('the sums as decided', () => {
  assert.deepEqual([0, 2, 3, 5, 6].map(wage), [2, 2, 4, 4, 6]);
  assert.deepEqual([0, 100, 107].map(sharePrice), [1, 10, 11]);
  assert.equal(standing(100, 4), 'Going according to plan');
  assert.equal(standing(100, 5), 'Doing a little better than planned');
  assert.equal(standing(100, 3), 'Doing worse than planned');
  assert.equal(standing(4, 0), 'Facing bankruptcy');
  assert.equal(standing(0, 9), 'Facing bankruptcy');
});

test('a week ends on Sunday at 20', () => {
  assert.equal(weekOf(Date.parse('2026-12-13T19:59:00+01:00')), weekOf(WEDNESDAY));
  assert.equal(weekOf(Date.parse('2026-12-13T20:00:00+01:00')), weekOf(WEDNESDAY) + 1);
});

test('an issue is paid for and read, and she gets her salary', () => {
  const { paper, ids, purse } = setUp();
  const before = ids.map(purse);
  for (const id of ids) paper.subscribe(id, true, WEDNESDAY);
  paper.fromPi(issue('a'), WEDNESDAY);
  paper.fromPi(issue('a'), WEDNESDAY);
  paper.fromPi(issue('b'), WEDNESDAY + DAY);
  assert.deepEqual(ids.map(purse), before.map((n) => n - 1));
  assert.equal(paper.purse(), 100 + 3 - 4);
  assert.deepEqual(paper.forPi(), { salary: [{ id: 1, coins: 4 }], grumbles: [] });
  assert.equal(paper.read(1, WEDNESDAY).issues.length, 1);
  paper.fromPi({ salaryTaken: [1] }, WEDNESDAY);
  assert.deepEqual(paper.forPi().salary, []);
});

test('a week without a paper is still paid, with a sour comment', () => {
  const { paper, purse } = setUp(1);
  const before = purse(1);
  paper.subscribe(1, true, WEDNESDAY);
  paper.settle(WEDNESDAY + 7 * DAY);
  assert.equal(purse(1), before - 1);
  assert.equal(paper.forPi().salary[0].coins, 2);
  assert.equal(paper.forPi().grumbles.length, 1);
});

test('without coins there is no paper, and an empty purse pays only what comes in', () => {
  const { paper, town, purse } = setUp(1);
  paper.subscribe(1, true, WEDNESDAY);
  paper.settle(WEDNESDAY + 200 * 7 * DAY);
  assert.equal(purse(1), 0);
  assert.equal(paper.purse(), 0);
  town.addCoins(1, 1);
  const owed = paper.forPi().salary.length;
  paper.settle(WEDNESDAY + 201 * 7 * DAY);
  assert.deepEqual(paper.forPi().salary.slice(owed).map((s) => s.coins), [1]);
  paper.fromPi(issue('late'), WEDNESDAY + 201 * 7 * DAY);
  assert.equal(paper.read(1, WEDNESDAY + 201 * 7 * DAY).issues.length, 0);
});

test('shares: bought, sold at the square, and a review every other week', () => {
  const { paper, shop, town } = setUp(2);
  assert.ok(paper.buyShare(1, 10, WEDNESDAY).ok);
  assert.equal(paper.purse(), 110);
  assert.equal(paper.read(1, WEDNESDAY).shares.price, 11);
  const share = shop.bag(1)[0];
  assert.ok(paper.isShare(share.item));
  assert.equal(shop.forSale().length, 0);
  assert.ok(paper.review(2, 'Good', WEDNESDAY).error);
  assert.ok(paper.review(1, 'More about the town.', WEDNESDAY).ok);
  assert.ok(paper.review(1, 'Again', WEDNESDAY + 13 * DAY).error);
  assert.ok(paper.review(1, 'Again', WEDNESDAY + 14 * DAY).ok);
  assert.equal(town.forPi().letters.length, 2);
  assert.ok(town.sellItem(1, share.item, 5).ok);
  assert.ok(town.offer(2, town.square(2)[0].id, 5).bought);
  assert.equal(paper.read(2).shares.owned, 1);
  assert.equal(paper.purse(), 110);
});
