const root = document.getElementById('wm9');
const frame = document.getElementById('wm9-frame');
const title = document.getElementById('wm9-title');
const clock = document.getElementById('wm9-time');
const record = document.getElementById('wm9-record');
const volume = document.getElementById('volume-slider');

const IDLE = 'SQRRR VGM';
const TOP = 29, LEFT = 70, RIGHT = 7, FOOT = 78, DECK = 60, TAB = 290;
const BUTTON_TEXELS = 2;
const BUTTON_SCALE = 0.86;

const PALETTE = {
  body: '#b3c1e8',
  shell: '#3a4fab',
  side: ['#7696ec', '#5067c7'],
  rim: ['#8cb4ff', '#6781e0'],
  outline: '#4660b8',
  seam: '#16287a',
  shadow: '#1c2a66',
  highlight: '#fafdff',
  sheen: '#ffffff',
  deep: '#93a3d6',
  screen: '#000000',
  button: ['#ffffff', '#f0f3fa', '#c3e0f2'],
  ring: '#6a7780',
  socket: '#8f9bb9',
  glyph: ['#182b3c', '#33597c', '#547fa5'],
  ramp: ['#8592ba', '#a3b1d6'],
  rampFoot: '#5f70ad',
  band: ['#8598c6', '#a9b8de', '#cfdefd'],
  glint: '#ffffff',
  disabled: '#a4a9b8'
};

function button(cx, cy, r) {
  const P = PALETTE;
  return `<circle cx="${cx}" cy="${cy + 2.2}" r="${r + 1.1}" fill="${P.glint}" filter="url(#wm9-edge)"/><circle cx="${cx}" cy="${cy - 0.5}" r="${r + 1.5}" fill="${P.socket}" opacity="0.8" filter="url(#wm9-soft)"/><circle cx="${cx}" cy="${cy}" r="${r - 0.4}" fill="url(#face)" stroke="${P.ring}" stroke-width="0.9"/>`;
}

