import { steer } from './steady.js';

const STAGE_W = 1920, STAGE_H = 1080;
const DECK_W = 480, DECK_H = 340;
const START_X = 1070, START_Y = 170;
const CENTER_X = 175, CENTER_Y = 170;
const DEAD = 18;
const DEAF = false, DEAF_CUT = 200, DEAF_STAGES = 2;
const SEND = 50;
const SAMPLE = 100, SAMPLES = 400;
const TURN = 200;
const ARM_SWEEP = 24;
const UNKNOWN_LENGTH = 60;

const stage = document.getElementById('vgm-stage');
const input = document.getElementById('guess-input');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mouse = { x: 0, y: 0 };
const deck = { x: START_X, y: START_Y, pos: 0, rate: 0 };
const spin = { hand: 0, time: 0, steady: 0, rate: 0 };
let engine = null;
let node = null;
let box = null;
let parts = null;
let mine = false;
let player = null;
let length = UNKNOWN_LENGTH;
let held = false;
let moving = null;
let pull = 0;
let angle = null;
let turned = 0;
let samples = [];
let sampled = 0;
let seen = 0;
let sent = 0;
let frame = 0;

function wire() {
  if (engine) return engine;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const deaf = Array.from({ length: DEAF_STAGES }, () => ctx.createBiquadFilter());
  deaf.forEach((filter, i) => {
    filter.type = 'lowpass';
    filter.frequency.value = DEAF_CUT;
    filter.connect(deaf[i + 1] || gain);
  });
  const wake = () => { if (ctx.state === 'suspended') ctx.resume(); };
  document.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', wake);
  wake();
  return (engine = { ctx, gain, deaf, ready: ctx.audioWorklet.addModule(new URL('./scratch-worklet.js', import.meta.url)) });
}

async function load(url, round) {
  const { ctx, gain, deaf, ready } = wire();
  const [buffer] = await Promise.all([fetch(url).then(response => response.arrayBuffer()).then(data => ctx.decodeAudioData(data)), ready]);
  if (box !== round) return;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel).slice());
  node = new AudioWorkletNode(ctx, 'scratch', { numberOfInputs: 0, outputChannelCount: [2] });
  node.port.postMessage({ channels }, channels.map(channel => channel.buffer));
  node.connect(DEAF && mine ? deaf[0] : gain);
  length = buffer.duration;
}

function post() {
  if (node) node.port.postMessage({ pos: deck.pos, rate: deck.rate });
}

function tick() {
  if (!box) return;
  const now = performance.now();
  const dt = clamp((now - seen) / 1000, 0.001, 0.1);
  seen = now;
  if (mine) {
    deck.rate = steer(spin, pull / dt / TURN, held, dt);
    turned += spin.hand * TURN * dt;
    pull = 0;
    if (now - sampled > SAMPLE && samples.length < SAMPLES) {
      sampled = now;
      samples.push(held ? Math.round(spin.hand * 100) : null);
    }
  }
  deck.pos += deck.rate * dt;
  if (deck.pos < 0 || deck.pos > length) {
    deck.pos = clamp(deck.pos, 0, length);
    if (mine) deck.rate = 0;
  }
  if (mine) {
    post();
    if (now - sent > SEND && vgmScratch.send) {
      sent = now;
      vgmScratch.send(deck);
    }
  }
  if (engine) engine.gain.gain.value = player.volume;
  box.style.transform = `translate(${deck.x}px, ${deck.y}px)`;
  parts.vinyl.style.transform = `rotate(${mine ? turned : deck.pos * TURN}deg)`;
  parts.arm.style.transform = `rotate(${ARM_SWEEP * deck.pos / length}deg)`;
  frame = requestAnimationFrame(tick);
}

window.addEventListener('pointermove', (e) => {
  const r = stage.getBoundingClientRect();
  if (!r.width) return;
  const x = (e.clientX - r.left) / r.width * STAGE_W;
  const y = (e.clientY - r.top) / r.height * STAGE_H;
  if ((held || moving) && !(e.buttons & 1)) release();
  mouse.x = x;
  mouse.y = y;
  if (held) turn();
  if (moving) {
    deck.x = clamp(x - moving.x, 0, STAGE_W - DECK_W);
    deck.y = clamp(y - moving.y, 0, STAGE_H - DECK_H);
  }
});

function turn() {
  const dx = mouse.x - deck.x - CENTER_X, dy = mouse.y - deck.y - CENTER_Y;
  if (Math.hypot(dx, dy) < DEAD) {
    angle = null;
    return;
  }
  const now = Math.atan2(dy, dx) * 180 / Math.PI;
  if (angle !== null) pull += ((now - angle + 540) % 360) - 180;
  angle = now;
}

function release() {
  held = false;
  moving = null;
  if (box) box.classList.remove('held');
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);
window.addEventListener('blur', release);

function grab(e) {
  if (!mine || e.button !== 0) return;
  if (e.target === parts.vinyl) {
    held = true;
    pull = 0;
    angle = null;
    turn();
    box.classList.add('held');
  } else {
    moving = { x: mouse.x - deck.x, y: mouse.y - deck.y };
  }
}

export const vgmScratch = {
  send: null,
  log: null,
  start(round, url, audio, me) {
    this.stop();
    if (!round) return;
    player = audio;
    mine = round.dj === me;
    Object.assign(deck, { x: START_X, y: START_Y, pos: 0, rate: 0 });
    Object.assign(spin, { hand: 0, time: 0, steady: 0, rate: 0 });
    turned = 0;
    samples = [];
    length = UNKNOWN_LENGTH;
    seen = performance.now();
    box = document.createElement('div');
    box.className = mine ? 'vgm-deck mine' : 'vgm-deck';
    box.innerHTML = '<img class="deck-body" src="wmp/deck.svg" alt="" draggable="false"><img class="deck-vinyl" src="wmp/vinyl.svg" alt="" draggable="false"><i class="deck-sheen"></i>'
      + '<img class="deck-arm" src="wmp/tonearm.svg" alt="" draggable="false"><b class="deck-name"></b>';
    parts = { vinyl: box.querySelector('.deck-vinyl'), arm: box.querySelector('.deck-arm') };
    box.querySelector('.deck-name').textContent = `DJ ${round.dj}`;
    box.addEventListener('pointerdown', grab);
    stage.appendChild(box);
    if (mine) input.disabled = true;
    load(url, box).catch(() => {});
    tick();
  },
  follow(state) {
    if (!box || mine) return;
    Object.assign(deck, state);
    post();
  },
  stop() {
    cancelAnimationFrame(frame);
    release();
    if (node) node.disconnect();
    node = null;
    if (!box) return;
    const gone = box;
    box = null;
    if (mine) input.disabled = false;
    if (mine && vgmScratch.log) vgmScratch.log(samples);
    gone.classList.add('out');
    setTimeout(() => gone.remove(), 220);
  }
};
