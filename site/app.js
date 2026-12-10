'use strict';

const TABS = [
  ['now', 'Nu', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'],
  ['log', 'Loggblogg', '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'],
  ['diary', 'Dagbok', '<path d="M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0 0 4h14v-4"/>'],
  ['int', 'Intressen', '<path d="M12 3l2.6 5.6 6 .7-4.4 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.4 9.3l6-.7z"/>'],
  ['stall', 'Ståndet', '<path d="M3 9l2-5h14l2 5M3 9h18M3 9c0 3 6 3 6 0 0 3 6 3 6 0 0 3 6 3 6 0M5 12v9h14v-9"/>'],
  ['mail', 'Brev', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'],
  ['top', 'Topplista', '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4c0 3 2 4 4 4M16 6h4c0 3-2 4-4 4M12 13v5M8 20h8"/>'],
  ['tok', 'Tokens', '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'],
  ['info', 'Så tänker hon', '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>']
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

function showMembers(members, sort) {
  const key = sort === 'gerda' ? 'gerdaRank' : 'worldRank';
  // Same rank: the one with more interactions comes first.
  const sorted = [...members].sort((a, b) => b[key] - a[key] || b.count - a.count);
  $('members').replaceChildren(...sorted.map((m) => {
    const shield = el('div');
    shield.innerHTML = SHIELDS[m.shield];
    return el('article', { class: 'perg' },
      el('h3', {}, m.name),
      el('div', { class: 'member-status' }, shield,
        el('div', {}, el('strong', { lang: 'en' }, m.world),
          el('div', { class: 'muted' }, 'Hos Gerda: ', el('span', { lang: 'en' }, m.gerda)))),
      el('div', { class: 'member-facts' },
        el('div', {}, `Aktiv i ${m.active}`),
        el('div', {}, `${m.count} interaktioner`)));
  }));
}

function render(data) {
  const { me } = data;
  $('me-name').textContent = me.name;
  $('me-coins').textContent = `${me.coins} mynt`;
  $('me-step').textContent = me.step;
  $('me-gerda').textContent = me.gerda;
  $('me-quote').textContent = `"${me.quote}"`;
  $('me-shield').innerHTML = SHIELDS[me.shield];
  $('me-shield').setAttribute('role', 'img');
  $('me-shield').setAttribute('aria-label', `Status in the world: ${me.world}`);
  $('signature').textContent = `${me.name}, ${me.world}`;

  $('now-thought').textContent = `"${data.now.thought}"`;
  $('now-why').textContent = data.now.why;

  for (const [name, value] of data.meters) {
    const fill = el('div');
    fill.style.width = `${value}%`;
    $('meters').append(el('div', { class: 'meter' },
      el('div', { class: 'meter-head' }, el('span', {}, name), el('strong', {}, `${value} %`)),
      el('div', { class: 'bar' }, fill)));
  }

  for (const entry of data.log) {
    $('log').append(el('article', { class: 'entry' },
      el('div', { class: 'muted' }, entry.time),
      el('div', { class: 'thought', lang: 'en' }, `"${entry.thought}"`),
      el('div', { class: 'muted' }, `Varför: ${entry.why}`)));
  }

  for (const entry of data.diary) {
    $('diary').append(el('article', { class: 'entry diary-entry' },
      handwriting(entry.text),
      el('aside', { class: 'muted' },
        el('div', {}, entry.when),
        el('div', {}, 'Hon tänkte samtidigt:'),
        el('em', { lang: 'en' }, entry.thought))));
  }

  for (const [label, value] of data.tokens) {
    $('tokens').append(el('div', {}, el('dt', {}, label), el('dd', {}, value)));
  }

  showMembers(data.members, 'world');
  for (const button of document.querySelectorAll('[data-sort]')) {
    button.addEventListener('click', () => {
      for (const other of document.querySelectorAll('[data-sort]')) other.setAttribute('aria-pressed', other === button);
      showMembers(data.members, button.dataset.sort);
    });
  }

  $('bid-button').addEventListener('click', () => { $('bid-status').textContent = 'Det här är ett exempel. Inget bud skickas.'; });
  $('send-button').addEventListener('click', () => { $('send-status').textContent = 'Det här är ett exempel. Inget brev skickas.'; });

  buildTabs(data.diary.length > 0);
}

fetch('data.json')
  .then((response) => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  })
  .then(render)
  .catch((error) => {
    console.error(error);
    document.querySelector('main').prepend(el('p', { role: 'alert' }, 'Det gick inte att hämta data om Gerda.'));
  });