function draw(w, h) {
  const P = PALETTE;
  const S = h - FOOT, D = h - DECK, X = LEFT - 6, dw = w - X, T = w - TAB, bx = X + 233;
  const hull = `M0,24 A10,10 0 0 1 10,14 L${T - 12},14 C${T},14 ${T},0 ${T + 12},0 L${w - 9},0 A9,9 0 0 1 ${w},9 L${w},${h - 27} A9,9 0 0 1 ${w - 9},${h - 18} L${bx},${h - 18} C${bx - 4},${h - 18} ${bx - 7},${h - 15.5} ${bx - 11},${h - 12.5} L${bx - 18.5},${h - 5} C${bx - 21.5},${h - 2} ${bx - 25},${h} ${bx - 30},${h} L${LEFT + 14},${h} C${LEFT + 5},${h} ${LEFT},${h - 6} ${LEFT - 4},${h - 14} L12,${h - 32} C5,${h - 34} 0,${h - 39} 0,${h - 47} Z`;
  const pale = `M4,48 A10,10 0 0 1 14,38 L${LEFT - 26},38 C${LEFT - 13},38 ${LEFT - 14},25 ${LEFT - 1},25 L${T - 24},25 C${T - 15},25 ${T - 13},20 ${T - 13},12 L${T - 13},-2 L${w + 2},-2 L${w + 2},${h + 2} L${LEFT - 5},${h + 2} L${LEFT - 5},${S + 32} C${LEFT - 5},${S + 23} ${LEFT - 9},${S + 19} ${LEFT - 16},${S + 16} L12,${S - 3} C7,${S - 5} 4,${S - 9} 4,${S - 15} Z`;
  const hole = `M${LEFT + 3},${TOP} L${w - RIGHT - 2},${TOP} Q${w - RIGHT},${TOP} ${w - RIGHT},${TOP + 2} L${w - RIGHT},${S + 13.5} Q${w - RIGHT},${S + 17} ${w - RIGHT - 3.5},${S + 17} L${LEFT + 3.5},${S + 17} Q${LEFT},${S + 17} ${LEFT},${S + 13.5} L${LEFT},${TOP + 3} Q${LEFT},${TOP} ${LEFT + 3},${TOP} Z`;
  const bandPath = `M${dw},18 L266,18 C258,18 255,19.5 252,22 L236,37 C234,39 233,40.5 232.5,42 L${dw - 9},42 A9,9 0 0 0 ${dw},33 Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">
<defs>
<linearGradient id="wm9-ramp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.ramp[0]}"/><stop offset="1" stop-color="${P.ramp[1]}"/></linearGradient>
<linearGradient id="wm9-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.button[0]}"/><stop offset="0.52" stop-color="${P.button[1]}"/><stop offset="1" stop-color="${P.button[2]}"/></linearGradient>
<linearGradient id="wm9-side" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${LEFT - 5}" y2="0"><stop offset="0" stop-color="${P.side[0]}"/><stop offset="0.5" stop-color="${P.side[1]}"/><stop offset="1" stop-color="${P.shell}"/></linearGradient>
<linearGradient id="wm9-rim" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="25"><stop offset="0" stop-color="${P.rim[0]}"/><stop offset="0.35" stop-color="${P.rim[1]}" stop-opacity="0.9"/><stop offset="1" stop-color="${P.shell}" stop-opacity="0"/></linearGradient>
<linearGradient id="wm9-pane" gradientUnits="userSpaceOnUse" x1="4" y1="0" x2="${LEFT}" y2="0"><stop offset="0" stop-color="${P.sheen}"/><stop offset="0.22" stop-color="${P.sheen}" stop-opacity="0.95"/><stop offset="1" stop-color="${P.sheen}" stop-opacity="0"/></linearGradient>
<linearGradient id="wm9-tab" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="24"><stop offset="0" stop-color="${P.sheen}" stop-opacity="0.9"/><stop offset="0.4" stop-color="${P.sheen}" stop-opacity="0.45"/><stop offset="1" stop-color="${P.sheen}" stop-opacity="0"/></linearGradient>
<linearGradient id="wm9-lead" gradientUnits="userSpaceOnUse" x1="0" y1="${D - 44}" x2="0" y2="${D}"><stop offset="0" stop-color="${P.sheen}" stop-opacity="0"/><stop offset="1" stop-color="${P.sheen}" stop-opacity="0.95"/></linearGradient>
<linearGradient id="wm9-foot" gradientUnits="userSpaceOnUse" x1="0" y1="${D}" x2="0" y2="${h}"><stop offset="0" stop-color="${P.sheen}" stop-opacity="0.95"/><stop offset="0.3" stop-color="${P.sheen}" stop-opacity="0.6"/><stop offset="0.62" stop-color="${P.deep}" stop-opacity="0.15"/><stop offset="1" stop-color="${P.deep}" stop-opacity="0.85"/></linearGradient>
<linearGradient id="wm9-band" gradientUnits="userSpaceOnUse" x1="0" y1="18" x2="0" y2="42"><stop offset="0" stop-color="${P.band[0]}"/><stop offset="0.5" stop-color="${P.band[1]}"/><stop offset="1" stop-color="${P.band[2]}"/></linearGradient>
<filter id="wm9-edge" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="0.55"/></filter>
<clipPath id="wm9-hull"><path d="${hull} ${hole}" clip-rule="evenodd"/></clipPath>
<clipPath id="wm9-pale"><path d="${pale}"/></clipPath>
</defs>
<path d="${hull} ${hole}" fill-rule="evenodd" fill="${P.shell}"/>
<g clip-path="url(#wm9-hull)">
<rect x="0" y="0" width="${LEFT - 5}" height="${h}" fill="url(#wm9-side)"/>
<rect x="0" y="14" width="${w}" height="11" fill="url(#wm9-rim)"/>
<path d="${pale}" fill="${P.body}"/>
<g clip-path="url(#wm9-pale)">
<rect x="4" y="25" width="${LEFT - 4}" height="${h}" fill="url(#wm9-pane)"/>
<rect x="${T - 13}" y="0" width="${TAB + 13}" height="25" fill="url(#wm9-tab)"/>
<rect x="0" y="${D - 44}" width="${LEFT}" height="44.5" fill="url(#wm9-lead)"/>
<rect x="0" y="${D}" width="${w}" height="${DECK}" fill="url(#wm9-foot)"/>
<g transform="translate(${X},${D})" filter="url(#wm9-edge)"><path d="${bandPath}" fill="url(#wm9-band)"/></g>
<path d="${pale}" transform="translate(0.9,1.4)" fill="none" stroke="${P.highlight}" stroke-width="1.2"/>
</g>
<path d="${pale}" fill="none" stroke="${P.seam}" stroke-width="1.2" opacity="0.85"/>
<path d="${hull}" fill="none" stroke="${P.outline}" stroke-width="2"/>
<path d="M1.5,${h - 47} L1.5,24 A8.5,8.5 0 0 1 10,15.5 L${T - 12},15.5 C${T + 1},15.5 ${T - 1},1.5 ${T + 12},1.5 L${w - 9},1.5" fill="none" stroke="${P.rim[0]}" stroke-width="1.2"/>
<circle cx="12" cy="25.7" r="6.2" fill="${P.rim[0]}" opacity="0.75"/>
<circle cx="12" cy="25" r="5.4" fill="url(#wm9-face)" stroke="${P.seam}" stroke-width="0.8"/>
<path d="M9.9,24.2 L12,22.4 L14.1,24.2 M9.9,25.8 L12,27.6 L14.1,25.8" fill="none" stroke="${P.glyph[1]}" stroke-width="1.1"/>
<path d="${hole}" fill="none" stroke="${P.shadow}" stroke-width="2.6"/>
<path d="M${LEFT + 3},${S + 18.6} L${w - RIGHT - 3},${S + 18.6}" fill="none" stroke="${P.highlight}" stroke-width="1.1"/>
<path d="M${w - RIGHT + 1.6},${TOP + 3} L${w - RIGHT + 1.6},${S + 14}" fill="none" stroke="${P.highlight}" stroke-width="1.1"/>
</g>
<path d="M${LEFT},${S} L${w - RIGHT},${S} L${w - RIGHT},${S + 13.5} Q${w - RIGHT},${S + 17} ${w - RIGHT - 3.5},${S + 17} L${LEFT + 3.5},${S + 17} Q${LEFT},${S + 17} ${LEFT},${S + 13.5} Z" fill="${P.screen}"/>
<g transform="translate(${X},${D})">
<path d="M152,36.6 L214.5,30.8 L210.5,37.6 L152,37.6 Z" fill="url(#wm9-ramp)" stroke="${P.ring}" stroke-width="0.6"/>
<path d="M152,37.3 L210.7,37.3" fill="none" stroke="${P.rampFoot}" stroke-width="1.2"/>
</g>
</svg>`;
}

