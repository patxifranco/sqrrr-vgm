const STAGE_W = 1920, STAGE_H = 1080;
const SEAT_W = 220, SEAT_H = 268;
const ROW_X = 60, ROW_W = 1800, ROW_Y = 380, GAP = 24;
const BOMB = 150;
const PERCH = 46;
const FUSE = 'M98,33 C103,19 115,27 120,14 S134,-3 143,5 S151,22 162,12';
const ASH = 2.5;
const FLY = 650, FLY_AFTER = 250, ARC = 70, ARC_FAR = 0.05;
const DROP = 420, DROP_FROM = 460;
const RUSH_RATE = 2.2;
const FLASH = 150;
const SHRINK = 500;
const QUAKE = 520;
const GRAVITY = 1100;
const LOOPS = [['fuse_loop.mp3', 1.2], ['clock_loop.mp3', 0.75]];
const BLASTS = [['explosion.mp3', 0.7], ['deltarune_explosion.mp3', 2.2], ['minecraft_explosion.mp3', 0.75], ['vine_explosion.mp3', 0.55]];

const stage = document.getElementById('vgm-stage');
const input = document.getElementById('guess-input');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const between = (low, high) => low + Math.random() * (high - low);
let engine = null;
let sounds = null;
let round = null;
let player = null;
let me = null;
let bomb = null;
let canvas = null;
let pen = null;
let pose = null;
let move = null;
let lit = null;
let left = 0;
let full = 1;
let fuse = null;
let loops = null;
let sparks = [];
let puffs = [];
let blasts = [];
let timers = [];
let seen = 0;
let owed = 0;
let frame = 0;
let cued = 0;

function wire() {
  if (engine) return engine;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const wake = () => { if (ctx.state === 'suspended') ctx.resume(); };
  document.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', wake);
  wake();
  const fetched = file => fetch(file).then(response => response.arrayBuffer()).then(data => ctx.decodeAudioData(data)).catch(() => null);
  sounds = { loops: LOOPS.map(([file]) => fetched(file)), blasts: BLASTS.map(([file]) => fetched(file)) };
  return (engine = { ctx, gain });
}

function sound(buffer, level, loop = false) {
  const source = engine.ctx.createBufferSource();
  const gain = engine.ctx.createGain();
  source.buffer = buffer;
  source.loop = loop;
  gain.gain.value = level;
  source.connect(gain);
  gain.connect(engine.gain);
  source.start();
  return { source, gain };
}

function hum(on) {
  if (on && loops) return;
  for (const old of loops || []) {
    old.gain.gain.setTargetAtTime(0, engine.ctx.currentTime, 0.03);
    old.source.stop(engine.ctx.currentTime + 0.2);
  }
  loops = null;
  if (!on) return;
  const mine = loops = [];
  sounds.loops.forEach((ready, i) => ready.then(buffer => {
    if (buffer && loops === mine) mine.push(sound(buffer, LOOPS[i][1], true));
  }));
}

function rush(now) {
  return 1 - clamp((left - (lit === null ? 0 : now - lit)) / full, 0, 1);
}

function after(wait, run) {
  const live = round;
  timers.push(setTimeout(() => { if (round === live) run(); }, wait));
}

function seat(username) {
  return round ? round.seats.find(one => one.username === username) : null;
}

function perch(place) {
  return { x: place.x, y: ROW_Y - (SEAT_H / 2 + PERCH) * round.scale };
}

function label() {
  for (const one of round.seats) {
    const holds = !round.gone && !round.over && one.username === round.holder;
    one.box.classList.toggle('held', holds && !one.out);
    one.box.classList.toggle('out', !!one.out);
    one.box.classList.toggle('won', !!one.won);
    one.box.classList.toggle('got', !holds && !one.out && !one.won && !!one.got);
    one.tip.textContent = one.won ? '+10' : one.out === 'left' ? 'Se ha ido' : one.out ? 'Fuera' : holds ? (one.username === me ? 'Adivina el juego' : 'Tiene la bomba') : one.got || '';
  }
}

