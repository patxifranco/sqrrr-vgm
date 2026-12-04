const root = document.getElementById('wm9');
const frame = document.getElementById('wm9-frame');
const title = document.getElementById('wm9-title');
const clock = document.getElementById('wm9-time');
const record = document.getElementById('wm9-record');
const volume = document.getElementById('volume-slider');

const IDLE = 'SQRRR VGM';
const TOP = 26, LEFT = 40, RIGHT = 7, FOOT = 78, DECK = 60;
const BUTTON_TEXELS = 2;

const PALETTE = {
  body: '#4b69bc',
  shadow: '#111f78',
  highlight: '#6874d2',
  sheen: '#8492e9',
  deep: '#374fa8',
  screen: '#000000',
  button: ['#fffffd', '#ced7fd', '#7281d3'],
  glyph: ['#7281d3', '#00299b', '#4b5fb4'],
  groove: ['#0b1561', '#1e3199'],
  band: ['#3249a4', '#3e57b2', '#506dc2'],
  glint: '#a2adf2',
  disabled: '#a4a9b8'
};

function button(cx, cy, r) {
  const P = PALETTE;
  return `<circle cx="${cx}" cy="${cy + 2.5}" r="${r + 1.1}" fill="${P.glint}" filter="url(#wm9-edge)"/><circle cx="${cx}" cy="${cy - 0.5}" r="${r + 1.5}" fill="${P.shadow}" opacity="0.75" filter="url(#wm9-soft)"/><circle cx="${cx}" cy="${cy}" r="${r - 0.4}" fill="url(#face)" stroke="${P.shadow}" stroke-width="0.9"/>`;
}

