const W = 1140, H = 520;
const FLOOR = 468;
const RADIUS = 24;
const RIM_L = 866, RIM_R = 970, RIM_Y = 190, PIN = 6;
const BOARD_X = 984, BOARD_TOP = 62, BOARD_BOTTOM = 226;
const ZONE = 620;
const GRAVITY = 1700, POWER = 8, PULL = 200, PULL_MIN = 14;
const BOUNCE = 0.58;
const DOTS = 9, DOT_GAP = 0.045;
const SWISH = 0.6;
const FADE = 1.1;
const LOST = 5;
const OUT = 500;
const STEP = 1 / 240;
const FAINT = 0.35;
const SWISHES = ['basketball_swish1.mp3', 'basketball_swish2.mp3'];
const SWISH_LEVEL = 0.9;
const HIT_MIN = 70, HIT_FULL = 1000, HIT_GAP = 0.07;
const RIM_TONES = [[420, 0.34, 0.3], [668, 0.3, 0.26], [1010, 0.22, 0.2], [1640, 0.15, 0.13], [2440, 0.1, 0.08]];

const HOOP_X = (RIM_L + RIM_R) / 2;
const stage = document.getElementById('vgm-stage');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
let round = null;
let player = null;
let pen = null;
let state = 'aim';
let mouse = null;
let anchor = null;
let origin = null;
let others = {};
let owed = 0;
let balls = [];
let engine = null;
let made = 0;
let swish = SWISH;
let right = 0;
let seen = 0;
let frame = 0;

function wire() {
  if (engine) return engine;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const hiss = ctx.createBuffer(1, ctx.sampleRate / 5, ctx.sampleRate);
  const grain = hiss.getChannelData(0);
  for (let i = 0; i < grain.length; i++) grain[i] = Math.random() * 2 - 1;
  const swishes = SWISHES.map(name => fetch(name).then(response => response.arrayBuffer()).then(data => ctx.decodeAudioData(data)).catch(() => null));
  return (engine = { ctx, out, hiss, swishes });
}

function sound(source, level, length, tail = source) {
  const { ctx, out } = engine, now = ctx.currentTime;
  if (ctx.state !== 'running') return;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, now);
  if (length) gain.gain.exponentialRampToValueAtTime(0.001, now + length);
  out.gain.value = player.volume;
  tail.connect(gain);
  gain.connect(out);
  source.start(now);
  if (length) source.stop(now + length);
}

function tone(from, to, length, level) {
  const wave = engine.ctx.createOscillator();
  wave.frequency.setValueAtTime(from, engine.ctx.currentTime);
  wave.frequency.exponentialRampToValueAtTime(to, engine.ctx.currentTime + length);
  sound(wave, level, length);
}

function crack(kind, pitch, length, level) {
  const noise = engine.ctx.createBufferSource();
  const filter = engine.ctx.createBiquadFilter();
  noise.buffer = engine.hiss;
  filter.type = kind;
  filter.frequency.value = pitch;
  noise.connect(filter);
  sound(noise, level, length, filter);
}

function hit(ball, rim, speed) {
  if (speed < HIT_MIN || ball.age - ball.rang < HIT_GAP) return;
  const power = clamp(speed / HIT_FULL, 0.12, 1) * (ball.mine ? 1 : FAINT);
  ball.rang = ball.age;
  if (rim) {
    for (const [pitch, length, level] of RIM_TONES) tone(pitch, pitch * 0.992, length, level * power);
    crack('highpass', 2600, 0.03, 0.2 * power);
  } else {
    tone(165, 62, 0.17, 0.6 * power);
    tone(310, 190, 0.07, 0.2 * power);
    crack('lowpass', 850, 0.06, 0.35 * power);
  }
}

function score(ball) {
  ball.live = false;
  ball.vx *= 0.3;
  ball.vy *= 0.5;
  swish = 0;
  engine.swishes[made++ % SWISHES.length].then((buffer) => {
    if (!buffer || !round) return;
    const clip = engine.ctx.createBufferSource();
    clip.buffer = buffer;
    sound(clip, SWISH_LEVEL * (ball.mine ? 1 : FAINT));
  });
  if (!ball.mine) return;
  if (stage.classList.contains('afk')) return void (state = 'aim');
  state = 'wait';
  vgmHoops.send('hoopScore');
}

function miss(ball) {
  if (!ball.live) return;
  ball.live = false;
  if (ball.mine) state = 'aim';
}

