const STAGE_W = 1920, STAGE_H = 1080;
const MARGIN = 90;
const RATE = 60, SUBSTEPS = 4, SECONDS = 70;
const SPEED_MIN = 400, SPEED_MAX = 1400;
const TURN_MIN = 0.05, TURN_MAX = 0.75;
const STALL_CHANCE = 0.14;
const STEER = 28;
const HOLD = 0.35;
const HEAR = 320;
const REACH = 160;
const REPORT = 250;
const PAN_WIDTH = 520;
const WET = 0.22;
const SMOOTH = 0.04;

const stage = document.getElementById('vgm-stage');
const input = document.getElementById('guess-input');
const mouse = { x: STAGE_W / 2, y: STAGE_H / 2 };
let graph = null;
let box = null;
let path = null;
let origin = 0;
let frame = 0;
let seen = 0;
let followed = 0;
let reported = 0;

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function plan(seed) {
  const next = random(seed);
  const count = SECONDS * RATE;
  const points = new Float32Array(count * 2);
  const step = 1 / (RATE * SUBSTEPS);
  let x = MARGIN + next() * (STAGE_W - 2 * MARGIN);
  let y = MARGIN + next() * (STAGE_H - 2 * MARGIN);
  let vx = 0, vy = 0, tx = 0, ty = 0, turn = HOLD;
  for (let i = 0; i < count * SUBSTEPS; i++) {
    if (turn <= 0) {
      const dx = next() * 2 - 1, dy = next() * 2 - 1;
      const length = Math.sqrt(dx * dx + dy * dy) || 1;
      const speed = next() < STALL_CHANCE ? 0 : SPEED_MIN + next() * (SPEED_MAX - SPEED_MIN);
      tx = dx / length * speed;
      ty = dy / length * speed;
      turn = TURN_MIN + next() * (TURN_MAX - TURN_MIN);
    }
    turn -= step;
    vx += (tx - vx) * STEER * step;
    vy += (ty - vy) * STEER * step;
    x += vx * step;
    y += vy * step;
    if (x < MARGIN) { x = MARGIN; vx = Math.abs(vx); tx = Math.abs(tx); }
    if (x > STAGE_W - MARGIN) { x = STAGE_W - MARGIN; vx = -Math.abs(vx); tx = -Math.abs(tx); }
    if (y < MARGIN) { y = MARGIN; vy = Math.abs(vy); ty = Math.abs(ty); }
    if (y > STAGE_H - MARGIN) { y = STAGE_H - MARGIN; vy = -Math.abs(vy); ty = -Math.abs(ty); }
    if (i % SUBSTEPS === 0) {
      points[i / SUBSTEPS * 2] = x;
      points[i / SUBSTEPS * 2 + 1] = y;
    }
  }
  return points;
}

export function at(points, seconds) {
  const last = points.length / 2 - 1;
  const f = Math.min(last, Math.max(0, seconds * RATE));
  const a = Math.floor(f), b = Math.min(last, a + 1), k = f - a;
  return { x: points[a * 2] + (points[b * 2] - points[a * 2]) * k, y: points[a * 2 + 1] + (points[b * 2 + 1] - points[a * 2 + 1]) * k };
}

function impulse(ctx) {
  const length = Math.floor(ctx.sampleRate * 1.8);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
  }
  return buffer;
}

function wire(audio) {
  if (graph) return graph;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const source = ctx.createMediaElementSource(audio);
  const pan = ctx.createStereoPanner(), dry = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver();
  const low = [ctx.createBiquadFilter(), ctx.createBiquadFilter()], meter = ctx.createAnalyser();
  for (const cut of low) cut.Q.value = 0;
  meter.fftSize = 2048;
  room.buffer = impulse(ctx);
  wet.gain.value = 0;
  source.connect(pan);
  low[0].connect(low[1]);
  low[1].connect(pan);
  pan.connect(meter);
  pan.connect(dry);
  dry.connect(ctx.destination);
  room.connect(wet);
  wet.connect(ctx.destination);
  const wake = () => { if (ctx.state === 'suspended') ctx.resume(); };
  document.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', wake);
  wake();
  return (graph = { ctx, source, pan, dry, wet, room, low, meter, echo: false, dull: false });
}

export function muffle(audio, pitch) {
  const { ctx, source, pan, low, meter } = wire(audio), on = pitch != null;
  if (graph.dull !== on) {
    graph.dull = on;
    source.disconnect();
    source.connect(on ? low[0] : pan);
    if (on) for (const cut of low) cut.frequency.value = pitch;
  }
  if (on) for (const cut of low) cut.frequency.setTargetAtTime(pitch, ctx.currentTime, SMOOTH);
  return meter;
}

function echo(on) {
  if (!graph || graph.echo === on) return;
  graph.echo = on;
  if (on) graph.pan.connect(graph.room);
  else graph.pan.disconnect(graph.room);
}

function mix(volume, reverb, side) {
  if (!graph) return;
  const now = graph.ctx.currentTime;
  graph.dry.gain.setTargetAtTime(volume, now, SMOOTH);
  graph.wet.gain.setTargetAtTime(reverb, now, SMOOTH);
  graph.pan.pan.setTargetAtTime(side, now, SMOOTH);
}

function tick() {
  if (!box) return;
  const now = performance.now();
  const p = at(path, (now - origin) / 1000);
  box.style.transform = `translate(${p.x}px, ${p.y}px)`;
  const distance = Math.hypot(p.x - mouse.x, p.y - mouse.y);
  const volume = Math.max(0, 1 - distance / HEAR) ** 2;
  mix(volume, WET * Math.sqrt(volume), Math.max(-1, Math.min(1, (p.x - mouse.x) / PAN_WIDTH)));
  followed += Math.min(100, now - seen) / (1 + (distance / REACH) ** 2);
  seen = now;
  if (now - reported > REPORT && vgmSpeaker.report) {
    reported = now;
    vgmSpeaker.report(followed / Math.max(1, now - origin));
  }
  frame = requestAnimationFrame(tick);
}

document.addEventListener('mousemove', (e) => {
  const r = stage.getBoundingClientRect();
  if (!r.width) return;
  mouse.x = (e.clientX - r.left) / r.width * STAGE_W;
  mouse.y = (e.clientY - r.top) / r.height * STAGE_H;
});

export const vgmSpeaker = {
  report: null,
  start(round, audio) {
    this.stop();
    if (!round) return;
    wire(audio);
    if (round.elapsed >= round.listen) return mix(0, 0, 0);
    echo(true);
    path = plan(round.seed);
    origin = performance.now() - (round.elapsed || 0);
    seen = performance.now();
    followed = 0;
    reported = seen;
    box = document.createElement('div');
    box.className = 'vgm-speaker';
    box.innerHTML = '<img src="wmp/speaker.svg" alt="">';
    stage.appendChild(box);
    input.disabled = true;
    tick();
  },
  stop() {
    this.hush(1);
  },
  hush(volume = 0) {
    cancelAnimationFrame(frame);
    mix(volume, 0, 0);
    echo(false);
    if (!box) return;
    const gone = box;
    box = null;
    gone.classList.add('out');
    input.disabled = false;
    if (!document.activeElement?.closest('.va-mini')) input.focus();
    setTimeout(() => gone.remove(), 220);
  }
};
