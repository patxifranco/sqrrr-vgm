import { socketManager } from './js/core/index.js';
import { makeDraggable } from './js/ui/drag.js';

const socket = socketManager.socket;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt2 = s => { s = Math.max(0, Math.floor(s || 0)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const proxied = url => new URL(`/tierlist/audio?u=${encodeURIComponent(url)}`, location.href).href;

const SRC_ICON = {
  kh: '<svg class="tl-ico" viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  yt: '<svg class="tl-ico" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9l5 3-5 3z" fill="currentColor" stroke="none"/></svg>'
};
$('va-src').querySelector('.kh .va-src-ico').innerHTML = SRC_ICON.kh;
$('va-src').querySelector('.yt .va-src-ico').innerHTML = SRC_ICON.yt;
const audio = $('va-audio');
let ytApi = null;
const yt = { player: null, making: null, id: null, sought: null, from: 0, since: 0 };
function ytTime() {
  const t = (yt.player && yt.player.getCurrentTime()) || 0;
  if (yt.sought === null) return t;
  const moved = Math.abs(t - yt.from) > (Date.now() - yt.since) / 1000 + 1;
  if (!moved && Math.abs(t - yt.sought) > 1.5) return yt.sought;
  yt.sought = null;
  return t;
}
const media = {
  get src() { return yt.id || audio.src; },
  get paused() { return yt.id ? !yt.player || yt.player.getPlayerState() !== 1 : audio.paused; },
  get duration() { return yt.id ? (yt.player && yt.player.getDuration()) || 0 : audio.duration; },
  get currentTime() { return yt.id ? ytTime() : audio.currentTime; },
  set currentTime(t) {
    if (!yt.id) audio.currentTime = t;
    else if (yt.player) { yt.from = yt.player.getCurrentTime() || 0; yt.since = Date.now(); yt.sought = t; yt.player.seekTo(t, true); }
  },
  play() { if (!yt.id) return audio.play(); if (yt.player) yt.player.playVideo(); return Promise.resolve(); },
  pause() { if (!yt.id) audio.pause(); else if (yt.player) yt.player.pauseVideo(); },
  clear() { audio.pause(); audio.removeAttribute('src'); if (yt.player) yt.player.stopVideo(); yt.id = yt.sought = null; $('va-yt').hidden = true; }
};
let src = $('va-src').dataset.src, results = null, album = null, track = null, trackIndex = -1, busy = false;
let actx = null, analyser = null, freq = null, visAngle = 0;
const vis = $('va-vis'), vctx = vis.getContext('2d');

const status = t => { $('va-status').textContent = t; };
const SEG = 24;
$('va-loading-bar').innerHTML = Array(SEG).fill('<div class="msn-file-progress-segment"></div>').join('');
const segs = [...$('va-loading-bar').children];
let loadTimer = null, loadPos = 0;
function loading(text) {
  const bar = $('va-loading-bar');
  if (!text) { bar.hidden = true; clearInterval(loadTimer); loadTimer = null; return; }
  status(text);
  bar.hidden = false;
  if (!loadTimer) loadTimer = setInterval(() => { loadPos = (loadPos + 1) % SEG; segs.forEach((s, i) => s.classList.toggle('filled', (i - loadPos + SEG) % SEG < 4)); }, 80);
}
let seeking = false, libView = 'results', mineId = null;
function ytLoad(id) {
  yt.id = id;
  $('va-yt').hidden = false;
  ytApi = ytApi || new Promise(resolve => {
    window.onYouTubeIframeAPIReady = resolve;
    document.head.appendChild(Object.assign(document.createElement('script'), { src: 'https://www.youtube.com/iframe_api' }));
  });
  const making = yt.making = yt.making || ytApi.then(() => new Promise(resolve => {
    $('va-yt').innerHTML = '<div></div>';
    new YT.Player($('va-yt').firstChild, { width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0 }, events: { onReady: e => resolve(e.target), onStateChange: ytState, onError: ytError } });
  }));
  making.then(player => {
    if (yt.making !== making) return;
    yt.player = player;
    if (yt.id !== id) return;
    player.setVolume(audio.volume * 100);
    if (audio.muted) player.mute(); else player.unMute();
    player.loadVideoById(id);
  });
}
function ytDrop() {
  if (yt.id) media.clear();
  if (yt.player) yt.player.destroy();
  yt.player = yt.making = null;
}
function ytState(e) {
  if (!yt.id) return;
  if (e.data === 1) { loading(null); if (track) status(track.song); onPlay(); }
  else if (e.data !== 3) onPause();
}
function ytError() {
  if (!yt.id) return;
  loading(null);
  status('YouTube no deja reproducir este vídeo aquí');
}
setInterval(() => { if (yt.id && yt.player) onTime(); }, 250);
function stopMine() {
  if (mineId === null) return;
  mineId = null;
  media.clear();
  $('va-lcd').textContent = 'Elige una pista';
  for (const r of $('va-mine').querySelectorAll('tr.on')) r.classList.remove('on');
}
function show(view) {
  $('va-dlg').hidden = true;
  if (view !== 'mine') stopMine();
  for (const v of ['results', 'album', 'mine']) $(`va-${v}`).hidden = v !== view;
  if (view !== 'mine') libView = view;
  document.querySelector('.wmp-lib').dataset.view = view;
  $('va-lib-btn').classList.toggle('on', view !== 'mine');
  $('va-mine-btn').classList.toggle('on', view === 'mine');
  $('va-libtitle').textContent = view === 'mine' ? 'Canciones añadidas' : 'Biblioteca multimedia';
}

function ensureVis() {
  if (actx || !window.AudioContext) return;
  try {
    actx = new AudioContext();
    const node = actx.createMediaElementSource(audio);
    analyser = actx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.8;
    node.connect(analyser);
    analyser.connect(actx.destination);
    freq = new Uint8Array(analyser.frequencyBinCount);
  } catch (e) { actx = null; analyser = null; }
}
function drawVis() {
  const w = vis.width, h = vis.height;
  let level = 0;
  if (analyser && !audio.paused) { analyser.getByteFrequencyData(freq); for (let i = 0; i < 16; i++) level += freq[i]; level = level / (16 * 255); }
  vctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  vctx.fillRect(0, 0, w, h);
  vctx.globalCompositeOperation = 'lighter';
  visAngle += 0.01 + level * 0.04;
  for (let i = 0; i < 3; i++) {
    const a = visAngle * (i % 2 ? -1 : 1) + i * 2.1;
    const cx = w / 2 + Math.cos(a) * (40 + i * 25), cy = h / 2 + Math.sin(a * 1.3) * (20 + i * 10);
    const r = 40 + level * 120 + i * 18;
    const g = vctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255, 190, 90, ${0.35 + level * 0.5})`);
    g.addColorStop(0.5, `rgba(230, 110, 20, ${0.18 + level * 0.3})`);
    g.addColorStop(1, 'rgba(120, 40, 0, 0)');
    vctx.fillStyle = g;
    vctx.beginPath(); vctx.arc(cx, cy, r, 0, 6.2832); vctx.fill();
  }
  vctx.globalCompositeOperation = 'source-over';
  requestAnimationFrame(drawVis);
}
requestAnimationFrame(drawVis);

function renderResults() {
  if (!results) return;
  const list = src === 'kh' ? results.kh.map(r => ({ id: r.slug, title: r.title, thumb: r.thumb, meta: [r.type, r.year].filter(Boolean).join(' · ') })) : results.yt.map(r => ({ id: r.id, kind: r.kind, title: r.title, thumb: r.thumb, meta: `${r.kind === 'video' ? r.duration : r.count + ' vídeos'} · ${r.channel}` }));
  for (const s of ['kh', 'yt']) $('va-src').querySelector(`.${s} b`).textContent = (s === 'kh' ? results.kh : results.yt).length || '';
  $('va-results').innerHTML = list.length ? list.map(r => `<button class="va-card" data-id="${esc(r.id)}" data-kind="${esc(r.kind || '')}"><span class="va-cover" style="background-image:url('${esc(r.thumb || '')}')"></span><span class="va-card-title">${esc(r.title)}</span><small>${esc(r.meta)}</small></button>`).join('') : `<p class="va-empty">${src === 'kh' && results.khDown ? 'khinsider no deja buscar ahora mismo. Prueba con YouTube.' : 'No se encontró nada.'}</p>`;
  show('results');
}

function renderAlbum() {
  $('va-album-title').textContent = album.title;
  $('va-album-cover').style.backgroundImage = `url('${album.cover || ''}')`;
  $('va-tracks').innerHTML = album.tracks.map((t, i) => `<tr data-i="${i}"${t.added ? ' class="added"' : ''}><td>${t.disc > 1 ? t.disc + '-' : ''}${t.num}</td><td>${esc(t.name)}</td><td>${esc(t.duration || '')}</td></tr>`).join('');
  show('album');
}

function renderMeta() {
  $('va-game').textContent = track ? album.game : '';
  $('va-song').textContent = track ? track.song : '';
  $('va-submit').disabled = !track || busy || !media.src || !!track.added;
}

function pickTrack(i) {
  if (!album || !album.tracks[i]) return;
  ensureVis();
  trackIndex = i;
  track = album.tracks[i];
  $('va-dlg').hidden = true;
  [...$('va-tracks').rows].forEach(r => r.classList.toggle('on', +r.dataset.i === i));
  media.clear();
  $('va-lcd').textContent = album.source === 'kh' ? 'Cargando...' : track.song;
  $('va-submit-msg').textContent = track.added ? 'Ya está en el VGM' : '';
  loading(`Cargando "${track.song}"...`);
  if (album.source === 'yt') ytLoad(track.ytId);
  else if (album.source === 'up') { audio.src = `/vgmadd/upload/${track.up}`; audio.play().catch(() => {}); }
  else socket.emit('vaStream', { source: 'kh', page: track.page });
  renderMeta();
}

socket.on('vaResults', (data) => {
  results = data;
  loading(null);
  status($('va-src').hidden ? `${data.yt.length} resultados para "${data.q}"` : `${data.khDown ? 'khinsider no responde ahora' : `${data.kh.length} en khinsider`} · ${data.yt.length} en YouTube para "${data.q}"`);
  if (!data.kh.length && data.yt.length) $('va-src').dataset.src = src = 'yt';
  renderResults();
});
socket.on('vaTracks', data => { album = data; loading(null); status(`${data.tracks.length} pistas`); renderAlbum(); if (data.tracks.length === 1) pickTrack(0); });
socket.on('vaStreamUrl', ({ page, ytId, url }) => {
  if (!track || (track.page !== page && track.ytId !== ytId)) return;
  audio.src = proxied(url);
  audio.play().catch(() => {});
  $('va-lcd').textContent = track.song;
  renderMeta();
});
audio.addEventListener('canplay', () => { loading(null); if (track) status(track.song); });
audio.addEventListener('error', () => { if (audio.src) { loading(null); status('No se puede reproducir ese archivo aquí'); } });
socket.on('vaProgress', ({ message }) => { status(message); $('va-submit-msg').textContent = message; });
socket.on('vaDone', ({ song, total }) => {
  busy = false;
  renderMeta();
  $('va-submit-msg').textContent = `Añadida. El VGM tiene ahora ${total} canciones.`;
  status(`"${song.song}" añadida`);
});
let mineSongs = [], mineAdmin = false, mineSort = { key: null, dir: 1 };
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function renderMine() {
  const q = fold($('va-q').value.trim());
  let list = mineSongs.filter(s => !q || fold(`${s.song} ${s.game} ${s.addedBy}`).includes(q));
  if (mineSort.key) {
    const num = { start: s => s.start, plays: s => s.plays, rate: s => s.attempts ? s.hits / s.attempts : -1, avg: s => s.hits ? s.timeSum / s.hits : 1e9 };
    const val = s => num[mineSort.key] ? num[mineSort.key](s) : fold(s[mineSort.key]);
    list = [...list].sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * mineSort.dir);
  }
  const th = (k, label) => `<th data-k="${k}" class="${mineSort.key === k ? (mineSort.dir > 0 ? 'asc' : 'desc') : ''}">${label}</th>`;
  $('va-mine').innerHTML = mineSongs.length
    ? `<table class="va-tracks va-mine"><thead><tr>${th('song', 'Canción')}${th('game', 'Juego')}${th('start', 'Inicio')}${th('plays', 'Veces')}${th('rate', 'Aciertos')}${th('avg', 'Media')}${th('addedBy', 'Añadida por')}<th></th></tr></thead><tbody>${list.map(s => `<tr data-id="${s.id}" data-aliases="${esc((s.aliases || []).join(', '))}"><td>${s.cover ? `<img class="va-mine-cover" src="${esc(s.cover)}" alt="">` : '<i class="va-mine-cover"></i>'}${esc(s.song)}</td><td>${esc(s.game)}</td><td>${fmt2(s.start)}</td><td>${s.plays}</td><td>${s.attempts ? Math.round(s.hits / s.attempts * 100) + '%' : '–'}</td><td>${s.hits ? (s.timeSum / s.hits).toFixed(1) + ' s' : '–'}</td><td><b style="color:${esc(s.color || '#000')}">${esc(s.addedBy)}</b></td><td><button class="va-edit" title="Editar nombres">&#x270E;</button><button class="va-x" title="Quitar del VGM">&#x2715;</button></td></tr>`).join('')}</tbody></table>`
    : `<p class="va-empty">${mineAdmin ? 'No hay canciones añadidas.' : 'No has añadido ninguna canción.'}</p>`;
  status(`${list.length} ${list.length === 1 ? 'canción' : 'canciones'}`);
  if (mineId !== null) { const r = $('va-mine').querySelector(`tr[data-id="${mineId}"]`); if (r) r.classList.add('on'); }
}
socket.on('vaMineList', ({ admin, songs }) => {
  loading(null);
  if (mineId !== null && !songs.some(s => s.id === mineId)) stopMine();
  mineSongs = songs;
  mineAdmin = admin;
  show('mine');
  renderMine();
});
$('va-q').addEventListener('input', () => { if (document.querySelector('.wmp-lib').dataset.view === 'mine') renderMine(); });
socket.on('vaMineUrl', ({ id, url }) => {
  if (id !== mineId) return;
  media.clear();
  audio.src = url;
  audio.play().catch(() => {});
});
socket.on('vaError', ({ message }) => { busy = false; loading(null); renderMeta(); $('va-submit-msg').textContent = message; status(message); });

function search() {
  const q = $('va-q').value.trim();
  if (!q) return;
  status('Buscando...');
  $('va-results').innerHTML = '';
  show('results');
  loading(`Buscando "${q}"...`);
  socket.emit('vaSearch', { q, kh: !$('va-src').hidden });
}
$('va-go').addEventListener('click', search);
$('va-q').addEventListener('keydown', e => { if (e.key === 'Enter' && document.querySelector('.wmp-lib').dataset.view !== 'mine') search(); });
$('va-src').addEventListener('click', () => { src = src === 'kh' ? 'yt' : 'kh'; $('va-src').dataset.src = src; renderResults(); });
$('va-results').addEventListener('click', e => {
  const c = e.target.closest('.va-card');
  if (!c) return;
  status('Abriendo...');
  loading(`Abriendo "${c.querySelector('.va-card-title').textContent}"...`);
  const hit = (src === 'yt' && results.yt.find(r => r.id === c.dataset.id)) || {};
  socket.emit('vaOpen', { source: src, id: c.dataset.id, kind: c.dataset.kind, title: hit.title, duration: hit.duration });
});
$('va-album-back').addEventListener('click', () => { media.pause(); show('results'); });
$('va-up').addEventListener('click', () => $('va-file').click());
let sending = null;
$('va-file').addEventListener('change', () => {
  sending = $('va-file').files[0];
  $('va-file').value = '';
  if (!sending) return;
  loading(`Subiendo "${sending.name}"...`);
  socket.emit('vaUpload', { name: sending.name, size: sending.size, type: sending.type });
});
socket.on('vaUploadTicket', async ({ ticket }) => {
  const file = sending;
  sending = null;
  if (!file) return;
  try {
    const r = await fetch(`/vgmadd/upload/${ticket}`, { method: 'POST', body: file });
    if (!r.ok) throw new Error(r.status);
    socket.emit('vaOpen', { source: 'up', id: ticket });
  } catch (e) {
    loading(null);
    status('No se pudo subir el archivo');
  }
});
$('va-mine-btn').addEventListener('click', () => { $('va-q').value = ''; loading('Cargando...'); socket.emit('vaMine'); });
$('va-lib-btn').addEventListener('click', () => { $('va-q').value = ''; show(libView); status('Listo'); });
$('va-mine').addEventListener('click', e => {
  const h = e.target.closest('th[data-k]');
  if (h) { mineSort = { key: h.dataset.k, dir: mineSort.key === h.dataset.k ? -mineSort.dir : 1 }; return renderMine(); }
  const b = e.target.closest('.va-x');
  const row = e.target.closest('tr[data-id]');
  if (e.target.closest('.va-edit')) return openDlg('edit', +row.dataset.id, row.cells[1].textContent, row.cells[0].textContent, row.dataset.aliases);
  if (!b) {
    if (!row) return;
    const id = +row.dataset.id;
    if (id === mineId) return stopMine();
    stopMine();
    ensureVis();
    mineId = id;
    row.classList.add('on');
    $('va-lcd').textContent = `${row.cells[0].textContent} - ${row.cells[1].textContent}`;
    socket.emit('vaPlayMine', { id });
    return;
  }
  if (b.classList.contains('arm')) { socket.emit('vaRemove', { id: +b.closest('tr').dataset.id }); return; }
  b.classList.add('arm');
  b.textContent = '¿Seguro?';
  setTimeout(() => { b.classList.remove('arm'); b.innerHTML = '&#x2715;'; }, 3000);
});
$('va-tracks').addEventListener('click', e => { const r = e.target.closest('tr'); if (r) pickTrack(+r.dataset.i); });

$('va-play').addEventListener('click', () => { if (!media.src) return; media.paused ? media.play().catch(() => {}) : media.pause(); });
$('va-stop').addEventListener('click', () => { if (!media.src) return; media.pause(); media.currentTime = 0; });
$('va-prev').addEventListener('click', () => pickTrack(trackIndex - 1));
$('va-next').addEventListener('click', () => pickTrack(trackIndex + 1));
$('va-mute').addEventListener('click', () => {
  audio.muted = !audio.muted;
  $('va-mute').classList.toggle('muted', audio.muted);
  if (yt.player) audio.muted ? yt.player.mute() : yt.player.unMute();
});
$('va-seek').addEventListener('pointerdown', () => { seeking = true; });
window.addEventListener('pointerup', () => { seeking = false; });
$('va-seek').addEventListener('input', e => { if (media.duration) $('va-time').textContent = `${fmt2(e.target.value / 1000 * media.duration)} / ${fmt2(media.duration)}`; });
$('va-seek').addEventListener('change', e => { seeking = false; if (media.duration) media.currentTime = e.target.value / 1000 * media.duration; });
$('va-vol').addEventListener('input', e => { audio.volume = e.target.value / 100; localStorage.setItem('vaVolume', audio.volume); if (yt.player) yt.player.setVolume(+e.target.value); });
audio.volume = localStorage.getItem('vaVolume') === null ? 0.8 : Math.min(1, Math.max(0, +localStorage.getItem('vaVolume')));
$('va-vol').value = Math.round(audio.volume * 100);
function onTime() {
  const t = `${fmt2(media.currentTime)} / ${fmt2(media.duration)}`;
  $('va-time').textContent = t;
  if (media.duration && !seeking) {
    $('va-seek').value = Math.round(media.currentTime / media.duration * 1000);
    $('va-dlg-seek').value = $('va-seek').value;
    $('va-dlg-time').textContent = t;
  }
  renderMeta();
}
function onPlay() { $('va-play').classList.add('playing'); $('va-dlg-play').classList.add('playing'); }
function onPause() { $('va-play').classList.remove('playing'); $('va-dlg-play').classList.remove('playing'); }
audio.addEventListener('timeupdate', onTime);
audio.addEventListener('play', onPlay);
audio.addEventListener('pause', onPause);

const dlg = $('va-dlg');
let editId = null;
function addAliasRow(value, field) {
  const row = document.createElement('div');
  row.className = 'va-alias-row';
  row.dataset.field = field || `alias:c${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(0, 22);
  row.innerHTML = '<input type="text" maxlength="80" autocomplete="off"><button class="va-alias-x" type="button" title="Quitar">&#x2715;</button>';
  row.querySelector('input').value = value || '';
  $('va-dlg-aliases').appendChild(row);
  return row;
}
let editSession = null, editMe = null, editFresh = false;
const INFO = ['date', 'composers', 'platforms'];
const fieldOf = input => input === $('va-dlg-game') ? 'game' : input === $('va-dlg-song') ? 'song' : INFO.includes(input.id.slice(7)) ? input.id.slice(7) : (input.closest('.va-alias-row') || {}).dataset ? input.closest('.va-alias-row').dataset.field : null;
function setLock(input, field, drafts, locks, force) {
  if (!input) return;
  const l = locks[field], mine = document.activeElement === input;
  if ((force || !mine) && drafts[field] !== undefined && input.value !== drafts[field]) input.value = drafts[field];
  const other = !!l && l.user !== editMe;
  input.readOnly = other;
  if (other && mine) input.blur();
  input.style.boxShadow = l ? `0 0 0 2px ${l.color}` : '';
  let tag = input.parentElement.querySelector('.va-lock-tag');
  if (l) {
    if (!tag) { tag = document.createElement('i'); tag.className = 'va-lock-tag'; input.parentElement.appendChild(tag); }
    tag.textContent = l.user;
    tag.style.color = l.color;
  } else if (tag) tag.remove();
}
socket.on('vaEditState', ({ id, drafts, locks, me }) => {
  if (id !== editSession) return;
  if (me) editMe = me;
  const force = editFresh;
  editFresh = false;
  setLock($('va-dlg-game'), 'game', drafts, locks, force);
  setLock($('va-dlg-song'), 'song', drafts, locks, force);
  for (const field of INFO) setLock($(`va-dlg-${field}`), field, drafts, locks, force);
  const list = $('va-dlg-aliases');
  const keys = Object.keys(drafts).filter(k => k.startsWith('alias:'));
  for (const row of [...list.children]) if (!keys.includes(row.dataset.field)) row.remove();
  for (const k of keys) {
    const row = list.querySelector(`[data-field="${k}"]`) || addAliasRow(drafts[k], k);
    setLock(row.querySelector('input'), k, drafts, locks, force);
  }
  if (!list.children.length) addAliasRow('');
});
socket.on('vaEditSaved', ({ id, by }) => {
  if (id !== editSession) return;
  status(`Guardado por ${by}`);
  if (by !== editMe) closeDlg();
});
$('va-dlg').addEventListener('focusin', e => { const f = editSession !== null && e.target.matches('input[type="text"]') ? fieldOf(e.target) : null; if (f) socket.emit('vaEditFocus', { id: editSession, field: f }); });
$('va-dlg').addEventListener('focusout', e => { const f = editSession !== null && e.target.matches('input[type="text"]') ? fieldOf(e.target) : null; if (f) socket.emit('vaEditBlur', { id: editSession, field: f }); });
$('va-dlg').addEventListener('input', e => { const f = editSession !== null && e.target.matches('input[type="text"]') ? fieldOf(e.target) : null; if (f) socket.emit('vaEditInput', { id: editSession, field: f, value: e.target.value }); });
function setAliasRows(list) {
  $('va-dlg-aliases').innerHTML = '';
  for (const v of list.length ? list : ['']) addAliasRow(v);
}
const aliasValues = () => [...$('va-dlg-aliases').querySelectorAll('input')].map(i => i.value.trim()).filter(Boolean).join(', ');
$('va-dlg-alias-add').addEventListener('click', () => {
  const row = addAliasRow('');
  if (editSession !== null) socket.emit('vaEditInput', { id: editSession, field: row.dataset.field, value: '' });
  row.querySelector('input').focus();
});
$('va-dlg-aliases').addEventListener('click', e => {
  const x = e.target.closest('.va-alias-x');
  if (!x) return;
  const row = x.parentElement;
  if (row.querySelector('input').readOnly) return;
  if (editSession !== null) socket.emit('vaEditInput', { id: editSession, field: row.dataset.field, value: null });
  row.remove();
  if (!$('va-dlg-aliases').children.length) addAliasRow('');
});
function openDlg(mode, id, game, song, aliases) {
  editId = mode === 'edit' ? id : null;
  dlg.dataset.mode = mode;
  dlg.querySelector('.title-bar-text').textContent = mode === 'edit' ? 'Editar canción' : 'Añadir al VGM';
  $('va-dlg-ok').textContent = mode === 'edit' ? 'Guardar' : 'Añadir';
  for (const field of INFO) $(`va-dlg-${field}`).value = '';
  for (const el of [$('va-dlg-game'), $('va-dlg-song'), ...INFO.map(field => $(`va-dlg-${field}`))]) { el.readOnly = false; el.style.boxShadow = ''; const t = el.parentElement.querySelector('.va-lock-tag'); if (t) t.remove(); }
  $('va-dlg-game').value = game;
  $('va-dlg-song').value = song;
  setAliasRows(String(aliases || '').split(',').map(s => s.trim()).filter(Boolean));
  if (mode === 'edit') { editSession = id; editFresh = true; socket.emit('vaEditOpen', { id }); }
  dlg.hidden = false;
  $('va-dlg-game').focus();
}
let dlgOnly = false;
function closeDlg() {
  dlg.hidden = true;
  if (editSession !== null) { socket.emit('vaEditClose', { id: editSession }); editSession = null; }
  if (editId === null) media.pause();
  editId = null;
  if (dlgOnly) { dlgOnly = false; closeMini(); }
}
document.addEventListener('vaEdit', e => { openMini(); dlgOnly = true; openDlg('edit', e.detail.id, e.detail.game, e.detail.song, e.detail.aliases); });
$('va-submit').addEventListener('click', () => {
  if (!track || busy || !media.src) return;
  media.pause();
  media.currentTime = 0;
  $('va-dlg-seek').value = 0;
  $('va-dlg-time').textContent = `00:00 / ${fmt2(media.duration)}`;
  openDlg('add', null, album.game, track.song);
});
$('va-dlg-play').addEventListener('click', () => { media.paused ? media.play().catch(() => {}) : media.pause(); });
$('va-dlg-seek').addEventListener('pointerdown', () => { seeking = true; });
$('va-dlg-seek').addEventListener('input', e => { if (media.duration) $('va-dlg-time').textContent = `${fmt2(e.target.value / 1000 * media.duration)} / ${fmt2(media.duration)}`; });
$('va-dlg-seek').addEventListener('change', e => {
  seeking = false;
  if (!media.duration) return;
  media.currentTime = e.target.value / 1000 * media.duration;
});
$('va-dlg-x').addEventListener('click', closeDlg);
$('va-dlg-cancel').addEventListener('click', closeDlg);
$('va-dlg-ok').addEventListener('click', () => {
  const game = $('va-dlg-game').value.trim(), song = $('va-dlg-song').value.trim(), aliases = aliasValues();
  if (!game || !song) return;
  if (editId !== null) { socket.emit('vaRename', { id: editId, game, song, aliases, ...Object.fromEntries(INFO.map(field => [field, $(`va-dlg-${field}`).value])) }); return closeDlg(); }
  if (!track || busy || !media.src) return;
  busy = true;
  renderMeta();
  closeDlg();
  $('va-submit-msg').textContent = 'Enviando...';
  socket.emit('vaSubmit', { source: album.source, page: track.page, ytId: track.ytId, up: track.up, start: media.currentTime, game, song, aliases, cover: track.thumb || album.cover || '' });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden) closeDlg(); });
dlg.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeDlg();
  else if (e.key === 'Enter' && e.target.type === 'text') $('va-dlg-ok').click();
});

const win = document.querySelector('#vgm-add-screen .wmp-win');
let mini = false, undrag = null;
function openMini() {
  if (mini) return;
  mini = true;
  win.classList.add('va-mini');
  win.style.left = `${Math.max(0, Math.round((innerWidth - 460) / 2))}px`;
  win.style.top = '90px';
  ytDrop();
  document.body.appendChild(win);
  undrag = makeDraggable(win, '.title-bar');
  $('va-q').focus();
}
function closeMini() {
  if (!mini) return;
  mini = false;
  undrag(); undrag = null;
  dlg.hidden = true;
  stopMine();
  loading(null);
  media.clear();
  ytDrop();
  win.classList.remove('va-mini');
  win.style.left = win.style.top = win.style.transform = '';
  $('vgm-add-screen').appendChild(win);
}
function leave() {
  if (mini) return closeMini();
  dlg.hidden = true;
  stopMine();
  loading(null);
  media.clear();
  document.dispatchEvent(new CustomEvent('showScreen', { detail: 'vgmChoice' }));
}
$('va-close').addEventListener('click', leave);
$('va-back').addEventListener('click', leave);
document.addEventListener('vaMini', e => (e.detail ? openMini() : closeMini()));