function move(ball, dt) {
  const before = ball.y;
  ball.vy += GRAVITY * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.turn += ball.vx * dt / RADIUS;
  for (const x of [RIM_L, RIM_R]) {
    const dx = ball.x - x, dy = ball.y - RIM_Y, gap = Math.sqrt(dx * dx + dy * dy);
    if (!gap || gap >= RADIUS + PIN) continue;
    const nx = dx / gap, ny = dy / gap, into = ball.vx * nx + ball.vy * ny;
    ball.x = x + nx * (RADIUS + PIN);
    ball.y = RIM_Y + ny * (RADIUS + PIN);
    if (into < 0) {
      hit(ball, true, -into);
      ball.vx -= (1 + BOUNCE) * into * nx;
      ball.vy -= (1 + BOUNCE) * into * ny;
    }
  }
  if (ball.vx > 0 && ball.x + RADIUS > BOARD_X && ball.x < BOARD_X && ball.y > BOARD_TOP && ball.y < BOARD_BOTTOM) {
    hit(ball, false, ball.vx);
    ball.x = BOARD_X - RADIUS;
    ball.vx *= -BOUNCE;
  }
  if (ball.vy > 0 && ball.y + RADIUS > FLOOR) {
    ball.y = FLOOR - RADIUS;
    ball.vy *= -BOUNCE;
    ball.vx *= 0.8;
    miss(ball);
  }
  if (ball.live && ball.vy > 0 && before < RIM_Y && ball.y >= RIM_Y && ball.x > RIM_L + PIN && ball.x < RIM_R - PIN) score(ball);
}

const allowed = at => Math.hypot(at.x - HOOP_X, at.y - RIM_Y) >= ZONE;
const held = at => ({ x: clamp(at.x, RADIUS, W - RADIUS), y: clamp(at.y, RADIUS, FLOOR - RADIUS) });

function aim(from, to) {
  const dx = from.x - to.x, dy = from.y - to.y, far = Math.hypot(dx, dy) || 1;
  const pull = Math.min(far, PULL);
  return { pull, far, x: dx / far, y: dy / far };
}

function point(event) {
  const rect = round.canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
}

function chrome(x0, x1) {
  const paint = pen.createLinearGradient(x0, 0, x1, 0);
  [[0, '#55627f'], [0.28, '#f6f8fd'], [0.5, '#c9d2e6'], [0.82, '#6f7b99'], [1, '#465270']].forEach(([stop, colour]) => paint.addColorStop(stop, colour));
  return paint;
}

