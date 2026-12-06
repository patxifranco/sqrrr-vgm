import { muffle } from './speaker.js';

const W = 820, H = 300;
const BRUSH = 6;
const WEAR = 0.5;
const GRID = 10;
const CLEAR = 0.85;
const CUT_MIN = 110, CUT_MAX = 16000, CURVE = 2.4;
const CHECK = 120;
const BARS = 41, BAR_GAP = 4, BAR_FLOOR = 8;
const LOW = 60, HIGH = 16000;
const PEAK_FALL = 220;
const OUT = 500;

const stage = document.getElementById('vgm-stage');
let round = null;
let player = null;
let frame = 0;
let seen = 0;
let checked = 0;
let dirty = false;
let open = false;
let last = null;

const pitch = share => share >= CLEAR ? null : CUT_MIN * (CUT_MAX / CUT_MIN) ** ((share / CLEAR) ** CURVE);

function coat(pen) {
  pen.globalCompositeOperation = 'source-over';
  const metal = pen.createLinearGradient(0, 0, W, H);
  for (const [at, tint] of [[0, '#b4bac5'], [0.2, '#f1f3f7'], [0.42, '#a4abb7'], [0.66, '#e4e8ee'], [0.85, '#aab1bc'], [1, '#d3d8e0']]) metal.addColorStop(at, tint);
  pen.fillStyle = metal;
  pen.fillRect(0, 0, W, H);
  for (let i = 0; i < 3200; i++) {
    pen.fillStyle = Math.random() < 0.5 ? 'rgba(255, 255, 255, 0.25)' : 'rgba(60, 68, 84, 0.17)';
    pen.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 3, 1);
  }
  pen.save();
  pen.translate(W / 2, H / 2);
  pen.rotate(-0.3);
  pen.font = 'bold 30px Tahoma, sans-serif';
  pen.textAlign = 'center';
  for (let row = -6; row <= 6; row++) {
    for (let col = -4; col <= 4; col++) {
      const x = col * 190 + (row & 1) * 95, y = row * 46;
      pen.fillStyle = 'rgba(255, 255, 255, 0.4)';
      pen.fillText('RASCA', x + 1, y + 1);
      pen.fillStyle = 'rgba(72, 82, 104, 0.24)';
      pen.fillText('RASCA', x, y);
    }
  }
  pen.restore();
}

function paint() {
  const { pen, fresh, wear } = round;
  pen.globalCompositeOperation = 'copy';
  pen.drawImage(fresh.canvas, 0, 0);
  pen.globalCompositeOperation = 'destination-out';
  pen.drawImage(wear.canvas, 0, 0);
}

function scrape(from, to) {
  const pen = round.wear, dx = to.x - from.x, dy = to.y - from.y;
  pen.globalCompositeOperation = 'lighter';
  pen.globalAlpha = WEAR;
  pen.lineCap = 'butt';
  pen.lineWidth = BRUSH * 2;
  pen.beginPath();
  pen.moveTo(from.x, from.y);
  pen.lineTo(to.x, to.y);
  pen.stroke();
  for (let i = 0; i <= Math.hypot(dx, dy) / 5; i++) {
    const along = Math.random(), turn = Math.random() * Math.PI * 2, reach = BRUSH + Math.random() * 2.5;
    pen.beginPath();
    pen.arc(from.x + dx * along + Math.cos(turn) * reach, from.y + dy * along + Math.sin(turn) * reach, 0.8 + Math.random() * 1.6, 0, Math.PI * 2);
    pen.fill();
  }
  paint();
  dirty = true;
}

function share() {
  const { small, wear } = round, wide = W / GRID, tall = H / GRID;
  small.clearRect(0, 0, wide, tall);
  small.drawImage(wear.canvas, 0, 0, wide, tall);
  const data = small.getImageData(0, 0, wide, tall).data;
  let gone = 0;
  for (let i = 3; i < data.length; i += 4) gone += data[i];
  return gone / (wide * tall * 255);
}

function bars(dt) {
  const { under, meter, levels, peaks, glow } = round;
  const bin = meter.context.sampleRate / meter.fftSize, wide = (W - BAR_GAP) / BARS - BAR_GAP;
  meter.getByteFrequencyData(levels);
  under.clearRect(0, 0, W, H);
  for (let i = 0; i < BARS; i++) {
    const from = Math.floor(LOW * (HIGH / LOW) ** (i / BARS) / bin), to = Math.max(from + 1, Math.floor(LOW * (HIGH / LOW) ** ((i + 1) / BARS) / bin));
    let top = 0;
    for (let k = from; k < to; k++) top = Math.max(top, levels[k]);
    const tall = (top / 255) ** 1.6 * (H - BAR_FLOOR - 16), x = BAR_GAP + i * (wide + BAR_GAP);
    peaks[i] = Math.max(tall, peaks[i] - PEAK_FALL * dt);
    under.fillStyle = glow;
    under.fillRect(x, H - BAR_FLOOR - tall, wide, tall);
    if (peaks[i] < 1) continue;
    under.fillStyle = '#e9fbe6';
    under.fillRect(x, H - BAR_FLOOR - peaks[i] - 5, wide, 3);
  }
}

function tick() {
  const now = performance.now();
  if (dirty && open && now - checked > CHECK) {
    checked = now;
    dirty = false;
    const done = share();
    if (done >= CLEAR) round.canvas.classList.add('gone');
    muffle(player, pitch(done));
  }
  bars(Math.min(0.1, (now - seen) / 1000));
  seen = now;
  frame = requestAnimationFrame(tick);
}

function spot(event) {
  const r = round.canvas.getBoundingClientRect();
  return { x: (event.clientX - r.left) / r.width * W, y: (event.clientY - r.top) / r.height * H };
}