function build(view) {
  const count = view.order.length;
  const scale = Math.min(1, (ROW_W - GAP * (count - 1)) / count / SEAT_W);
  const step = SEAT_W * scale + GAP;
  const first = ROW_X + (ROW_W - count * step + GAP) / 2 + SEAT_W * scale / 2;
  round = { scale, holder: view.holder, gone: view.gone, over: false, seats: [] };
  view.order.forEach((one, i) => {
    const box = document.createElement('div');
    box.className = one.username === me ? 'bomb-seat mine' : 'bomb-seat';
    box.innerHTML = '<i class="seat-art"><img alt="" draggable="false"></i><b></b><span></span>';
    box.querySelector('img').src = one.avatar || 'profiles/default.svg';
    box.querySelector('b').textContent = one.name;
    const x = first + i * step;
    box.style.left = `${x - SEAT_W / 2}px`;
    box.style.top = `${ROW_Y - SEAT_H / 2}px`;
    box.style.scale = scale;
    stage.appendChild(box);
    round.seats.push({ username: one.username, box, tip: box.querySelector('span'), x, out: view.out.includes(one.username) ? 'boom' : null, won: false, got: '' });
  });
  canvas = document.createElement('canvas');
  canvas.className = 'bomb-sparks';
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  pen = canvas.getContext('2d');
  stage.appendChild(canvas);
}

function arm() {
  if (bomb) return;
  bomb = document.createElement('div');
  bomb.className = 'vgm-bomb';
  bomb.innerHTML = `<i></i><svg viewBox="0 0 150 150"><mask id="bomb-burn" maskUnits="userSpaceOnUse" x="80" y="-30" width="110" height="80"><path d="${FUSE}" fill="none" stroke="#fff" stroke-width="8"/></mask><g mask="url(#bomb-burn)"><path d="${FUSE}" fill="none" stroke="#5d4a26" stroke-width="6.4" stroke-linecap="round"/><path d="${FUSE}" fill="none" stroke="#dccb9f" stroke-width="4.2" stroke-linecap="round"/><path d="${FUSE}" fill="none" stroke="#a68c58" stroke-width="4.2" stroke-dasharray="2.2 3.4"/></g><path d="${FUSE}" fill="none" stroke="#2b2114" stroke-width="4.4"/></svg><img src="wmp/bomb.svg" alt="" draggable="false">`;
  stage.appendChild(bomb);
  const [burn, ash] = bomb.querySelectorAll('mask path, svg > path');
  fuse = { burn, ash, length: ash.getTotalLength(), shown: 0 };
}

function disarm() {
  if (!bomb) return;
  bomb.remove();
  bomb = null;
  pose = null;
  move = null;
}

function quiet() {
  lit = null;
  if (!player) return;
  player.pause();
  player.muted = true;
}

function cue(view) {
  const mine = ++cued;
  quiet();
  left = view.left;
  full = view.full;
  hum(true);
  player.loop = true;
  player.src = `/audio-stream/${view.token}`;
  player.load();
  after(view.wait, () => {
    if (cued !== mine || round.gone || round.over) return;
    lit = performance.now();
    player.currentTime = view.at / 1000;
    player.muted = false;
    player.play().catch(() => {});
  });
}

function land(view, fresh) {
  const holder = seat(view.holder);
  if (!holder) return disarm();
  const to = perch(holder);
  arm();
  if (fresh || !pose) {
    pose = { x: to.x, y: to.y - DROP_FROM, turn: 0 };
    move = view.wait > DROP ? { from: { ...pose }, to, start: performance.now(), time: DROP, arc: 0, spin: 0 } : null;
    if (!move) Object.assign(pose, to);
  } else if (pose.x !== to.x || pose.y !== to.y) {
    const far = Math.abs(to.x - pose.x);
    move = { from: { x: pose.x, y: pose.y }, to, start: performance.now() + FLY_AFTER, time: FLY, arc: ARC + far * ARC_FAR, spin: to.x < pose.x ? -360 : 360 };
  }
  if (view.holder === me && !document.activeElement?.closest('.va-mini')) input.focus();
}

function tip() {
  const size = BOMB * round.scale / 150;
  const angle = pose.turn * Math.PI / 180;
  const end = fuse.ash.getPointAtLength(fuse.shown);
  const x = (end.x - 75) * size, y = (end.y - 75) * size;
  return { x: pose.x + x * Math.cos(angle) - y * Math.sin(angle), y: pose.y + x * Math.sin(angle) + y * Math.cos(angle) };
}

function spark(at, speed, life, wide) {
  const angle = between(-Math.PI, 0) + between(-0.5, 0.5);
  const push = between(speed * 0.25, speed);
  sparks.push({ x: at.x, y: at.y, vx: Math.cos(angle) * push, vy: Math.sin(angle) * push, age: 0, life: between(life * 0.5, life), wide });
}

