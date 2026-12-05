const STAGE_W = 1920, STAGE_H = 1080;
const BOX_W = 1000, BOX_H = 530;
const AREA_X = 30, AREA_Y = 50, AREA_W = 1860, AREA_H = 700;
const GAP = 24;
const OTHERS = 0.85;
const PIECE_W = 100, PIECE_H = 96;
const TRAY_X = 30, TRAY_Y = 70, TRAY_W = 940, TRAY_H = 250;
const TRAY_PAD = 12;
const TILT = 7;
const SLOT_X = 122, SLOT_Y = 377, SLOT_STEP = 106;
const DROP_Y = 335;
const SEND = 50;
const REMOTE = 300;
const SHRINK = 500;
const WAVE_FILL = 0.44;
const STRIP_W = 100, STRIP_H = 64;

const stage = document.getElementById('vgm-stage');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const letter = id => String.fromCharCode(65 + id);
const mouse = { x: 0, y: 0 };
let engine = null;
let round = null;
let dim = null;
let mine = null;
let player = null;
let sound = null;
let span = 0;
let voice = null;
let sounding = null;
let started = 0;
let run = null;
let rest = null;
let tail = [];
let held = null;
let sent = 0;
let frame = 0;

function wire() {
  if (engine) return engine;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const wake = () => { if (ctx.state === 'suspended') ctx.resume(); };
  document.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', wake);
  wake();
  return (engine = { ctx, gain });
}

async function load(board) {
  const { ctx } = wire();
  const decoded = await fetch(`/audio-stream/${board.token}`).then(response => response.arrayBuffer()).then(data => ctx.decodeAudioData(data));
  if (mine !== board) return;
  sound = decoded;
  span = Math.min(round.piece, decoded.duration / board.cut.length);
  board.wave = measure(decoded.getChannelData(0), span * decoded.sampleRate, board.cut);
  paint(board);
  vgmPuzzle.send('puzzleWave', board.wave);
}

function measure(data, each, cut) {
  const columns = PIECE_W * 2;
  const per = each / columns;
  const wave = [];
  let loud = 0.01;
  for (let i = 0, end = Math.min(data.length, each * cut.length); i < end; i++) loud = Math.max(loud, Math.abs(data[i]));
  for (const real of cut) {
    for (let x = 0; x < columns; x++) {
      let low = 0, high = 0;
      for (let k = Math.floor(real * each + x * per), end = Math.min(data.length, Math.floor(real * each + (x + 1) * per)); k < end; k++) {
        if (data[k] < low) low = data[k];
        else if (data[k] > high) high = data[k];
      }
      wave.push(Math.round(-low / loud * 255), Math.round(high / loud * 255));
    }
  }
  return wave;
}

function paint(board) {
  if (!board.wave) return;
  const columns = board.wave.length / 2 / board.pieces.length;
  board.pieces.forEach((piece, id) => {
    const canvas = piece.firstChild;
    const pen = canvas.getContext('2d');
    const wide = canvas.width / columns;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = '#bcd8ff';
    for (let x = 0; x < columns; x++) {
      const low = board.wave[(id * columns + x) * 2] / 255, high = board.wave[(id * columns + x) * 2 + 1] / 255;
      pen.fillRect(x * wide, (0.5 - high * WAVE_FILL) * canvas.height, wide, Math.max(2, (high + low) * WAVE_FILL * canvas.height));
    }
  });
}

function hush() {
  const old = voice;
  voice = null;
  sounding = null;
  if (old) old.stop();
}

function play(id, offset = 0, then) {
  hush();
  if (!sound) return;
  const source = engine.ctx.createBufferSource();
  source.buffer = sound;
  source.connect(engine.gain);
  source.onended = () => {
    if (voice !== source) return;
    voice = null;
    sounding = null;
    if (then) then();
  };
  source.start(0, mine.cut[id] * span + offset, span - offset);
  voice = source;
  sounding = id;
  started = engine.ctx.currentTime - offset;
}

function roll(first, offset = 0) {
  let slot = first;
  while (slot < mine.slots.length && mine.slots[slot] === null) slot++;
  if (slot >= mine.slots.length) {
    run = null;
    return;
  }
  run = { slot };
  play(mine.slots[slot], slot === first ? offset : 0, () => { if (run) roll(slot + 1); });
}

function toggle() {
  if (!sound || round.done) return;
  if (run) {
    rest = { slot: run.slot, offset: Math.min(span, engine.ctx.currentTime - started) };
    run = null;
    hush();
  } else {
    const from = rest || { slot: 0, offset: 0 };
    rest = null;
    roll(from.slot, from.offset);
  }
}

function fit(count) {
  let best = { scale: 0 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const scale = Math.min(1, (AREA_W - GAP * (columns - 1)) / columns / BOX_W, (AREA_H - GAP * (rows - 1)) / rows / BOX_H);
    if (scale > best.scale) best = { scale, columns, rows };
  }
  return best;
}

