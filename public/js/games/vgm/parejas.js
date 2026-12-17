const W = 1140;
const BORDER = 6;
const TILE = 120;
const HOME_Y = 70, HOME_GAP = 44;
const DOCK_Y = 330, DOCK_GAP = 14, DOCK_STEP = 380, DOCK_PAD = 16, DOCK_TOP = 46;
const TILT = 6;
const REACH = 0.6;
const CLIP = 15;
const FLIP = 90;
const OUT = 500;

const stage = document.getElementById('vgm-stage');
let round = null;
let player = null;
let held = null;
let sounding = null;

const homeX = (id, count) => (W - count * TILE - (count - 1) * HOME_GAP) / 2 + id * (TILE + HOME_GAP);
const slotX = (slot, docks) => W / 2 + (slot >> 1) * DOCK_STEP - (docks - 1) * DOCK_STEP / 2 - TILE - DOCK_GAP / 2 + (slot & 1) * (TILE + DOCK_GAP);
const seat = (id) => {
  const tile = round.tiles[id];
  return tile.slot === null ? { x: homeX(id, round.tiles.length), y: HOME_Y, r: tile.tilt } : { x: slotX(tile.slot, round.docks.length), y: DOCK_Y, r: 0 };
};

function place(id, at = seat(id)) {
  round.tiles[id].el.style.transform = `translate(${at.x}px, ${at.y}px) rotate(${at.r || 0}deg)`;
}

function hush() {
  if (sounding === null) return;
  const tile = round.tiles[sounding];
  tile.sound.pause();
  tile.el.classList.remove('on');
  sounding = null;
}

function play(id) {
  if (sounding === id) return;
  hush();
  const tile = round.tiles[id];
  tile.sound.volume = player.volume;
  tile.sound.muted = player.muted;
  tile.sound.currentTime = 0;
  tile.sound.play().catch(() => {});
  tile.el.classList.add('on');
  sounding = id;
}

function spot(event) {
  const r = round.table.getBoundingClientRect(), scale = (W + BORDER * 2) / r.width;
  return { x: (event.clientX - r.left) * scale - BORDER, y: (event.clientY - r.top) * scale - BORDER };
}

function near(at) {
  let best = null, far = TILE * REACH;
  round.slots.forEach((_, slot) => {
    const gap = Math.hypot(at.x - slotX(slot, round.docks.length), at.y - DOCK_Y);
    if (gap < far) [best, far] = [slot, gap];
  });
  return best;
}

function mark(slot) {
  round.wells.forEach((well, k) => well.classList.toggle('over', k === slot));
}

function put(id, to) {
  const tile = round.tiles[id], from = tile.slot;
  if (from !== null) round.slots[from] = null;
  if (to !== null) {
    const other = round.slots[to];
    if (other !== null && other !== id) {
      round.tiles[other].slot = from;
      if (from !== null) round.slots[from] = other;
      place(other);
    }
    round.slots[to] = id;
  }
  tile.slot = to;
  place(id);
}

function press(event, id) {
  if (round.open || event.button) return;
  event.preventDefault();
  const at = spot(event), from = seat(id), tile = round.tiles[id];
  tile.el.setPointerCapture(event.pointerId);
  tile.el.classList.add('held');
  held = { id, dx: at.x - from.x, dy: at.y - from.y, x: from.x, y: from.y };
  play(id);
}

function drag(event) {
  if (!held) return;
  const at = spot(event);
  held.x = at.x - held.dx;
  held.y = at.y - held.dy;
  place(held.id, held);
  mark(near(held));
}

function drop() {
  if (!held) return;
  const { id } = held, to = near(held);
  held = null;
  round.tiles[id].el.classList.remove('held');
  mark(null);
  put(id, to);
  vgmParejas.send('parejasMove', round.slots);
}

function build(id, token) {
  const el = document.createElement('div');
  el.className = 'parejas-tile';
  el.innerHTML = '<span class="parejas-face"><img alt="" draggable="false"><b>?</b></span>';
  el.addEventListener('pointerdown', event => press(event, id));
  el.addEventListener('pointermove', drag);
  el.addEventListener('pointerup', drop);
  el.addEventListener('pointercancel', drop);
  el.addEventListener('pointerenter', () => { if (!held) play(id); });
  el.addEventListener('pointerleave', () => { if (!held && sounding === id) hush(); });
  const sound = new Audio(`/audio-stream/${token}`);
  sound.preload = 'auto';
  sound.addEventListener('timeupdate', () => { if (sound.currentTime > CLIP) sound.currentTime = 0; });
  return { el, sound, slot: null, tilt: (Math.random() * 2 - 1) * TILT };
}