function burst(at) {
  for (let i = 0; i < 190; i++) {
    const angle = between(0, Math.PI * 2);
    const push = between(260, 1500) * Math.pow(Math.random(), 0.6);
    sparks.push({ x: at.x, y: at.y, vx: Math.cos(angle) * push, vy: Math.sin(angle) * push - 160, age: 0, life: between(0.35, 1.15), wide: between(2, 5) });
  }
  for (let i = 0; i < 10; i++) {
    const angle = between(0, Math.PI * 2);
    const push = between(140, 520);
    puffs.push({ x: at.x, y: at.y, vx: Math.cos(angle) * push, vy: Math.sin(angle) * push - 60, age: -between(0.05, 0.2), life: between(0.8, 1.4), from: between(16, 28), to: between(60, 105) });
  }
  blasts.push({ x: at.x, y: at.y, age: 0 });
}

function glow(x, y, radius, stops) {
  const paint = pen.createRadialGradient(x, y, 0, x, y, radius);
  stops.forEach(([at, colour]) => paint.addColorStop(at, colour));
  pen.fillStyle = paint;
  pen.beginPath();
  pen.arc(x, y, radius, 0, Math.PI * 2);
  pen.fill();
}

function draw(dt, heat) {
  pen.clearRect(0, 0, STAGE_W, STAGE_H);
  pen.globalCompositeOperation = 'source-over';
  puffs = puffs.filter(puff => (puff.age += dt) < puff.life);
  for (const puff of puffs) {
    if (puff.age < 0) continue;
    const t = puff.age / puff.life;
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.vx *= 1 - 3.2 * dt;
    puff.vy = puff.vy * (1 - 3.2 * dt) - 40 * dt;
    const alpha = 0.34 * (1 - t) * Math.min(1, t * 7);
    glow(puff.x, puff.y, puff.from + (puff.to - puff.from) * (1 - Math.pow(1 - t, 3)), [[0, `rgba(58, 64, 88, ${alpha})`], [0.55, `rgba(74, 80, 106, ${alpha * 0.6})`], [1, 'rgba(74, 80, 106, 0)']]);
  }
  pen.globalCompositeOperation = 'lighter';
  blasts = blasts.filter(blast => (blast.age += dt) < 0.6);
  for (const blast of blasts) {
    const t = blast.age / 0.6;
    const fire = 1 - Math.pow(1 - t, 3);
    glow(blast.x, blast.y, 70 + 330 * fire, [[0, `rgba(255, 255, 255, ${1 - t})`], [0.25, `rgba(255, 233, 160, ${0.9 * (1 - t)})`], [0.55, `rgba(255, 140, 40, ${0.6 * (1 - t)})`], [1, 'rgba(255, 90, 20, 0)']]);
    pen.strokeStyle = `rgba(255, 255, 255, ${0.8 * (1 - t) * (1 - t)})`;
    pen.lineWidth = 12 * (1 - t) + 2;
    pen.beginPath();
    pen.arc(blast.x, blast.y, 50 + 480 * fire, 0, Math.PI * 2);
    pen.stroke();
  }
  if (lit !== null && pose && !move) {
    const at = tip();
    owed += dt * (70 + 120 * heat);
    while (owed >= 1) {
      owed--;
      spark(at, 330 + 260 * heat, 0.55, between(1.4, 2.8));
    }
    const flicker = between(0.75, 1.15) * (1 + 0.35 * heat) * round.scale;
    glow(at.x, at.y, 46 * flicker, [[0, 'rgba(255, 255, 255, 1)'], [0.16, 'rgba(255, 240, 190, 0.95)'], [0.4, 'rgba(255, 170, 60, 0.5)'], [1, 'rgba(255, 120, 20, 0)']]);
    pen.strokeStyle = 'rgba(255, 246, 214, 0.9)';
    pen.lineWidth = 2;
    const twist = between(0, Math.PI);
    pen.beginPath();
    for (let ray = 0; ray < 4; ray++) {
      const angle = twist + ray * Math.PI / 4, reach = between(14, 30) * flicker;
      pen.moveTo(at.x - Math.cos(angle) * reach, at.y - Math.sin(angle) * reach);
      pen.lineTo(at.x + Math.cos(angle) * reach, at.y + Math.sin(angle) * reach);
    }
    pen.stroke();
  }
  sparks = sparks.filter(one => (one.age += dt) < one.life);
  pen.lineCap = 'round';
  for (const one of sparks) {
    const t = one.age / one.life;
    one.vy += GRAVITY * dt;
    one.vx *= 1 - 1.4 * dt;
    one.vy *= 1 - 1.4 * dt;
    one.x += one.vx * dt;
    one.y += one.vy * dt;
    pen.strokeStyle = t < 0.25 ? `rgba(255, 252, 235, ${1 - t})` : t < 0.6 ? `rgba(255, 214, 120, ${1 - t})` : `rgba(255, 140, 46, ${1 - t})`;
    pen.lineWidth = one.wide * (1 - t * 0.6);
    pen.beginPath();
    pen.moveTo(one.x, one.y);
    pen.lineTo(one.x - one.vx * 0.03, one.y - one.vy * 0.03);
    pen.stroke();
  }
}