function court(blocked) {
  const floor = pen.createLinearGradient(0, FLOOR, 0, H);
  floor.addColorStop(0, '#3d51a4');
  floor.addColorStop(0.12, '#26357a');
  floor.addColorStop(1, '#0e1436');
  pen.fillStyle = floor;
  pen.fillRect(0, FLOOR, W, H - FLOOR);
  pen.fillStyle = 'rgba(190, 214, 255, 0.6)';
  pen.fillRect(0, FLOOR, W, 2);

  pen.save();
  pen.beginPath();
  pen.rect(0, 0, W, FLOOR);
  pen.clip();
  pen.beginPath();
  pen.arc(HOOP_X, RIM_Y, ZONE, 0, Math.PI * 2);
  if (blocked) {
    pen.fillStyle = 'rgba(255, 70, 50, 0.1)';
    pen.fill();
  }
  pen.setLineDash([14, 10]);
  pen.lineWidth = 3;
  pen.strokeStyle = blocked ? 'rgba(255, 110, 92, 0.95)' : 'rgba(157, 180, 242, 0.6)';
  pen.stroke();
  pen.restore();
  pen.font = 'bold 14px Tahoma, sans-serif';
  pen.fillStyle = 'rgba(157, 180, 242, 0.6)';
  pen.fillText('Z O N A   D E   T I R O', 26, FLOOR - 16);

  pen.fillStyle = chrome(1074, 1094);
  pen.strokeStyle = '#333d5c';
  pen.lineWidth = 1.2;
  pen.beginPath();
  pen.roundRect(1074, 118, 20, FLOOR - 118, [8, 8, 0, 0]);
  pen.fill();
  pen.stroke();
  pen.beginPath();
  pen.roundRect(1054, FLOOR - 12, 60, 12, [6, 6, 0, 0]);
  pen.fill();
  pen.stroke();
  const arm = pen.createLinearGradient(0, 126, 0, 142);
  [[0, '#f6f8fd'], [0.5, '#9aa6c4'], [1, '#5d6a8c']].forEach(([stop, colour]) => arm.addColorStop(stop, colour));
  pen.fillStyle = arm;
  pen.beginPath();
  pen.rect(BOARD_X + 22, 126, 1076 - BOARD_X - 22, 16);
  pen.fill();
  pen.stroke();

  const glass = pen.createLinearGradient(BOARD_X, BOARD_TOP, BOARD_X + 26, BOARD_BOTTOM);
  glass.addColorStop(0, 'rgba(226, 238, 255, 0.72)');
  glass.addColorStop(0.5, 'rgba(150, 178, 240, 0.4)');
  glass.addColorStop(1, 'rgba(96, 124, 214, 0.5)');
  pen.beginPath();
  pen.moveTo(BOARD_X, BOARD_TOP + 10);
  pen.lineTo(BOARD_X + 26, BOARD_TOP - 6);
  pen.lineTo(BOARD_X + 26, BOARD_BOTTOM - 10);
  pen.lineTo(BOARD_X, BOARD_BOTTOM + 6);
  pen.closePath();
  pen.fillStyle = glass;
  pen.fill();
  pen.lineJoin = 'round';
  pen.lineWidth = 5;
  pen.strokeStyle = '#55627f';
  pen.stroke();
  pen.lineWidth = 3;
  pen.strokeStyle = '#ffffff';
  pen.stroke();
  pen.beginPath();
  pen.moveTo(BOARD_X + 7, RIM_Y - 58);
  pen.lineTo(BOARD_X + 19, RIM_Y - 65);
  pen.lineTo(BOARD_X + 19, RIM_Y - 9);
  pen.lineTo(BOARD_X + 7, RIM_Y - 2);
  pen.closePath();
  pen.lineWidth = 2;
  pen.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  pen.stroke();

  pen.fillStyle = '#b8401a';
  pen.strokeStyle = '#5a2206';
  pen.lineWidth = 1;
  pen.beginPath();
  pen.rect(RIM_R - 2, RIM_Y - 4, BOARD_X - RIM_R + 2, 9);
  pen.fill();
  pen.stroke();
}

function hoop(front) {
  const t = Math.min(swish, SWISH) / SWISH;
  const drop = 62 + 18 * Math.sin(Math.PI * t) * (1 - t);
  const sway = 7 * Math.sin(t * 22) * (1 - t);
  const from = front ? 0 : Math.PI, strands = 6;
  const ring = (angle, rx, ry, y, shift) => [HOOP_X + shift + rx * Math.cos(angle), y + ry * Math.sin(angle)];
  pen.lineWidth = 1.6;
  pen.strokeStyle = front ? 'rgba(255, 255, 255, 0.9)' : 'rgba(214, 228, 255, 0.4)';
  pen.beginPath();
  for (let i = 0; i <= strands; i++) {
    const angle = from + Math.PI * i / strands, step = Math.PI / strands / 2;
    for (const side of [-1, 1]) {
      if ((i === 0 && side < 0) || (i === strands && side > 0)) continue;
      pen.moveTo(...ring(angle, 50, 11, RIM_Y, 0));
      pen.lineTo(...ring(angle + side * step, 40, 9, RIM_Y + drop * 0.5, sway * 0.5));
      pen.lineTo(...ring(angle + side * step * 2, 30, 7, RIM_Y + drop, sway));
    }
  }
  pen.stroke();
  const paint = pen.createLinearGradient(0, RIM_Y - 12, 0, RIM_Y + 14);
  paint.addColorStop(0, '#ffb060');
  paint.addColorStop(0.5, '#f26a1e');
  paint.addColorStop(1, '#a8380c');
  pen.lineCap = 'round';
  pen.beginPath();
  pen.ellipse(HOOP_X, RIM_Y, 51, 11, 0, from, from + Math.PI);
  pen.lineWidth = 8;
  pen.strokeStyle = '#5a2206';
  pen.stroke();
  pen.lineWidth = 6;
  pen.strokeStyle = front ? paint : '#c2521a';
  pen.stroke();
  if (!front) return;
  pen.beginPath();
  pen.ellipse(HOOP_X, RIM_Y - 1.5, 49, 10, 0, 0.5, Math.PI - 0.9);
  pen.lineWidth = 1.6;
  pen.strokeStyle = 'rgba(255, 236, 204, 0.85)';
  pen.stroke();
}