function seat(i, count, { scale, columns, rows }) {
  const row = Math.floor(i / columns);
  const across = Math.min(columns, count - row * columns);
  const w = BOX_W * scale, h = BOX_H * scale;
  return {
    scale,
    x: AREA_X + (AREA_W - across * w - (across - 1) * GAP) / 2 + (i % columns) * (w + GAP) + w / 2,
    y: AREA_Y + (AREA_H - rows * h - (rows - 1) * GAP) / 2 + row * (h + GAP) + h / 2
  };
}

function spot(board, id) {
  const slot = board.slots.indexOf(id);
  if (slot >= 0) return { x: SLOT_X + slot * SLOT_STEP, y: SLOT_Y, r: 0 };
  const columns = Math.ceil(board.cut.length / 2);
  const w = TRAY_W / columns, h = TRAY_H / 2;
  const [u, v, t] = board.scatter[id];
  return {
    x: TRAY_X + (id % columns) * w + TRAY_PAD + u * (w - PIECE_W - 2 * TRAY_PAD),
    y: TRAY_Y + Math.floor(id / columns) * h + TRAY_PAD + v * (h - PIECE_H - 2 * TRAY_PAD),
    r: (t * 2 - 1) * TILT
  };
}

function over() {
  const x = mouse.x - held.dx + PIECE_W / 2, y = mouse.y - held.dy + PIECE_H / 2;
  return y < DROP_Y ? null : clamp(Math.floor((x - SLOT_X + (SLOT_STEP - PIECE_W) / 2) / SLOT_STEP), 0, mine.cut.length - 1);
}

function point(e) {
  const r = stage.getBoundingClientRect();
  if (!r.width) return;
  mouse.x = ((e.clientX - r.left) / r.width * STAGE_W - mine.seat.x) / mine.seat.scale + BOX_W / 2;
  mouse.y = ((e.clientY - r.top) / r.height * STAGE_H - mine.seat.y) / mine.seat.scale + BOX_H / 2;
}

function grab(e, id) {
  if (e.button !== 0 || !round || round.done) return;
  e.preventDefault();
  point(e);
  const at = spot(mine, id);
  if (!mine.solved) held = { id, dx: mouse.x - at.x, dy: mouse.y - at.y };
  run = null;
  rest = null;
  play(id);
}

function drop() {
  if (!held) return;
  const { id } = held;
  const to = over();
  const from = mine.slots.indexOf(id);
  held = null;
  if (to === (from < 0 ? null : from)) return;
  if (from >= 0) mine.slots[from] = null;
  if (to !== null) {
    const other = mine.slots[to];
    mine.slots[to] = id;
    if (other !== null && from >= 0) mine.slots[from] = other;
  }
  vgmPuzzle.send('puzzleMove', mine.slots);
}

window.addEventListener('pointermove', (e) => {
  if (!held) return;
  if (!(e.buttons & 1)) return drop();
  point(e);
});
window.addEventListener('pointerup', drop);
window.addEventListener('pointercancel', drop);
window.addEventListener('blur', drop);

function label(board) {
  board.tip.textContent = board.solved ? (round.done || !board.mine ? 'Resuelto' : 'Resuelto. Esperando a los demás') : round.done ? 'Se acabó el tiempo' : board.mine ? 'Ordena los trozos de la canción' : '';
  board.box.classList.toggle('solved', board.solved);
  board.box.classList.toggle('done', round.done);
}

function build(board, place) {
  const box = document.createElement('div');
  box.className = board.mine ? 'vgm-puzzle mine' : 'vgm-puzzle';
  box.style.left = `${place.x - BOX_W / 2}px`;
  box.style.top = `${place.y - BOX_H / 2}px`;
  box.style.scale = place.scale * (board.mine ? 1 : OTHERS);
  box.innerHTML = '<div class="puzzle-head"><img alt="" draggable="false"><b></b><span></span></div>'
    + `<i class="puzzle-time"><i style="animation-duration:${round.time}ms;animation-delay:${-round.elapsed}ms"></i></i>`
    + '<i class="puzzle-tray"></i><i class="puzzle-line"></i>'
    + '<button class="wmp-btn wmp-big puzzle-play" title="Reproducir / pausa"><span class="ico-play"></span><span class="ico-pause"></span></button>'
    + board.cut.map((_, k) => `<i class="puzzle-slot" style="left:${SLOT_X + k * SLOT_STEP}px;top:${SLOT_Y}px">${k + 1}</i>`).join('')
    + board.cut.map((_, id) => `<div class="puzzle-piece"><canvas width="${PIECE_W * 2}" height="${PIECE_H * 2}"></canvas><b>${letter(id)}</b><i></i></div>`).join('');
  box.querySelector('img').src = board.avatar || 'profiles/default.svg';
  box.querySelector('.puzzle-head b').textContent = board.name;
  Object.assign(board, { box, seat: place, far: null, tip: box.querySelector('.puzzle-head span'), pieces: [...box.querySelectorAll('.puzzle-piece')], spots: [...box.querySelectorAll('.puzzle-slot')], button: box.querySelector('.puzzle-play') });
  if (board.mine) {
    board.pieces.forEach((piece, id) => piece.addEventListener('pointerdown', e => grab(e, id)));
    board.button.addEventListener('click', toggle);
  }
  label(board);
  paint(board);
  stage.appendChild(box);
}