function draw(w, h) {
  const P = PALETTE;
  const S = h - FOOT, D = h - DECK, dw = w - 12;
  const crown = `M0,20 A13,13 0 0 1 13,7 L92,7 C97,7 99,6 102,3.5 L104,1.6 Q105.8,0 108.5,0 L${w - 9},0 A9,9 0 0 1 ${w},9`;
  const hull = `${crown} L${w},${h - 27} A9,9 0 0 1 ${w - 9},${h - 18} L245,${h - 18} C241,${h - 18} 238,${h - 15.5} 234,${h - 12.5} L226.5,${h - 5} C223.5,${h - 2} 220,${h} 215,${h} L19,${h} C8,${h} 0,${h - 8} 0,${h - 20} Z`;
  const hole = `M${LEFT + 2},${TOP} L${w - RIGHT - 2},${TOP} Q${w - RIGHT},${TOP} ${w - RIGHT},${TOP + 2} L${w - RIGHT},${S + 13.5} Q${w - RIGHT},${S + 17} ${w - RIGHT - 3.5},${S + 17} L${LEFT + 3.5},${S + 17} Q${LEFT},${S + 17} ${LEFT},${S + 13.5} L${LEFT},${TOP + 2} Q${LEFT},${TOP} ${LEFT + 2},${TOP} Z`;
  const bandPath = `M${dw},18 L266,18 C258,18 255,19.5 252,22 L236,37 C234,39 233,40.5 232.5,42 L${dw - 9},42 A9,9 0 0 0 ${dw},33 Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">
<defs>
<linearGradient id="wm9-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.button[0]}"/><stop offset="0.52" stop-color="${P.button[1]}"/><stop offset="1" stop-color="${P.button[2]}"/></linearGradient>
<linearGradient id="wm9-glyph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.glyph[0]}"/><stop offset="0.5" stop-color="${P.glyph[1]}"/><stop offset="1" stop-color="${P.glyph[2]}"/></linearGradient>
<linearGradient id="wm9-groove" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.groove[0]}"/><stop offset="1" stop-color="${P.groove[1]}"/></linearGradient>
<linearGradient id="wm9-side" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${LEFT}" y2="0"><stop offset="0" stop-color="${P.sheen}" stop-opacity="0.55"/><stop offset="0.3" stop-color="${P.sheen}" stop-opacity="0.12"/><stop offset="0.62" stop-color="${P.shadow}" stop-opacity="0"/><stop offset="1" stop-color="${P.shadow}" stop-opacity="0.5"/></linearGradient>
<linearGradient id="wm9-gloss" gradientUnits="userSpaceOnUse" x1="0" y1="${TOP}" x2="0" y2="${S}"><stop offset="0" stop-color="${P.sheen}" stop-opacity="0.5"/><stop offset="0.35" stop-color="${P.sheen}" stop-opacity="0.05"/><stop offset="0.7" stop-color="${P.shadow}" stop-opacity="0"/><stop offset="1" stop-color="${P.shadow}" stop-opacity="0.3"/></linearGradient>
<linearGradient id="wm9-foot" gradientUnits="userSpaceOnUse" x1="0" y1="${D}" x2="0" y2="${h}"><stop offset="0" stop-color="${P.sheen}" stop-opacity="0.35"/><stop offset="0.3" stop-color="${P.sheen}" stop-opacity="0"/><stop offset="0.6" stop-color="${P.deep}" stop-opacity="0.35"/><stop offset="1" stop-color="${P.shadow}" stop-opacity="0.55"/></linearGradient>
<linearGradient id="wm9-band" gradientUnits="userSpaceOnUse" x1="0" y1="18" x2="0" y2="42"><stop offset="0" stop-color="${P.band[0]}"/><stop offset="0.5" stop-color="${P.band[1]}"/><stop offset="1" stop-color="${P.band[2]}"/></linearGradient>
<filter id="wm9-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.8"/></filter>
<filter id="wm9-edge" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="0.55"/></filter>
<filter id="wm9-haze" x="-10%" y="-100%" width="120%" height="300%"><feGaussianBlur stdDeviation="2.4"/></filter>
<clipPath id="wm9-hull"><path d="${hull} ${hole}" clip-rule="evenodd"/></clipPath>
</defs>
<path d="${hull} ${hole}" fill-rule="evenodd" fill="${P.body}"/>
<g clip-path="url(#wm9-hull)">
<path d="${crown}" fill="none" stroke="${P.sheen}" stroke-width="16" opacity="0.45" filter="url(#wm9-haze)"/>
<rect x="0" y="${TOP}" width="${LEFT}" height="${S - TOP + 18}" fill="url(#wm9-gloss)"/>
<rect x="0" y="${TOP}" width="${LEFT}" height="${S - TOP + 17}" fill="url(#wm9-side)"/>
<rect x="0" y="${D}" width="${w}" height="${DECK}" fill="url(#wm9-foot)"/>
<g transform="translate(12,${D})" filter="url(#wm9-edge)"><path d="${bandPath}" fill="url(#wm9-band)"/></g>
<path d="${hull}" fill="none" stroke="${P.shadow}" stroke-width="2" opacity="0.95"/>
<path d="M1.5,${h - 20} L1.5,20 A11.5,11.5 0 0 1 13,8.5 L92,8.5 C97.6,8.5 100,7.2 103,4.6 L105,2.8 Q106.4,1.5 108.5,1.5 L${w - 9},1.5" fill="none" stroke="${P.highlight}" stroke-width="1.2"/>
<path d="${hole}" fill="none" stroke="${P.shadow}" stroke-width="3"/>
<path d="M${LEFT + 3},${S + 18.6} L${w - RIGHT - 3},${S + 18.6}" fill="none" stroke="${P.highlight}" stroke-width="1.1"/>
<path d="M${w - RIGHT + 1.6},${TOP + 3} L${w - RIGHT + 1.6},${S + 14}" fill="none" stroke="${P.highlight}" stroke-width="1.1"/>
</g>
<path d="M${LEFT},${S} L${w - RIGHT},${S} L${w - RIGHT},${S + 13.5} Q${w - RIGHT},${S + 17} ${w - RIGHT - 3.5},${S + 17} L${LEFT + 3.5},${S + 17} Q${LEFT},${S + 17} ${LEFT},${S + 13.5} Z" fill="${P.screen}"/>
<g transform="translate(12,${D})">
<rect x="3.5" y="2.6" width="${dw - 10.5}" height="11" rx="5.5" fill="${P.glint}"/>
<rect x="3.5" y="1" width="${dw - 10.5}" height="11" rx="5.5" fill="url(#wm9-groove)"/>
<path d="M152,38.4 L214.5,32.6 L210.5,39.4 L152,39.4 Z" fill="${P.glint}"/>
<path d="M152,36.6 L214.5,30.8 L210.5,37.6 L152,37.6 Z" fill="url(#wm9-groove)"/>
</g>
</svg>`;
}