function sphere(x, y, turn, alpha) {
  const lift = clamp((FLOOR - RADIUS - y) / 380, 0, 1);
  pen.globalAlpha = alpha * 0.4 * (1 - lift * 0.8);
  pen.fillStyle = '#02030a';
  pen.beginPath();
  pen.ellipse(x, FLOOR + 7, RADIUS * (1 - lift * 0.45), 6 * (1 - lift * 0.45), 0, 0, Math.PI * 2);
  pen.fill();
  pen.globalAlpha = alpha;
  pen.save();
  pen.translate(x, y);
  const skin = pen.createRadialGradient(-8, -9, 2, 0, 0, RADIUS);
  skin.addColorStop(0, '#ffc98a');
  skin.addColorStop(0.42, '#f58a2a');
  skin.addColorStop(1, '#a8430a');
  pen.beginPath();
  pen.arc(0, 0, RADIUS, 0, Math.PI * 2);
  pen.fillStyle = skin;
  pen.fill();
  pen.save();
  pen.clip();
  pen.rotate(turn);
  pen.lineWidth = 2;
  pen.strokeStyle = '#3c1804';
  pen.beginPath();
  pen.moveTo(-RADIUS, 0);
  pen.lineTo(RADIUS, 0);
  pen.moveTo(0, -RADIUS);
  pen.lineTo(0, RADIUS);
  for (const side of [-1, 1]) {
    pen.moveTo(side * RADIUS * 0.78, -RADIUS * 0.7);
    pen.quadraticCurveTo(side * RADIUS * 0.3, 0, side * RADIUS * 0.78, RADIUS * 0.7);
  }
  pen.stroke();
  pen.restore();
  pen.lineWidth = 1.4;
  pen.strokeStyle = '#4a1c05';
  pen.stroke();
  const gloss = pen.createLinearGradient(0, -RADIUS, 0, -2);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  pen.fillStyle = gloss;
  pen.beginPath();
  pen.ellipse(-6, -11, 13, 8, -0.5, 0, Math.PI * 2);
  pen.fill();
  pen.restore();
  pen.globalAlpha = 1;
}

function cross(at) {
  const paint = pen.createRadialGradient(at.x - 5, at.y - 6, 1, at.x, at.y, 18);
  paint.addColorStop(0, '#ffa794');
  paint.addColorStop(0.45, '#e2331f');
  paint.addColorStop(1, '#9c1408');
  pen.beginPath();
  pen.arc(at.x, at.y, 18, 0, Math.PI * 2);
  pen.fillStyle = paint;
  pen.fill();
  pen.lineWidth = 2;
  pen.strokeStyle = '#ffffff';
  pen.stroke();
  pen.lineCap = 'round';
  pen.lineWidth = 4.5;
  pen.beginPath();
  pen.moveTo(at.x - 7, at.y - 7);
  pen.lineTo(at.x + 7, at.y + 7);
  pen.moveTo(at.x + 7, at.y - 7);
  pen.lineTo(at.x - 7, at.y + 7);
  pen.stroke();
  pen.font = 'bold 15px Tahoma, sans-serif';
  pen.textAlign = 'center';
  pen.lineWidth = 4;
  pen.strokeStyle = 'rgba(6, 10, 28, 0.85)';
  pen.strokeText('Demasiado cerca', at.x, at.y - 30);
  pen.fillStyle = '#ffffff';
  pen.fillText('Demasiado cerca', at.x, at.y - 30);
  pen.textAlign = 'left';
}

function sling(from, to, mine) {
  const shot = aim(from, to);
  const grip = { x: from.x - shot.x * shot.pull, y: from.y - shot.y * shot.pull };
  pen.globalAlpha = mine ? 1 : FAINT;
  pen.lineCap = 'round';
  pen.lineWidth = 4;
  pen.strokeStyle = 'rgba(190, 214, 255, 0.85)';
  pen.beginPath();
  pen.moveTo(from.x, from.y);
  pen.lineTo(grip.x, grip.y);
  pen.stroke();
  pen.fillStyle = '#ffffff';
  pen.beginPath();
  pen.arc(grip.x, grip.y, 5, 0, Math.PI * 2);
  pen.fill();
  pen.globalAlpha = 1;
  if (!mine || shot.far < PULL_MIN) return;
  const speed = shot.pull * POWER;
  for (let i = 1; i <= DOTS; i++) {
    const t = i * DOT_GAP;
    pen.globalAlpha = 0.9 * (1 - i / (DOTS + 1));
    pen.beginPath();
    pen.arc(from.x + shot.x * speed * t, from.y + shot.y * speed * t + GRAVITY * t * t / 2, 4.5 - i * 0.25, 0, Math.PI * 2);
    pen.fill();
  }
  pen.globalAlpha = 1;
}

