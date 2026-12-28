{
const $ = (i) => document.getElementById(i);
const views = [...document.querySelectorAll('.view')];
function show() {
  const want = 'v-' + (location.hash.slice(1) || 'home');
  const v = views.find((x) => x.id === want) || views[0];
  for (const x of views) x.hidden = x !== v;
  const here = v.id === 'v-haunted-valley' ? '#packs' : '#' + v.id.slice(2);
  for (const a of $('links').children) a.getAttribute('href') === here ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  $('links').classList.remove('open'); $('menu').setAttribute('aria-expanded', 'false');
  scrollTo(0, 0);
}
addEventListener('hashchange', show);
$('menu').onclick = () => $('menu').setAttribute('aria-expanded', String($('links').classList.toggle('open')));

const mapCard = (m) => `<button type="button" data-map="${m.id}"><img src="img/${m.id}-s.webp" loading="lazy" alt=""><b>${m.n}</b><span>${m.w} × ${m.h} squares${m.pack ? ', in Haunted Valley' : ''}</span></button>`;
const roomCard = (r) => `<div class="room"><img src="img/room-${r.id}.webp" loading="lazy" alt=""><b>${r.n}</b><span>${r.pack ? 'In Haunted Valley' : 'Comes with the app'}</span></div>`;
function chips(box, names, pick) {
  box.innerHTML = names.map((n, i) => `<button type="button" aria-pressed="${!i}">${n}</button>`).join('');
  [...box.children].forEach((b, i) => { b.onclick = () => { for (const c of box.children) c.setAttribute('aria-pressed', String(c === b)); pick(i); }; });
  pick(0);
}
const kinds = [['All maps', () => true], ['Buildings', (m) => m.k === 'build'], ['Caves and crypts', (m) => m.k === 'deep'], ['Wilds', (m) => m.k === 'wilds']];
chips($('mapchips'), [...kinds.map((k) => k[0]), 'Rooms'], (i) => { $('mapgrid').innerHTML = i < 4 ? MAPS.filter(kinds[i][1]).map(mapCard).join('') : ROOMS.map(roomCard).join(''); });
const groups = Object.keys(PIECES);
chips($('packchips'), ['Maps and rooms', ...groups.map((g) => `${g} (${PIECES[g].length})`)], (i) => {
  $('packbody').innerHTML = i === 0
    ? `<div class="grid">${MAPS.filter((m) => m.pack).map(mapCard).join('')}${ROOMS.filter((r) => r.pack).map(roomCard).join('')}</div>`
    : `<div class="pieces${i === 1 ? ' gr' : ''}">${PIECES[groups[i - 1]].map((p) => `<div><img src="p/${p.id}.webp" loading="lazy" alt="">${p.n}</div>`).join('')}</div>`;
});

let list = [], at = 0;
function big() { const m = MAPS.find((x) => x.id === list[at]); $('bi').src = `img/${m.id}.webp`; $('bi').alt = m.n; $('bn').textContent = m.n; $('bb').textContent = m.b; }
const step = (n) => { at = (at + n + list.length) % list.length; big(); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-map]'); if (!b) return;
  list = [...b.parentElement.querySelectorAll('[data-map]')].map((x) => x.dataset.map); at = list.indexOf(b.dataset.map); big(); $('big').showModal();
});
$('bx').onclick = () => $('big').close(); $('bp').onclick = () => step(-1); $('bq').onclick = () => step(1);
$('big').onclick = (e) => { if (e.target === $('big')) $('big').close(); };
$('big').onkeydown = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
show();
}