function tick() {
  if (!round) return;
  const now = performance.now();
  engine.gain.gain.value = player.volume;
  if (held && now - sent > SEND) {
    sent = now;
    vgmPuzzle.send('puzzleDrag', { piece: held.id, x: mouse.x - held.dx, y: mouse.y - held.dy });
  }
  for (const board of round.boards) {
    if (!board.box) continue;
    const far = board.far && now - board.far.at < REMOTE ? board.far : null;
    const aim = board.mine && held ? over() : null;
    board.spots.forEach((slot, k) => slot.classList.toggle('over', k === aim));
    board.pieces.forEach((piece, id) => {
      const lifted = board.mine ? !!held && held.id === id : !!far && far.piece === id;
      const at = !lifted ? spot(board, id) : board.mine ? { x: mouse.x - held.dx, y: mouse.y - held.dy, r: 0 } : { x: far.x, y: far.y, r: 0 };
      piece.style.transform = `translate(${at.x}px, ${at.y}px) rotate(${at.r}deg)`;
      piece.classList.toggle('held', lifted);
      const on = board.mine && sounding === id;
      piece.classList.toggle('on', on);
      if (on) piece.lastChild.style.transform = `translateX(${clamp((engine.ctx.currentTime - started) / span, 0, 1) * PIECE_W}px)`;
    });
    if (board.mine) board.button.classList.toggle('playing', !!run);
  }
  frame = requestAnimationFrame(tick);
}

function shut() {
  if (dim) {
    const gone = dim;
    dim = null;
    gone.classList.add('out');
    setTimeout(() => gone.remove(), SHRINK);
  }
  if (!round) return;
  for (const board of round.boards) {
    const gone = board.box;
    if (!gone) continue;
    board.box = null;
    gone.classList.add('out');
    setTimeout(() => gone.remove(), SHRINK);
  }
}

function strip() {
  const out = document.createElement('span');
  out.className = 'puzzle-strip';
  const canvas = document.createElement('canvas');
  canvas.width = mine.cut.length * STRIP_W * 2;
  canvas.height = STRIP_H * 2;
  const pen = canvas.getContext('2d');
  pen.font = 'bold 26px Tahoma, sans-serif';
  mine.slots.forEach((id, k) => {
    const x = k * STRIP_W * 2;
    pen.drawImage(mine.pieces[id].firstChild, x, 0, STRIP_W * 2, canvas.height);
    pen.fillStyle = 'rgba(195, 224, 242, 0.75)';
    pen.fillText(letter(id), x + 12, 30);
    if (k) pen.fillRect(x - 2, 0, 4, canvas.height);
  });
  const mark = document.createElement('i');
  mark.style.animationDuration = `${mine.cut.length * span}s`;
  out.append(canvas, mark);
  return out;
}

const find = state => round && state ? round.boards.find(board => board.username === state.username) : null;

export const vgmPuzzle = {
  send: null,
  start(next, audio, me) {
    this.stop();
    if (!next || next.done) return;
    wire();
    player = audio;
    round = next;
    dim = document.createElement('i');
    dim.className = 'puzzle-dim';
    stage.appendChild(dim);
    const layout = fit(round.boards.length);
    round.boards.forEach((board, i) => {
      board.mine = board.username === me;
      build(board, seat(i, round.boards.length, layout));
    });
    mine = round.boards.find(board => board.mine) || null;
    if (mine) load(mine).catch(() => {});
    tick();
  },
  drag(hold) {
    const board = find(hold);
    if (board && !board.mine) board.far = { piece: hold.piece, x: hold.x, y: hold.y, at: performance.now() };
  },
  move(state) {
    const board = find(state);
    if (!board || board.mine) return;
    board.slots = state.slots;
    board.far = null;
  },
  wave(state) {
    const board = find(state);
    if (!board || board.mine) return;
    board.wave = state.wave;
    if (board.box) paint(board);
  },
  solved(state) {
    const board = find(state);
    if (!board) return;
    board.solved = true;
    if (board.mine) held = null;
    if (board.box) label(board);
  },
  done() {
    if (!round) return;
    round.done = true;
    held = null;
    run = null;
    rest = null;
    hush();
    for (const board of round.boards) {
      const spare = board.cut.map((_, id) => id).filter(id => !board.slots.includes(id));
      board.slots = board.slots.map(id => id ?? spare.shift());
      board.far = null;
      if (board.box) label(board);
    }
  },
  result() {
    if (!round) return null;
    shut();
    if (!mine || !sound) return null;
    const from = engine.ctx.currentTime + 0.05;
    tail = mine.slots.map((id, k) => {
      const source = engine.ctx.createBufferSource();
      source.buffer = sound;
      source.connect(engine.gain);
      source.start(from + k * span, mine.cut[id] * span, span);
      return source;
    });
    return strip();
  },
  stop() {
    cancelAnimationFrame(frame);
    hush();
    tail.forEach(source => source.stop());
    tail = [];
    shut();
    round = null;
    mine = null;
    sound = null;
    held = null;
    run = null;
    rest = null;
  }
};