function tick() {
  if (!round) return;
  const now = performance.now();
  const dt = clamp((now - seen) / 1000, 0.001, 0.05);
  seen = now;
  engine.gain.gain.value = player.volume;
  const heat = bomb ? rush(now) : 0;
  for (const loop of loops || []) loop.source.playbackRate.value = 1 + (RUSH_RATE - 1) * heat;
  if (bomb && pose) {
    const ash = Math.min(ASH, fuse.shown = fuse.length * (1 - heat));
    fuse.burn.setAttribute('stroke-dasharray', `${fuse.shown} ${fuse.length}`);
    fuse.ash.setAttribute('stroke-dasharray', `0 ${fuse.shown - ash} ${ash} ${fuse.length}`);
    let squash = 1;
    if (move) {
      const t = clamp((now - move.start) / move.time, 0, 1);
      const ease = move.arc ? t : t * t;
      pose.x = move.from.x + (move.to.x - move.from.x) * t;
      pose.y = move.from.y + (move.to.y - move.from.y) * ease - move.arc * 4 * t * (1 - t);
      pose.turn = move.spin * t;
      if (t === 1) {
        move = null;
        pose.landed = now;
      }
    } else {
      pose.turn = lit === null ? 0 : Math.sin(now / 1000 * (9 + 11 * heat)) * (2 + 6 * heat);
      const since = now - (pose.landed || 0);
      if (since < 220) squash = 1 - 0.12 * Math.sin(since / 220 * Math.PI);
    }
    const size = BOMB * round.scale / 150;
    bomb.style.transform = `translate(${pose.x - BOMB / 2}px, ${pose.y - BOMB / 2 + (1 - squash) * BOMB * size / 2}px) rotate(${pose.turn}deg) scale(${size * (2 - squash)}, ${size * squash})`;
    bomb.firstChild.style.opacity = lit === null ? 0 : heat * (0.6 + 0.4 * Math.sin(now / 1000 * (6 + 14 * heat)));
  }
  draw(dt, heat);
  frame = requestAnimationFrame(tick);
}

export const vgmBomb = {
  start(view, audio, username) {
    this.stop();
    if (!view) return;
    wire();
    player = audio;
    me = username;
    build(view);
    label();
    seen = performance.now();
    if (!view.gone) {
      land(view, true);
      cue(view);
    }
    tick();
  },
  song(view) {
    if (!round) return;
    const fresh = round.gone || !bomb;
    round.gone = false;
    round.holder = view.holder;
    for (const one of round.seats) if (!one.out && view.out.includes(one.username)) one.out = 'boom';
    label();
    land(view, fresh);
    cue(view);
  },
  pass({ username, game }) {
    const from = seat(username);
    if (!from) return;
    from.got = game;
    from.box.classList.add('passed');
    after(FLASH, () => from.box.classList.remove('passed'));
  },
  boom({ username, blast }) {
    if (!round) return;
    const hit = seat(username);
    const at = pose ? { x: pose.x, y: pose.y } : hit ? perch(hit) : null;
    quiet();
    hum(false);
    round.gone = true;
    disarm();
    if (hit) hit.out = 'boom';
    label();
    if (!at) return;
    burst(at);
    sounds.blasts[blast % BLASTS.length].then(buffer => { if (buffer && round) sound(buffer, BLASTS[blast % BLASTS.length][1]); });
    stage.classList.add('bomb-quake');
    after(QUAKE, () => stage.classList.remove('bomb-quake'));
  },
  out({ username }) {
    const gone = seat(username);
    if (!gone || gone.out) return;
    gone.out = 'left';
    label();
  },
  win({ username }) {
    if (!round) return;
    quiet();
    hum(false);
    round.over = true;
    disarm();
    const best = seat(username);
    if (best) best.won = true;
    label();
  },
  stop() {
    cancelAnimationFrame(frame);
    timers.forEach(clearTimeout);
    timers = [];
    stage.classList.remove('bomb-quake');
    if (!round) return;
    quiet();
    hum(false);
    player.loop = false;
    player.muted = false;
    disarm();
    for (const one of round.seats) {
      const gone = one.box;
      gone.classList.add('gone');
      setTimeout(() => gone.remove(), SHRINK);
    }
    canvas.remove();
    canvas = null;
    round = null;
    sparks = [];
    puffs = [];
    blasts = [];
  }
};
