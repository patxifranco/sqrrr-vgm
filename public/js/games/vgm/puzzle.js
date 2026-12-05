const STAGE_W = 1920, STAGE_H = 1080;
const BOX_X = 460, BOX_Y = 170;
const PIECE_W = 132, PIECE_H = 96;
const TRAY_X = 30, TRAY_Y = 70, TRAY_W = 940, TRAY_H = 250;
const TRAY_PAD = 12;
const TILT = 7;
const SLOT_X = 127, SLOT_Y = 377, SLOT_STEP = 140;
const DROP_Y = 335;
const SEND = 50;
const REMOTE = 300;
const SHRINK = 500;
const WAVE_FILL = 0.44;
const STRIP_W = 110, STRIP_H = 64;

const stage = document.getElementById('vgm-stage');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const letter = id => String.fromCharCode(65 + id);
const mouse = { x: 0, y: 0 };
let engine = null;
let box = null;
let board = null;
let pieces = [];
let slots = [];
let button = null;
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
let remote = {};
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

async function load(url, round) {
  const { ctx } = wire();
  const decoded = await fetch(url).then(response => response.arrayBuffer()).then(data => ctx.decodeAudioData(data));
  if (board !== round) return;
  sound = decoded;
  span = Math.min(round.piece, decoded.duration / pieces.length);
  const data = decoded.getChannelData(0);
  const each = span * decoded.sampleRate;
  let loud = 0.01;
  for (let i = 0, end = Math.min(data.length, each * pieces.length); i < end; i++) loud = Math.max(loud, Math.abs(data[i]));
  pieces.forEach((piece, id) => paint(piece.firstChild, data, round.cut[id] * each, each, loud));
}

function paint(canvas, data, from, length, loud) {
  const pen = canvas.getContext('2d');
  const per = length / canvas.width;
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = '#bcd8ff';
  for (let x = 0; x < canvas.width; x++) {
    let low = 0, high = 0;
    for (let k = Math.floor(from + x * per), end = Math.min(data.length, Math.floor(from + (x + 1) * per)); k < end; k++) {
      if (data[k] < low) low = data[k];
      else if (data[k] > high) high = data[k];
    }
    pen.fillRect(x, (0.5 - high / loud * WAVE_FILL) * canvas.height, 1, Math.max(2, (high - low) / loud * WAVE_FILL * canvas.height));
  }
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
  source.start(0, board.cut[id] * span + offset, span - offset);
  voice = source;
  sounding = id;
  started = engine.ctx.currentTime - offset;
}

function roll(first, offset = 0) {
  let slot = first;
  while (slot < board.slots.length && board.slots[slot] === null) slot++;
  if (slot >= board.slots.length) {
    run = null;
    return;
  }
  run = { slot };
  play(board.slots[slot], slot === first ? offset : 0, () => { if (run) roll(slot + 1); });
}

function toggle() {
  if (!sound || board.done) return;
  if (run) {
    rest = { slot: run.slot, offset: engine.ctx.currentTime - started };
    run = null;
    hush();
  } else {
    const from = rest || { slot: 0, offset: 0 };
    rest = null;
    roll(from.slot, from.offset);
  }
}

function spot(id) {
  const slot = board.slots.indexOf(id);
  if (slot >= 0) return { x: SLOT_X + slot * SLOT_STEP, y: SLOT_Y, r: 0 };
  const columns = Math.ceil(pieces.length / 2);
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
  return y < DROP_Y ? null : clamp(Math.floor((x - SLOT_X + (SLOT_STEP - PIECE_W) / 2) / SLOT_STEP), 0, pieces.length - 1);
}

function point(e) {
  const r = stage.getBoundingClientRect();
  if (!r.width) return;
  mouse.x = (e.clientX - r.left) / r.width * STAGE_W - BOX_X;
  mouse.y = (e.clientY - r.top) / r.height * STAGE_H - BOX_Y;
}

function grab(e, id) {
  if (e.button !== 0 || !board || board.done) return;
  e.preventDefault();
  point(e);
  const at = spot(id);
  held = { id, dx: mouse.x - at.x, dy: mouse.y - at.y };
  run = null;
  rest = null;
  play(id);
}

function drop() {
  if (!held) return;
  const { id } = held;
  const to = over();
  const from = board.slots.indexOf(id);
  if (!board.done && to !== (from < 0 ? null : from)) {
    remote[id] = { x: mouse.x - held.dx, y: mouse.y - held.dy, at: performance.now() };
    vgmPuzzle.send('puzzleDrop', { piece: id, slot: to });
  }
  held = null;
}

window.addEventListener('pointermove', (e) => {
  if (!held) return;
  if (!(e.buttons & 1)) return drop();
  point(e);
});
window.addEventListener('pointerup', drop);
window.addEventListener('pointercancel', drop);
window.addEventListener('blur', drop);

