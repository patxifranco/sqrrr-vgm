const root = document.getElementById('wm9');
const frame = document.getElementById('wm9-frame');
const title = document.getElementById('wm9-title');
const clock = document.getElementById('wm9-time');
const record = document.getElementById('wm9-record');
const volume = document.getElementById('volume-slider');

const IDLE = 'SQRRR VGM';
const TOP = 26, LEFT = 19, RIGHT = 7, FOOT = 78, DECK = 60;

const PALETTE = {
  tube: ['#b7ccea', '#93aad8', '#889fd2', '#8399cf', '#7d93cb', '#778cc7', '#7085c3', '#6a7ebf', '#6477b9', '#5f71b5', '#5c6eb2', '#5060a7', '#45549c'],
  silver: '#c0d3ea',
  sheen: ['#dfe8f5', '#dfe8f5', '#d1deee', '#c9d7ea', '#c7d3eb', '#c5d3ec', '#c1d2e9', '#c0d3ea'],
  highlight: '#fafdff',
  bevel: ['#61647f', '#93a0c1', '#a1b5d5'],
  rightBar: ['#60637e', '#b3c3e0', '#eaf7fa', '#c0d2e9', '#a1b5d5', '#92a2be', '#646871'],
  screen: '#000000',
  trough: ['#8b97b8', '#8f9cbb', '#789c8c', '#7ca28f', '#84a892', '#8db498', '#96bd9d', '#9fc7a1', '#a7d0a5', '#b2dbab', '#bbdeae'],
  deck: [[12, '#ffffff'], [17, '#fdfeff'], [21, '#f0f1f9'], [25, '#dfe6f7'], [29, '#cad5ed'], [36, '#bfcdea'], [43, '#c4d6ef'], [48, '#cadff4'], [52, '#c7d7ec'], [55, '#b6c2d9'], [57.5, '#93a2c3'], [59.6, '#646871']],
  band: ['#7a8cb9', '#515fa2', '#505fa3', '#5160a6', '#5362a9', '#5463ab', '#5868b1', '#5c6db4', '#6171b7', '#6677ba', '#6c7dbe', '#7284c2', '#798cc7', '#7d92cb', '#8399cf', '#8ba0d3', '#90a7d7', '#96adda', '#9ab1dc', '#9db6df', '#9eb6e0', '#829dd2', '#8396bb', '#646871'],
  glow: '#8aa1d3',
  socket: [[0, '#97a4c4'], [0.3, '#d3daec'], [0.55, '#aab4cd'], [0.78, '#c3d2ea'], [1, '#fbfcfe']],
  disc: [[0, '#ffffff'], [0.45, '#f6f7fa'], [0.72, '#d5dcef'], [1, '#c3e0f2']],
  ring: ['#b9bcc4', '#55646b'],
  glyph: ['#182b3c', '#547fa5'],
  pill: [[0, '#ffffff'], [0.3, '#f8f9fa'], [0.55, '#e5e7f4'], [0.8, '#c8e0f1'], [1, '#c0e0f0']],
  pillEdge: '#8a94ad',
  pillGlyph: '#202852',
  ramp: ['#9faacb', '#aebcdb'],
  rampLight: '#eef1f7',
  rim: '#646871',
  icon: '#ffffff',
  flag: ['#e8572c', '#7dbb2d', '#3d7fe3', '#f5c21b']
};

