const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'game-info.json');
const API = 'https://www.wikidata.org/w/api.php';
const UA = 'vgm-quiz/1.0 (game info lookup)';
const VIDEO_GAME = 'Q7889';
const key = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

let cache = {};
try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (err) {}
const pending = new Map();

async function api(params) {
  const r = await fetch(`${API}?${new URLSearchParams({ format: 'json', ...params })}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`wikidata ${r.status}`);
  return r.json();
}

const values = claims => (claims || []).filter(c => c.rank !== 'deprecated' && c.mainsnak.datavalue).map(c => c.mainsnak.datavalue.value);

function firstDate(claims) {
  const dates = values(claims).filter(v => /^\+\d{4}-/.test(v.time || '')).sort((a, b) =>
    a.time.slice(1, 5) - b.time.slice(1, 5) || b.precision - a.precision || (a.time < b.time ? -1 : 1));
  if (!dates.length) return '';
  const { time, precision } = dates[0];
  return time.slice(1, precision >= 11 ? 11 : precision === 10 ? 8 : 5);
}

async function lookup(game, aliases) {
  const names = [game, ...aliases].filter(n => key(n));
  for (const name of names.slice(0, 4)) {
    const q = name.replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
    const found = await api({ action: 'query', list: 'search', srsearch: `${q} haswbstatement:P31=${VIDEO_GAME}`, srlimit: 20 });
    const ids = found.query.search.map(r => r.title);
    if (!ids.length) continue;
    const { entities } = await api({ action: 'wbgetentities', ids: ids.join('|'), props: 'labels|aliases|claims', languages: 'mul|en|es' });
    const list = ids.map(id => entities[id]).filter(Boolean);
    const titles = e => [...Object.values(e.labels || {}), ...Object.values(e.aliases || {}).flat()].map(l => key(l.value));
    const e = list.find(e => titles(e).includes(key(name))) || (name === game && list.find(e => titles(e).some(t => t.includes(key(name)))));
    if (!e) continue;
    const platforms = values(e.claims.P400).map(v => v.id).slice(0, 6);
    const composers = values(e.claims.P86).map(v => v.id).slice(0, 4);
    const refs = [...platforms, ...composers];
    const labels = refs.length ? (await api({ action: 'wbgetentities', ids: refs.join('|'), props: 'labels', languages: 'es|en|mul' })).entities : {};
    const label = id => { const l = (labels[id] || {}).labels || {}; return (l.es || l.en || l.mul || {}).value; };
    return { date: firstDate(e.claims.P577), platforms: platforms.map(label).filter(Boolean), composers: composers.map(label).filter(Boolean) };
  }
  return {};
}

function get(game) {
  return cache[key(game)] || null;
}

function set(game, info) {
  cache[key(game)] = info;
  fs.writeFile(FILE, JSON.stringify(cache, null, 2), () => {});
}

function fetchInfo(game, aliases = []) {
  const k = key(game);
  if (!k || cache[k]) return Promise.resolve(cache[k] || null);
  if (!pending.has(k)) {
    pending.set(k, lookup(game, aliases).then(info => {
      cache[k] = info;
      fs.writeFile(FILE, JSON.stringify(cache, null, 2), () => {});
      return info;
    }).catch(() => null).finally(() => pending.delete(k)));
  }
  return pending.get(k);
}

module.exports = { get, set, fetchInfo, lookup };