function draw() {
  const hover = state === 'aim' && mouse && mouse.over;
  const blocked = hover && !allowed(mouse);
  pen.clearRect(0, 0, W, H);
  court(blocked);
  hoop(false);
  for (const { username, x, y } of vgmHoops.pointers()) {
    const other = others[username] || {};
    const at = { x: x - origin.x, y: y - origin.y };
    if (other.busy || balls.some(ball => ball.live && ball.owner === username)) continue;
    if (other.hold) {
      sling(other.hold, at, false);
      sphere(other.hold.x, other.hold.y, 0, FAINT);
    } else if (at.x >= 0 && at.x <= W && at.y >= 0 && at.y <= H && allowed(at)) {
      const spot = held(at);
      sphere(spot.x, spot.y, 0, FAINT);
    }
  }
  for (const mine of [false, true]) {
    for (const ball of balls) if (!!ball.mine === mine) sphere(ball.x, ball.y, ball.turn, (mine ? 1 : FAINT) * (1 - clamp(ball.gone / FADE, 0, 1)));
  }
  hoop(true);
  if (state === 'pull') {
    sling(anchor, mouse, true);
    sphere(anchor.x, anchor.y, 0, 1);
  } else if (blocked) cross(mouse);
  else if (hover) {
    const at = held(mouse);
    sphere(at.x, at.y, 0, 1);
  }
  pen.font = 'bold 20px Tahoma, sans-serif';
  pen.fillStyle = '#5dff4f';
  pen.fillText(`ACIERTOS  ${right}`, 22, 36);
}

function tick() {
  if (!round) return;
  const now = performance.now();
  const dt = clamp((now - seen) / 1000, 0.001, 0.05);
  seen = now;
  swish += dt;
  for (owed += dt; owed >= STEP; owed -= STEP) {
    for (const ball of balls) {
      move(ball, STEP);
      ball.age += STEP;
      if (ball.live && (ball.age > LOST || ball.x < -RADIUS * 2 || ball.x > W + RADIUS * 2)) miss(ball);
      if (!ball.live) ball.gone += STEP;
    }
  }
  balls = balls.filter(ball => ball.gone < FADE);
  draw();
  frame = requestAnimationFrame(tick);
}

function press(event) {
  if (state !== 'aim' || event.button) return;
  mouse = { ...point(event), over: true };
  if (!allowed(mouse)) return;
  if (engine.ctx.state === 'suspended') engine.ctx.resume();
  round.canvas.setPointerCapture(event.pointerId);
  anchor = held(mouse);
  state = 'pull';
  vgmHoops.send('hoopBall', anchor);
}

function drag(event) {
  mouse = { ...point(event), over: true };
}

function release() {
  if (state !== 'pull') return;
  const shot = aim(anchor, mouse);
  state = 'aim';
  if (shot.far < PULL_MIN) return vgmHoops.send('hoopBall', null);
  const speed = shot.pull * POWER;
  const thrown = { x: anchor.x, y: anchor.y, vx: shot.x * speed, vy: shot.y * speed, shot: true };
  balls.push({ ...thrown, turn: 0, age: 0, gone: 0, live: true, mine: true, rang: -1 });
  state = 'fly';
  vgmHoops.send('hoopBall', thrown);
}

function flash(text, good) {
  const note = round.flash;
  note.textContent = text;
  note.className = good ? 'hoops-flash good' : 'hoops-flash';
  note.hidden = false;
  note.style.animation = 'none';
  void note.offsetWidth;
  note.style.animation = '';
}