function buttons(dw, playing) {
  const P = PALETTE;
  const pill = (x, flip) => `<g transform="translate(${x},1.5)"><rect y="2" width="34" height="12" rx="6" fill="${P.glint}"/><rect width="34" height="12" rx="6" fill="url(#face)" stroke="${P.shadow}" stroke-width="0.9"/><g fill="url(#glyph)" transform="${flip ? 'translate(34,0) scale(-1,1)' : ''}"><path d="M15.4,3 L15.4,9 L11.4,6 Z M21.4,3 L21.4,9 L17.4,6 Z"/></g><rect width="34" height="12" rx="6" fill="${P.disabled}" opacity="0.5"/></g>`;
  const off = (cx, r) => `<circle cx="${cx}" cy="34.5" r="${r - 0.4}" fill="${P.disabled}" opacity="0.5"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dw} ${DECK}" width="${dw * BUTTON_TEXELS}" height="${DECK * BUTTON_TEXELS}" shape-rendering="crispEdges">
<defs>
<linearGradient id="face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.button[0]}"/><stop offset="0.52" stop-color="${P.button[1]}"/><stop offset="1" stop-color="${P.button[2]}"/></linearGradient>
<linearGradient id="glyph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.glyph[0]}"/><stop offset="0.5" stop-color="${P.glyph[1]}"/><stop offset="1" stop-color="${P.glyph[2]}"/></linearGradient>
<filter id="wm9-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="0.3"/></filter>
<filter id="wm9-edge" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="0.15"/></filter>
</defs>
${pill(6.5, false)}${pill(dw - 42.5, true)}
${button(22.5, 34.5, 14.5)}${button(52.5, 34.5, 9.5)}${button(79.5, 34.5, 9.5)}${button(104.5, 34.5, 9.5)}${button(131.5, 34.5, 9.5)}
<g fill="url(#glyph)">
${playing ? '<path d="M18.2,29 h3.4 v11 h-3.4 Z M23.6,29 h3.4 v11 h-3.4 Z"/>' : '<path d="M19,28.6 L19,40.4 L29.2,34.5 Z"/>'}
<rect x="49.5" y="31.5" width="6" height="6"/>
<path d="M75,30.4 h1.7 v8.2 h-1.7 Z M83.4,30.4 L83.4,38.6 L77.2,34.5 Z"/>
<path d="M107.3,30.4 h1.7 v8.2 h-1.7 Z M100.6,30.4 L100.6,38.6 L106.8,34.5 Z"/>
<path d="M126.6,32.6 h2.4 l3.2,-2.9 v9.6 l-3.2,-2.9 h-2.4 Z M134,31 h2 v1.2 h-2 Z M134,33.9 h2.6 v1.2 h-2.6 Z M134,36.8 h2 v1.2 h-2 Z"/>
</g>
${off(22.5, 14.5)}${off(52.5, 9.5)}${off(79.5, 9.5)}${off(104.5, 9.5)}${off(131.5, 9.5)}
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
  lowRes(w - 12);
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