export const vgmParejas = {
  send: null,
  start(view, audio, user) {
    this.stop();
    if (!view) return;
    player = audio;
    const dim = document.createElement('div');
    dim.className = 'puzzle-dim';
    const box = document.createElement('div');
    box.className = 'vgm-puzzle mine vgm-parejas';
    box.innerHTML = '<div class="puzzle-head"><img alt="" draggable="false"><b></b><span>Junta las canciones del mismo juego</span></div>'
      + '<div class="puzzle-time"><i></i></div>'
      + `<div class="puzzle-tray parejas-table">${Array.from({ length: view.pairs }, (_, dock) => `<div class="parejas-dock"><b>Pareja ${dock + 1}</b><i></i><i></i></div>`).join('')}</div>`;
    box.querySelector('.puzzle-head img').src = (user && user.profilePicture) || 'profiles/default.svg';
    box.querySelector('.puzzle-head b').textContent = user ? user.username : '';
    const bar = box.querySelector('.puzzle-time i');
    bar.style.animationDuration = `${view.time}ms`;
    bar.style.animationDelay = `${view.left - view.time}ms`;
    const table = box.querySelector('.parejas-table');
    const docks = [...table.querySelectorAll('.parejas-dock')];
    docks.forEach((dock, k) => {
      dock.style.left = `${slotX(k * 2, docks.length) - DOCK_PAD}px`;
      dock.style.top = `${DOCK_Y - DOCK_TOP}px`;
    });
    round = {
      box, dim, table, docks,
      wells: [...table.querySelectorAll('.parejas-dock i')],
      head: box.querySelector('.puzzle-head span'),
      tiles: view.tokens.map((token, id) => build(id, token)),
      slots: view.tokens.map(() => null),
      open: false
    };
    table.append(...round.tiles.map(tile => tile.el));
    (view.slots || []).forEach((id, slot) => {
      if (id === null || !round.tiles[id]) return;
      round.tiles[id].slot = slot;
      round.slots[slot] = id;
    });
    round.tiles.forEach((_, id) => place(id));
    stage.append(dim, box);
    if (view.reveal) this.done({ reveal: view.reveal, slots: view.slots });
  },
  done({ reveal, slots }) {
    if (!round || round.open) return;
    round.open = true;
    if (held) round.tiles[held.id].el.classList.remove('held');
    held = null;
    hush();
    mark(null);
    round.slots = round.slots.map((_, slot) => (slots ? slots[slot] : null));
    const good = round.docks.map((_, k) => {
      const [one, two] = [round.slots[k * 2], round.slots[k * 2 + 1]];
      return one !== null && two !== null && reveal[one].pair === reveal[two].pair;
    });
    const rest = round.docks.map((_, pair) => pair).filter(pair => !good.some((ok, k) => ok && reveal[round.slots[k * 2]].pair === pair));
    good.forEach((ok, k) => {
      if (ok) return;
      const pair = rest.shift();
      reveal.map((info, id) => id).filter(id => reveal[id].pair === pair).forEach((id, side) => { round.slots[k * 2 + side] = id; });
    });
    round.slots.forEach((id, slot) => {
      round.tiles[id].slot = slot;
      place(id);
    });
    reveal.forEach(({ game, song, cover }, id) => {
      const { el } = round.tiles[id], art = el.querySelector('img');
      el.title = `${game} - ${song}`;
      el.style.setProperty('--wait', `${round.tiles[id].slot * FLIP}ms`);
      art.addEventListener('load', () => el.classList.add('art'));
      if (cover) art.src = cover;
      el.classList.add('open');
    });
    round.docks.forEach((dock, k) => {
      dock.firstChild.textContent = reveal[round.slots[k * 2]].game;
      dock.firstChild.title = dock.firstChild.textContent;
      dock.classList.add(good[k] ? 'good' : 'bad');
    });
    const won = good.filter(Boolean).length;
    round.head.textContent = won === good.length ? 'Parejas completas' : `Tenías ${won} de ${good.length} parejas bien`;
    round.box.classList.add('done');
  },
  stop() {
    if (!round) return;
    const { box, dim, tiles } = round;
    hush();
    for (const tile of tiles) tile.sound.removeAttribute('src');
    box.classList.add('out');
    dim.classList.add('out');
    setTimeout(() => { box.remove(); dim.remove(); }, OUT);
    round = null;
    held = null;
  }
};