function tick() {
  if (!board) return;
  const now = performance.now();
  engine.gain.gain.value = player.volume;
  if (box) {
    if (held && now - sent > SEND) {
      sent = now;
      vgmPuzzle.send('puzzleDrag', { piece: held.id, x: mouse.x - held.dx, y: mouse.y - held.dy });
    }
    const aim = held ? over() : null;
    slots.forEach((slot, k) => slot.classList.toggle('over', k === aim));
    pieces.forEach((piece, id) => {
      const mine = !!held && held.id === id;
      const far = !mine && remote[id] && now - remote[id].at < REMOTE ? remote[id] : null;
      const at = mine ? { x: mouse.x - held.dx, y: mouse.y - held.dy, r: 0 } : far ? { x: far.x, y: far.y, r: 0 } : spot(id);
      piece.style.transform = `translate(${at.x}px, ${at.y}px) rotate(${at.r}deg)`;
      piece.classList.toggle('held', mine);
      piece.classList.toggle('up', mine || !!far);
      piece.classList.toggle('on', sounding === id);
      if (sounding === id) piece.lastChild.style.transform = `translateX(${clamp((engine.ctx.currentTime - started) / span, 0, 1) * PIECE_W}px)`;
    });
    button.classList.toggle('playing', !!run);
  }
  frame = requestAnimationFrame(tick);
}

function shut() {
  if (!box) return;
  const gone = box;
  box = null;
  gone.classList.add('out');
  setTimeout(() => gone.remove(), SHRINK);
}

function strip() {
  const out = document.createElement('span');
  out.className = 'puzzle-strip';
  const canvas = document.createElement('canvas');
  canvas.width = pieces.length * STRIP_W * 2;
  canvas.height = STRIP_H * 2;
  const pen = canvas.getContext('2d');
  pen.font = 'bold 26px Tahoma, sans-serif';
  board.slots.forEach((id, k) => {
    const x = k * STRIP_W * 2;
    pen.drawImage(pieces[id].firstChild, x, 0, STRIP_W * 2, canvas.height);
    pen.fillStyle = 'rgba(195, 224, 242, 0.75)';
    pen.fillText(letter(id), x + 12, 30);
    if (k) pen.fillRect(x - 2, 0, 4, canvas.height);
  });
  const mark = document.createElement('i');
  mark.style.animationDuration = `${pieces.length * span}s`;
  out.append(canvas, mark);
  return out;
}

export const vgmPuzzle = {
  send: null,
  start(round, url, audio) {
    this.stop();
    if (!round || round.done) return;
    wire();
    player = audio;
    board = round;
    box = document.createElement('div');
    box.className = 'vgm-puzzle';
    box.style.left = `${BOX_X}px`;
    box.style.top = `${BOX_Y}px`;
    box.innerHTML = '<b class="puzzle-title">PUZZLE</b><span class="puzzle-tip">Ordena los trozos de la canción</span>'
      + `<i class="puzzle-time"><i style="animation-duration:${round.time}ms;animation-delay:${-round.elapsed}ms"></i></i>`
      + '<i class="puzzle-tray"></i><i class="puzzle-line"></i>'
      + '<button class="wmp-btn wmp-big puzzle-play" title="Reproducir / pausa"><span class="ico-play"></span><span class="ico-pause"></span></button>'
      + round.cut.map((_, k) => `<i class="puzzle-slot" style="left:${SLOT_X + k * SLOT_STEP}px;top:${SLOT_Y}px">${k + 1}</i>`).join('')
      + round.cut.map((_, id) => `<div class="puzzle-piece"><canvas width="${PIECE_W * 2}" height="${PIECE_H * 2}"></canvas><b>${letter(id)}</b><i></i></div>`).join('');
    pieces = [...box.querySelectorAll('.puzzle-piece')];
    slots = [...box.querySelectorAll('.puzzle-slot')];
    button = box.querySelector('.puzzle-play');
    pieces.forEach((piece, id) => piece.addEventListener('pointerdown', e => grab(e, id)));
    button.addEventListener('click', toggle);
    stage.appendChild(box);
    load(url, round).catch(() => {});
    tick();
  },
  drag(hold) {
    if (board && !board.done && hold) remote[hold.piece] = { x: hold.x, y: hold.y, at: performance.now() };
  },
  place(state) {
    if (!board) return;
    board.slots = state.slots;
    delete remote[state.piece];
  },
  done(state) {
    if (!board) return;
    board.slots = state.slots;
    board.done = true;
    held = null;
    remote = {};
    run = null;
    rest = null;
    hush();
    if (!box) return;
    box.classList.add('done');
    box.classList.toggle('solved', state.solved);
    box.querySelector('.puzzle-tip').textContent = state.solved ? 'Resuelto' : 'Se acabó el tiempo';
  },
  result() {
    if (!board) return null;
    shut();
    if (!sound) return null;
    const from = engine.ctx.currentTime + 0.05;
    tail = board.slots.map((id, k) => {
      const source = engine.ctx.createBufferSource();
      source.buffer = sound;
      source.connect(engine.gain);
      source.start(from + k * span, board.cut[id] * span, span);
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
    board = null;
    sound = null;
    held = null;
    remote = {};
    run = null;
    rest = null;
  }
};