function buttons(dw, playing) {
  const P = PALETTE;
  const unit = (cx, r, icon) => `<g transform="translate(${cx},34.5) scale(${BUTTON_SCALE}) translate(${-cx},-34.5)">${button(cx, 34.5, r)}<g fill="url(#glyph)">${icon}</g><circle cx="${cx}" cy="34.5" r="${r - 0.4}" fill="${P.disabled}" opacity="0.4"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dw} ${DECK}" width="${dw * BUTTON_TEXELS}" height="${DECK * BUTTON_TEXELS}" shape-rendering="crispEdges">
<defs>
<linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.button[0]}"/><stop offset="0.52" stop-color="${P.button[1]}"/><stop offset="1" stop-color="${P.button[2]}"/></linearGradient>
<linearGradient id="glyph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.glyph[0]}"/><stop offset="0.5" stop-color="${P.glyph[1]}"/><stop offset="1" stop-color="${P.glyph[2]}"/></linearGradient>
<filter id="wm9-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.3"/></filter>
<filter id="wm9-edge" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="0.15"/></filter>
</defs>
${unit(22.5, 14.5, playing ? '<path d="M18.2,29 h3.4 v11 h-3.4 Z M23.6,29 h3.4 v11 h-3.4 Z"/>' : '<path d="M19,28.6 L19,40.4 L29.2,34.5 Z"/>')}
${unit(52.5, 9.5, '<rect x="49.5" y="31.5" width="6" height="6"/>')}
${unit(79.5, 9.5, '<path d="M75,30.4 h1.7 v8.2 h-1.7 Z M83.4,30.4 L83.4,38.6 L77.2,34.5 Z"/>')}
${unit(104.5, 9.5, '<path d="M107.3,30.4 h1.7 v8.2 h-1.7 Z M100.6,30.4 L100.6,38.6 L106.8,34.5 Z"/>')}
${unit(131.5, 9.5, '<path d="M126.6,32.6 h2.4 l3.2,-2.9 v9.6 l-3.2,-2.9 h-2.4 Z M134,31 h2 v1.2 h-2 Z M134,33.9 h2.6 v1.2 h-2.6 Z M134,36.8 h2 v1.2 h-2 Z"/>')}
</svg>`;
}

function lowRes(dw) {
  for (const playing of [false, true]) {
    const canvas = document.createElement('canvas');
    canvas.className = `wm9-buttons ${playing ? 'wm9-ico-pause' : 'wm9-ico-play'}`;
    canvas.width = Math.round(dw * BUTTON_TEXELS);
    canvas.height = Math.round(DECK * BUTTON_TEXELS);
    const img = new Image();
    img.onload = () => canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buttons(dw, playing))}`;
    frame.appendChild(canvas);
  }
}

let duration = 0;
let recordTime = null;
let endless = false;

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
  lowRes(w - LEFT + 6);
}

new ResizeObserver(fit).observe(root);
volume.addEventListener('input', showVolume);
showVolume();
title.textContent = IDLE;

export const vgmPlayer = {
  start({ duration: length, recordTime: best = null, backwards = false, open = false }) {
    duration = length;
    recordTime = best;
    endless = open;
    root.classList.add('playing');
    root.classList.toggle('reversed', backwards);
    title.textContent = '???.mp3';
    this.progress(0);
    placeRecord();
  },
  progress(percent) {
    const done = Math.min(1, Math.max(0, percent / 100));
    root.style.setProperty('--p', done);
    if (root.classList.contains('playing')) clock.textContent = endless ? stamp(done * duration) : `${stamp(done * duration)} / ${stamp(duration)}`;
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