const rows = (id, colors, x1, y1, x2, y2) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${colors.map((c, i) => `<stop offset="${((i + 0.5) / colors.length).toFixed(4)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const stops = (list, from = 0, to = 1) => list.map(([at, c]) => `<stop offset="${((at - from) / (to - from)).toFixed(4)}" stop-color="${c}"/>`).join('');

function button(cx, cy, r) {
  return `<circle cx="${cx}" cy="${cy}" r="${r + 1.6}" fill="#8f9bb9" opacity="0.28" filter="url(#wm9-soft)"/><circle cx="${cx}" cy="${cy}" r="${r - 0.5}" fill="url(#wm9-disc)" stroke="url(#wm9-ring)" stroke-width="1.1"/><path d="M${cx - r * 0.62},${cy - r * 0.2} A${r * 0.68},${r * 0.68} 0 0 1 ${cx + r * 0.1},${cy - r * 0.68}" fill="none" stroke="#fff" stroke-width="${(r * 0.16).toFixed(2)}" stroke-linecap="round" opacity="0.9"/>`;
}

function draw(w, h) {
  const P = PALETTE;
  const S = h - FOOT, D = h - DECK, dw = w - 12, rx = dw - 59;
  const tubeBack = [...P.tube].reverse();
  const deckPath = `M0,0 L${dw},0 L${dw},33 A9,9 0 0 1 ${dw - 9},42 L233,42 C229,42 226,44.5 222,47.5 L214.5,55 C211.5,58 208,60 203,60 L19,60 C8,60 0,52 0,40 Z`;
  const bandPath = `M${dw},18 L266,18 C258,18 255,19.5 252,22 L236,37 C234,39 233,40.5 232.5,42 L${dw - 9},42 A9,9 0 0 0 ${dw},33 Z`;
  const shell = `M13,20 L88,20 C94,20 97,19 101,15.5 L115.5,1 Q116.5,0 118,0 L${w - 9},0 A9,9 0 0 1 ${w},9 L${w},${S + 19} L13,${S + 19} Z M21,26 L${w - 9},26 Q${w - 7},26 ${w - 7},28 L${w - 7},${S} L19,${S} L19,28 Q19,26 21,26 Z`;
  const pill = (x, flip) => `<g transform="translate(${x},1.5)"><rect width="34" height="12" rx="6" fill="url(#wm9-pill)" stroke="${P.pillEdge}"/><g fill="${P.pillGlyph}" transform="${flip ? 'translate(34,0) scale(-1,1)' : ''}"><path d="M9.6,2.6 L9.6,8.6 L5.8,5.6 Z M15.6,2.6 L15.6,8.6 L11.8,5.6 Z"/></g></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">
<defs>
${rows('wm9-spine', P.tube, 0, 0, 13, 0)}
${rows('wm9-tube', P.tube, 0, 7, 0, 20)}
<radialGradient id="wm9-turn" gradientUnits="userSpaceOnUse" cx="13" cy="20" r="13">${tubeBack.map((c, i) => `<stop offset="${((i + 0.5) / 13).toFixed(4)}" stop-color="${c}"/>`).join('')}</radialGradient>
${rows('wm9-sheen', P.sheen, 0, 0, 0, 8)}
${rows('wm9-right', P.rightBar, w - 7, 0, w, 0)}
${rows('wm9-trough', P.trough, 0, 1, 0, 12)}
<linearGradient id="wm9-deck" gradientUnits="userSpaceOnUse" x1="0" y1="12" x2="0" y2="60">${stops(P.deck, 12, 60)}</linearGradient>
${rows('wm9-band', P.band, 0, 18, 0, 42)}
<linearGradient id="wm9-tail" gradientUnits="userSpaceOnUse" x1="150" y1="0" x2="240" y2="0"><stop offset="0" stop-color="#97aed5" stop-opacity="0"/><stop offset="1" stop-color="#97aed5" stop-opacity="0.95"/></linearGradient>
<radialGradient id="wm9-glow" gradientUnits="userSpaceOnUse" cx="-5" cy="37" r="24"><stop offset="0" stop-color="${P.glow}"/><stop offset="0.55" stop-color="${P.glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${P.glow}" stop-opacity="0"/></radialGradient>
<linearGradient id="wm9-socket" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="50">${stops(P.socket)}</linearGradient>
<radialGradient id="wm9-disc" cx="0.34" cy="0.3" r="0.8">${stops(P.disc)}</radialGradient>
<linearGradient id="wm9-ring" x1="0.15" y1="0.1" x2="0.85" y2="0.9"><stop offset="0" stop-color="${P.ring[0]}"/><stop offset="1" stop-color="${P.ring[1]}"/></linearGradient>
<linearGradient id="wm9-glyph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.glyph[0]}"/><stop offset="1" stop-color="${P.glyph[1]}"/></linearGradient>
<linearGradient id="wm9-pill" x1="0" y1="0" x2="0" y2="1">${stops(P.pill)}</linearGradient>
<linearGradient id="wm9-ramp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.ramp[0]}"/><stop offset="1" stop-color="${P.ramp[1]}"/></linearGradient>
<filter id="wm9-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.9"/></filter>
<filter id="wm9-edge" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="0.55"/></filter>
<filter id="wm9-softer" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="2.2"/></filter>
<clipPath id="wm9-shell"><path d="${shell}" clip-rule="evenodd"/></clipPath>
<clipPath id="wm9-deckclip"><path d="${deckPath}"/></clipPath>
</defs>
<path d="M0,20 L13,20 L13,${S + 23} L0,${S + 6} Z" fill="url(#wm9-spine)"/>
<path d="M13,20 L0,20 A13,13 0 0 1 13,7 Z" fill="url(#wm9-turn)"/>
<path d="M13,7 L112,7 L112,20 L13,20 Z" fill="url(#wm9-tube)"/>
<path d="M0,${S + 6} L13,${S + 23}" fill="none" stroke="#7f8aa8" stroke-width="0.8"/>
<path d="${shell}" fill-rule="evenodd" fill="${P.silver}"/>
<g clip-path="url(#wm9-shell)">
<rect x="80" y="0" width="${w - 80}" height="8" fill="url(#wm9-sheen)"/>
<path d="M16.5,${S + 17} L16.5,28 Q16.5,23.5 21,23.5 L${w - 10},23.5" fill="none" stroke="${P.bevel[2]}"/>
<path d="M17.5,${S + 17} L17.5,28 Q17.5,24.5 21,24.5 L${w - 9},24.5" fill="none" stroke="${P.bevel[1]}"/>
<path d="M18.5,${S + 17} L18.5,28 Q18.5,25.5 21,25.5 L${w - 8},25.5" fill="none" stroke="${P.bevel[0]}"/>
<rect x="${w - 7}" y="26" width="7" height="${S - 7}" fill="url(#wm9-right)"/>
<path d="M${w - 9},2.5 A6.5,6.5 0 0 1 ${w - 2.5},9 L${w - 2.5},26" fill="none" stroke="${P.rightBar[4]}"/>
<path d="M${w - 9},1.5 A7.5,7.5 0 0 1 ${w - 1.5},9 L${w - 1.5},26" fill="none" stroke="${P.rightBar[5]}"/>
<path d="M${w - 9},0.5 A8.5,8.5 0 0 1 ${w - 0.5},9 L${w - 0.5},26" fill="none" stroke="${P.rightBar[6]}" opacity="0.85"/>
</g>
<path d="M13.5,${S + 19} L13.5,22 Q13.5,20.5 15,20.5 L88,20.5 C94,20.5 97.5,19.5 101.5,15.5 L115.6,1.9 Q116.3,1.5 118,1.5 L${w - 10},1.5" fill="none" stroke="${P.highlight}"/>
<path d="M19,${S + 0.5} L${w - 7},${S + 0.5} L${w - 7},${S + 13} Q${w - 7},${S + 16.5} ${w - 10.5},${S + 16.5} L22.5,${S + 16.5} Q19,${S + 16.5} 19,${S + 13} Z" fill="${P.screen}" stroke="${P.bevel[0]}"/>
<path d="M21,${S + 17.6} L${w - 9},${S + 17.6}" fill="none" stroke="#b3c3e0"/>
<g transform="translate(12,${D})">
<path d="${deckPath}" fill="url(#wm9-deck)"/>
<g clip-path="url(#wm9-deckclip)">
<rect x="0" y="0" width="${dw}" height="12.5" fill="#ffffff"/>
<circle cx="-5" cy="37" r="24" fill="url(#wm9-glow)"/>
<path d="M150,60 L150,47 C175,46 205,43 232,36 L244,60 Z" fill="url(#wm9-tail)" filter="url(#wm9-softer)"/>
<g filter="url(#wm9-edge)"><path d="${bandPath}" fill="url(#wm9-band)"/></g>
<rect x="3.5" y="1" width="${dw - 10.5}" height="11" rx="5.5" fill="url(#wm9-trough)"/>
<rect x="0" y="0" width="${dw}" height="1" fill="#ebf7fc"/>
<path d="M${dw},33 A9,9 0 0 1 ${dw - 9},42 L233,42 C229,42 226,44.5 222,47.5 L214.5,55 C211.5,58 208,60 203,60 L19,60 C8,60 0,52 0,40" fill="none" stroke="${P.rim}" stroke-width="1.6" opacity="0.9"/>
</g>
${pill(6.5, false)}${pill(dw - 42.5, true)}
<g filter="url(#wm9-soft)"><circle cx="22.5" cy="34.5" r="17.2" fill="url(#wm9-socket)"/><rect x="36" y="21.8" width="109.5" height="25.4" rx="12.7" fill="url(#wm9-socket)"/></g>
${button(22.5, 34.5, 14.5)}${button(52.5, 34.5, 9.5)}${button(79.5, 34.5, 9.5)}${button(104.5, 34.5, 9.5)}${button(131.5, 34.5, 9.5)}
<g fill="url(#wm9-glyph)">
<path class="wm9-ico-play" d="M19,28.6 L19,40.4 L29.2,34.5 Z"/>
<path class="wm9-ico-pause" d="M18.2,29 h3.4 v11 h-3.4 Z M23.6,29 h3.4 v11 h-3.4 Z"/>
<rect x="49.5" y="31.5" width="6" height="6"/>
<path d="M75,30.4 h1.7 v8.2 h-1.7 Z M83.4,30.4 L83.4,38.6 L77.2,34.5 Z"/>
<path d="M107.3,30.4 h1.7 v8.2 h-1.7 Z M100.6,30.4 L100.6,38.6 L106.8,34.5 Z"/>
<path d="M126.6,32.6 h2.4 l3.2,-2.9 v9.6 l-3.2,-2.9 h-2.4 Z"/>
</g>
<g fill="none" stroke="url(#wm9-glyph)" stroke-width="1.1" stroke-linecap="round"><path d="M134.3,31.4 l1.9,-1.3 M134.6,34.5 h2.3 M134.3,37.6 l1.9,1.3"/></g>
<path d="M152,36.6 L214.5,30.8 L210.5,37.6 L152,37.6 Z" fill="url(#wm9-ramp)"/>
<path d="M152,38.2 L210.8,38.2" fill="none" stroke="${P.rampLight}" stroke-width="1.1" stroke-linecap="round"/>
<g transform="translate(257,21.5)">
<path d="M1.6,3.4 C3.6,2.1 5.6,2.1 7.4,3.2 L6.4,7.9 C4.7,6.9 2.7,6.9 0.7,8.1 Z" fill="${P.flag[0]}"/>
<path d="M8.4,3.7 C10.3,4.9 12.3,4.9 14.7,3.5 L13.7,8.2 C11.5,9.5 9.5,9.5 7.5,8.4 Z" fill="${P.flag[1]}"/>
<path d="M0.5,9.1 C2.5,7.9 4.5,7.9 6.2,8.9 L5.2,13.6 C3.5,12.6 1.5,12.6 -0.5,13.8 Z" fill="${P.flag[2]}"/>
<path d="M7.3,9.4 C9.3,10.6 11.3,10.6 13.5,9.3 L12.5,14 C10.3,15.3 8.3,15.3 6.3,14.2 Z" fill="${P.flag[3]}"/>
</g>
<g transform="translate(${rx},0)" fill="none" stroke="${P.icon}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round" opacity="0.92">
<rect x="9.5" y="26.5" width="7" height="5.6"/>
<path d="M6,27 v-2.6 h3 M20,27 v-2.6 h-3 M6,31.6 v2.6 h3 M20,31.6 v2.6 h-3"/>
<rect x="27" y="23.6" width="8.2" height="8.2"/>
<circle cx="37.6" cy="32.4" r="4.8" fill="#6a7dbd"/>
<path d="M33.6,28.4 l5.4,5.4 M39.4,30.6 v3.4 h-3.4"/>
</g>
</g>
</svg>`;
}

let duration = 0;
let recordTime = null;

const two = n => String(n).padStart(2, '0');
const stamp = ms => `${two(Math.floor(ms / 60000))}:${two(Math.floor(ms / 1000) % 60)}`;

function placeRecord() {
  const at = recordTime && duration ? recordTime * 1000 / duration : 2;
  record.hidden = at > 1;
  root.style.setProperty('--r', Math.min(1, at));
  record.title = recordTime ? `Récord: ${recordTime.toFixed(2)} s` : '';
}

function showVolume() {
  root.style.setProperty('--v', volume.value / 100);
}

function fit() {
  const unit = parseFloat(getComputedStyle(root).getPropertyValue('--s')) || 2;
  const w = Math.round(root.offsetWidth / unit), h = Math.round(root.offsetHeight / unit);
  if (w < 340 || h < 160 || frame.dataset.size === `${w}x${h}`) return;
  frame.dataset.size = `${w}x${h}`;
  frame.innerHTML = draw(w, h);
}

new ResizeObserver(fit).observe(root);
volume.addEventListener('input', showVolume);
showVolume();
title.textContent = IDLE;

export const vgmPlayer = {
  start({ duration: length, recordTime: best = null, backwards = false }) {
    duration = length;
    recordTime = best;
    root.classList.add('playing');
    root.classList.toggle('reversed', backwards);
    title.textContent = backwards ? '???.mp3 · AL REVÉS' : '???.mp3';
    this.progress(0);
    placeRecord();
  },
  progress(percent) {
    const done = Math.min(1, Math.max(0, percent / 100));
    root.style.setProperty('--p', done);
    if (root.classList.contains('playing')) clock.textContent = `${stamp(done * duration)} / ${stamp(duration)}`;
  },
  setRecord(time) {
    recordTime = time;
    placeRecord();
  },
  setDuration(length) {
    duration = length;
    placeRecord();
  },
  stop(name) {
    root.classList.remove('playing', 'reversed');
    record.hidden = true;
    title.textContent = name || IDLE;
    clock.textContent = '';
  }
};