function drag(event) {
  const at = spot(event);
  round.coin.style.transform = `translate(${at.x}px, ${at.y}px)`;
  if (!open) return;
  scrape(last || at, at);
  last = at;
}

function lamps(winners, card) {
  round.lamps.forEach((lamp, i) => {
    lamp.className = i === card - 1 && open ? 'now' : i < winners.length ? 'done' : '';
    lamp.textContent = i < winners.length ? `${i + 1} · ${winners[i] || '—'}` : `${i + 1}`;
  });
}

export const vgmRasca = {
  send: null,
  start(view, audio, user) {
    this.stop();
    if (!view) return;
    player = audio;
    const dim = document.createElement('div');
    dim.className = 'puzzle-dim';
    const box = document.createElement('div');
    box.className = 'vgm-puzzle mine vgm-rasca';
    box.innerHTML = '<div class="puzzle-head"><img alt="" draggable="false"><b></b><span>Pasa el ratón por la plata para rascarla</span></div>'
      + '<div class="puzzle-time"><i></i></div>'
      + '<div class="puzzle-tray rasca-tray"><div class="rasca-card">'
      + `<div class="rasca-top"><b>RASCA Y ESCUCHA</b><ol>${'<li></li>'.repeat(view.of)}</ol></div>`
      + `<div class="rasca-foil"><canvas class="rasca-bars" width="${W}" height="${H}"></canvas><canvas class="rasca-silver" width="${W}" height="${H}"></canvas><div class="rasca-flash" hidden><b></b><span></span></div><i class="rasca-coin"></i></div>`
      + '</div><form class="hoops-ask rasca-ask"><em><i></i><i></i><i></i><i></i><i></i></em><input type="text" maxlength="100" placeholder="¿Qué juego es?" autocomplete="off" spellcheck="false"><div class="hint-frame" hidden></div></form></div>';
    box.querySelector('.puzzle-head img').src = (user && user.profilePicture) || 'profiles/default.svg';
    box.querySelector('.puzzle-head b').textContent = user ? user.username : '';
    const canvas = box.querySelector('.rasca-silver');
    canvas.addEventListener('mousedown', event => event.preventDefault());
    canvas.addEventListener('pointermove', drag);
    canvas.addEventListener('pointerleave', () => { last = null; });
    const ask = box.querySelector('.rasca-ask');
    const field = ask.querySelector('input');
    ask.addEventListener('submit', (event) => {
      event.preventDefault();
      if (field.value.trim()) this.send('rascaGuess', field.value);
      field.value = '';
    });
    stage.append(dim, box);
    const meter = muffle(audio, CUT_MIN);
    const under = box.querySelector('.rasca-bars').getContext('2d');
    const glow = under.createLinearGradient(0, 0, 0, H);
    for (const [at, tint] of [[0, '#d9ffd4'], [0.45, '#5dff4f'], [1, '#1f9a17']]) glow.addColorStop(at, tint);
    const [small, fresh, wear] = [GRID, 1, 1].map((shrink) => {
      const sheet = document.createElement('canvas');
      sheet.width = W / shrink;
      sheet.height = H / shrink;
      return sheet;
    });
    round = {
      box, dim, canvas, ask, field, meter, under, glow,
      pen: canvas.getContext('2d'),
      fresh: fresh.getContext('2d'),
      wear: wear.getContext('2d'),
      small: small.getContext('2d', { willReadFrequently: true }),
      levels: new Uint8Array(meter.frequencyBinCount),
      peaks: new Array(BARS).fill(0),
      bar: box.querySelector('.puzzle-time i'),
      hint: ask.querySelector('.hint-frame'),
      flash: box.querySelector('.rasca-flash'),
      coin: box.querySelector('.rasca-coin'),
      lamps: [...box.querySelectorAll('.rasca-top li')],
      winners: []
    };
    seen = performance.now();
    this.card(view);
    tick();
  },
  card({ card, time, token, at, winners }) {
    if (!round) return;
    open = !!token;
    last = null;
    dirty = false;
    round.winners = winners;
    lamps(winners, card);
    round.box.classList.toggle('done', !open);
    round.flash.hidden = true;
    round.hint.hidden = true;
    round.field.value = '';
    round.bar.style.animation = 'none';
    void round.bar.offsetWidth;
    round.bar.style.animation = '';
    round.bar.style.animationDuration = `${time}ms`;
    round.bar.style.animationDelay = `${-Math.min(at, time)}ms`;
    coat(round.fresh);
    round.wear.clearRect(0, 0, W, H);
    paint();
    round.canvas.classList.toggle('gone', !open);
    if (!open) return muffle(player, null);
    muffle(player, CUT_MIN);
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
  end({ winner, game }) {
    if (!round) return;
    open = false;
    last = null;
    muffle(player, null);
    round.winners = [...round.winners, winner];
    lamps(round.winners, 0);
    round.box.classList.add('done');
    round.canvas.classList.add('gone');
    round.hint.hidden = true;
    round.field.value = '';
    round.flash.querySelector('b').textContent = winner ? `${winner} ha acertado` : 'Nadie lo ha adivinado';
    round.flash.querySelector('span').textContent = game;
    round.flash.className = winner ? 'rasca-flash good' : 'rasca-flash';
    round.flash.hidden = false;
  },
  stop() {
    cancelAnimationFrame(frame);
    if (!round) return;
    const { box, dim } = round;
    muffle(player, null);
    box.classList.add('out');
    dim.classList.add('out');
    setTimeout(() => { box.remove(); dim.remove(); }, OUT);
    if (box.contains(document.activeElement) || document.activeElement === document.body) document.getElementById('guess-input').focus();
    round = null;
  }
};