export const vgmHoops = {
  send: null,
  pointers: () => [],
  start(view, audio, user) {
    this.stop();
    if (!view) return;
    wire();
    player = audio;
    const dim = document.createElement('div');
    dim.className = 'puzzle-dim';
    const box = document.createElement('div');
    box.className = 'vgm-puzzle mine vgm-hoops';
    box.innerHTML = '<div class="puzzle-head"><img alt="" draggable="false"><b></b><span>Arrastra el balón hacia atrás y suelta para tirar</span></div>'
      + '<div class="puzzle-time"><i></i></div>'
      + `<div class="puzzle-tray hoops-court"><canvas width="${W}" height="${H}"></canvas>`
      + '<form class="hoops-ask" hidden><em><i></i><i></i><i></i><i></i><i></i></em><input type="text" maxlength="100" placeholder="¿Qué juego es?" autocomplete="off" spellcheck="false"><button type="button">Saltar</button><div class="hint-frame" hidden></div></form>'
      + '<div class="hoops-flash" hidden></div></div>';
    box.querySelector('.puzzle-head img').src = (user && user.profilePicture) || 'profiles/default.svg';
    box.querySelector('.puzzle-head b').textContent = user ? user.username : '';
    const bar = box.querySelector('.puzzle-time i');
    bar.style.animationDuration = `${view.time}ms`;
    bar.style.animationDelay = `${view.left - view.time}ms`;
    const canvas = box.querySelector('canvas');
    canvas.addEventListener('mousedown', event => event.preventDefault());
    canvas.addEventListener('pointerdown', press);
    canvas.addEventListener('pointermove', drag);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', () => { if (mouse && state !== 'pull') mouse.over = false; });
    const skip = box.querySelector('button');
    skip.addEventListener('mousedown', event => event.preventDefault());
    skip.addEventListener('click', () => this.send('hoopSkip'));
    const ask = box.querySelector('.hoops-ask');
    const field = ask.querySelector('input');
    ask.addEventListener('submit', (event) => {
      event.preventDefault();
      const guess = field.value.trim();
      if (guess) {
        this.memory?.remember(guess);
        this.send('hoopGuess', guess);
      }
      field.value = '';
    });
    field.addEventListener('keydown', event => this.memory?.recall(event, field));
    stage.append(dim, box);
    const tray = box.querySelector('.hoops-court');
    origin = { x: box.offsetLeft + tray.offsetLeft + tray.clientLeft, y: box.offsetTop + tray.offsetTop + tray.clientTop };
    others = {};
    owed = 0;
    round = { box, dim, canvas, ask, field, hint: ask.querySelector('.hint-frame'), flash: box.querySelector('.hoops-flash') };
    pen = canvas.getContext('2d');
    state = 'aim';
    mouse = null;
    balls = [];
    swish = SWISH;
    right = view.right;
    seen = performance.now();
    if (view.token) this.song(view);
    tick();
  },
  song({ token, at }) {
    if (!round) return;
    state = 'song';
    round.ask.hidden = false;
    round.hint.hidden = true;
    round.field.value = '';
    player.src = `/audio-stream/${token}`;
    player.currentTime = at / 1000;
    player.play().catch(() => {});
    if (!document.activeElement?.closest('.va-mini')) round.field.focus();
  },
  miss(hint) {
    if (!round) return;
    round.hint.hidden = !hint;
    round.hint.replaceChildren(...[...(hint || '')].map((letter) => {
      const cell = document.createElement(letter === ' ' ? 'i' : 'span');
      cell.className = letter === ' ' ? 'hint-gap' : letter === '*' ? 'hint-cell miss' : 'hint-cell';
      if (letter !== ' ') cell.textContent = letter;
      return cell;
    }));
    round.ask.classList.remove('no');
    void round.ask.offsetWidth;
    round.ask.classList.add('no');
  },
  ball({ username, gone, shot, x, y, vx, vy }) {
    if (!round) return;
    const other = others[username] || (others[username] = {});
    other.hold = gone || shot ? null : { x, y };
    if (shot) balls.push({ x, y, vx, vy, turn: 0, age: 0, gone: 0, live: true, owner: username, rang: -1 });
  },
  busy({ username, busy }) {
    if (round) (others[username] || (others[username] = {})).busy = busy;
  },
  done({ right: good, game }) {
    if (!round) return;
    state = 'aim';
    round.ask.hidden = true;
    round.field.blur();
    player.pause();
    player.removeAttribute('src');
    player.load();
    if (good) right++;
    flash(good ? `+1  ${game}` : `Era ${game}`, good);
  },
  stop() {
    cancelAnimationFrame(frame);
    if (!round) return;
    const { box, dim } = round;
    box.classList.add('out');
    dim.classList.add('out');
    setTimeout(() => { box.remove(); dim.remove(); }, OUT);
    if (box.contains(document.activeElement) || document.activeElement === document.body) document.getElementById('guess-input').focus();
    round = null;
  }
};
