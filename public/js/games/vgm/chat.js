import { escapeHtml } from '../../core/index.js';

const emoticonMap = {
  ':)': 'regular_smile.png',
  ':D': 'teeth_smile.png',
  ':O': 'omg_smile.png',
  ':P': 'tongue_smile.png',
  ';)': 'wink_smile.gif',
  ':(': 'sad_smile.png',
  ':S': 'confused_smile.png',
  ':|': 'what_face.png',
  ":'(": 'cry_smile.gif',
  ':$': 'red_smile.png',
  '8)': 'shades_smile.png',
  ':@': 'angry_smile.png',
  '(A)': 'angel_smile.png',
  '(6)': 'devil_smile.png',
  ':*': 'kiss.png',
  '(47)': '47_47.png',
  '(48)': '48_48.png',
  '(49)': '49_49.png',
  '(50)': '50_50.png',
  '(51)': '51_51.png',
  '(52)': '52_52.png',
  '(71)': '71_71.png',
  '(72)': '72_72.png',
  '(74)': '74_74.gif',
  '(77)': '77_77.png'
};

function replaceEmoticons(text) {
  let result = text;
  for (const [code, file] of Object.entries(emoticonMap)) {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'g');
    result = result.replace(regex, `<img src="emoticons/${file}" class="chat-emoticon" alt="${code}">`);
  }
  return result;
}

function letterSpans(text, cls, delayFor) {
  const emoticons = [];
  let processedText = text;

  for (const [code, file] of Object.entries(emoticonMap)) {
    const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'g');
    let match;
    while ((match = regex.exec(processedText)) !== null) {
      const placeholder = `\x00EMO${emoticons.length}\x00`;
      emoticons.push({ code, file, index: match.index });
      processedText = processedText.slice(0, match.index) + placeholder + processedText.slice(match.index + code.length);
      regex.lastIndex = match.index + placeholder.length;
    }
  }

  let result = '';
  let letterIndex = 0;
  let i = 0;

  while (i < processedText.length) {
    if (processedText.slice(i).startsWith('\x00EMO')) {
      const endIndex = processedText.indexOf('\x00', i + 4);
      const emoIndex = parseInt(processedText.slice(i + 4, endIndex));
      const emo = emoticons[emoIndex];
      result += `<img src="emoticons/${emo.file}" class="chat-emoticon" alt="${emo.code}">`;
      i = endIndex + 1;
    } else if (processedText[i] === ' ') {
      result += ' ';
      i++;
    } else {
      result += `<span class="${cls}" style="animation-delay: ${delayFor(letterIndex)}">${escapeHtml(processedText[i])}</span>`;
      letterIndex++;
      i++;
    }
  }

  return result;
}

const createWaveText = text => letterSpans(text, 'wave-letter', i => `${(i * 0.05) % 0.6}s`);
const pick = a => a[Math.floor(Math.random() * a.length)];
function mangle(text, mode) {
  if (/https?:\/\//.test(text)) return text;
  switch (mode) {
    case 'uwu': return text.replace(/[rl]/g, 'w').replace(/[RL]/g, 'W').replace(/n([aeiou])/gi, 'ny$1') + ' ' + pick(['uwu', 'owo', '>w<', 'uwu~']);
    case 'leet': return text.replace(/[aeiost]/gi, c => ({ a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' })[c.toLowerCase()]);
    case 'caps': return text.toUpperCase() + '!'.repeat(2 + Math.floor(Math.random() * 4)) + '1';
    case 'reverse': return Array.from(text).reverse().join('');
    case 'bilbao': return text + ', ' + pick(['ostia', 'pues', 'aiba', 'ondo', 'txo', 'ostia pues']);
    default: return text;
  }
}
const EFFECT_CLASS = { rainbow: 'rainbow-text', blink: 'fx-blink', fire: 'fx-fire', ice: 'fx-ice', gold: 'fx-gold', flip: 'fx-flip', mirror: 'fx-mirror', spoiler: 'fx-spoiler' };

const URL_RE = /https?:\/\/[^\s<>"']+/g;
const IMG_HOSTS = ['pbs.twimg.com', 'i.imgur.com', 'i.redd.it', 'media.tenor.com', 'i.ytimg.com', 'static.klipy.com'];
function isImageUrl(url) {
  try {
    const u = new URL(url);
    return /\.(jpe?g|png|gif|webp)$/i.test(u.pathname) || IMG_HOSTS.includes(u.hostname);
  } catch (e) { return false; }
}
function richText(text) {
  return String(text).split(URL_RE).reduce((out, part, i, parts) => {
    out += replaceEmoticons(escapeHtml(part));
    const url = (text.match(URL_RE) || [])[i];
    if (url) out += isImageUrl(url) ? `<img class="chat-img" src="${escapeHtml(url)}" alt="">` : `<a class="chat-link" href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(url)}</a>`;
    return out;
  }, '');
}

const REVEAL_FLIP_HOLD_MS = 1300;
const REVEAL_FLIP_MS = 600;
const PROGRESS_SEGMENT_COUNT = 20;
const MAX_MESSAGES = 100;
const COVER_SIZE = 64;
const COVER_CHUNKS = 8;
const COVER_FILL_MS = 13000;
const COVER_CLEAR_MS = 20000;
const COVER_STEP_MS = 500;
const COVER_REORDER_MS = 1100;

function shuffled(count, seed) {
  let a = seed >>> 0;
  const random = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

function formatDate(date) {
  if (!date) return '';
  const [y, m, d] = date.split('-').map(Number);
  if (!m) return String(y);
  const opts = d ? { day: 'numeric', month: 'long', year: 'numeric' } : { month: 'long', year: 'numeric' };
  return new Date(Date.UTC(y, m - 1, d || 1)).toLocaleDateString('es-ES', { ...opts, timeZone: 'UTC' });
}

class VGMChat {
  constructor() {
    this.container = null;

    this.emit = null;

    this.playSound = null;

    this.currentUser = null;

    this.fontSettings = {
      size: 13,
      color: '#000000',
      nameColor: '#0000ff',
      effect: 'none'
    };

    this._progressSegments = null;

    this._fileNameElement = null;

    this._correctGame = null;

    this._correctSong = null;
  }

  init({ container, emit, playSound }) {
    this.container = container;
    this.emit = emit;
    this.playSound = playSound;
    this._nearBottom = true;
    this._unread = 0;
    this._pill = document.getElementById('new-msgs');
    container.addEventListener('scroll', () => {
      this._nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 40;
      if (this._nearBottom && this._unread) { this._unread = 0; this._pill.style.display = 'none'; }
    });
    this._pill.addEventListener('click', () => { container.scrollTop = container.scrollHeight; });
    const startBtn = document.querySelector('#start-bar button');
    startBtn.addEventListener('click', () => {
      startBtn.disabled = true;
      startBtn.textContent = 'Iniciando...';
      if (this.emit) this.emit('startRound');
    });
  }

  hideStartButton() {
    document.getElementById('start-bar').style.display = 'none';
  }

  scroll() {
    const down = () => { this.container.scrollTop = this.container.scrollHeight; };
    down();
    requestAnimationFrame(down);
    setTimeout(down, 200);
  }

  setCurrentUser(user) {
    this.currentUser = user;
  }

  setFontSettings(settings) {
    Object.assign(this.fontSettings, settings);
  }

  setCorrectAnswer(game, song) {
    this._correctGame = game;
    this._correctSong = song;
  }

  addMessage(message, className = '') {
    const p = document.createElement('p');
    p.className = className;
    p.textContent = message;
    this.append(p);
  }

  setBackwards(on) {
    this._backwards = on;
    if (on) this._flag = true;
  }

  append(el) {
    if (this._backwards) el.classList.add('backwards');
    const pinned = this._pinned && this._pinned.parentNode === this.container ? this._pinned : null;
    this.container.insertBefore(el, pinned);
    this._trimMessages();
    this.scroll();
  }

  pin(el) {
    this._pinned = null;
    this.append(el);
    this._pinned = el;
  }

  release() {
    this._pinned = null;
  }

  addMsnMessage(sender, message, isSystem = false, options = {}) {
    this.append(this.buildMessage(sender, message, isSystem, options));
  }

  buildMessage(sender, message, isSystem = false, options = {}) {
    const div = document.createElement('div');
    div.className = 'chat-msg';

    const processMessage = (msg) => richText(msg);

    if (isSystem) {
      div.innerHTML = `<span class="msg-system">${processMessage(message)}</span>`;
    } else if (options.isBold) {
      div.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body"><span class="msg-sender sqrrr-msg">${escapeHtml(sender)} dice:</span><br><span class="msg-text">${message}</span></div>`;
    } else if (options.isRainbow) {
      div.innerHTML = `<img class="msg-avatar" src="profiles/default.svg" alt=""><div class="msg-body"><span class="msg-sender">${escapeHtml(sender)} dice:</span><br><span class="msg-text rainbow-text">${processMessage(message)}</span></div>`;
    } else {
      const fs = options.senderFontSettings || { size: 13, color: '#000000', nameColor: '#0000ff', effect: 'none' };
      const font = fs.font || 'normal';
      const onFire = (options.streak || 0) >= 3;
      const classes = ['msg-text', font !== 'normal' ? `font-${font}` : '', onFire ? 'on-fire' : ''];
      const effect = fs.effect || 'none';
      let inner;
      if (options.ink) inner = `<img class="ink-msg" src="${options.ink}" alt="">`;
      else if (options.img) inner = `<img class="chat-img" src="${escapeHtml(options.img)}" alt="">`;
      else if (effect === 'wave') { inner = createWaveText(message); classes.push('wave-text'); }
      else if (effect === 'quake') { inner = letterSpans(message, 'fx-letter', () => `-${(Math.random() * 0.15).toFixed(2)}s`); classes.push('fx-quake'); }
      else if (effect === 'type') { inner = letterSpans(message, 'fx-letter', i => `${(i * 0.04).toFixed(2)}s`); classes.push('fx-type'); }
      else if (effect === 'marquee') { inner = `<span>${processMessage(message)}</span>`; classes.push('fx-marquee'); }
      else { inner = processMessage(message); if (EFFECT_CLASS[effect]) classes.push(EFFECT_CLASS[effect]); }
      const style = `font-size: ${fs.size}px; color: ${fs.color};`;
      const nameStyle = `color: ${fs.nameColor};`;
      div.innerHTML = `<img class="msg-avatar" src="${escapeHtml(sender === 'SQRRR' ? 'jovani.png' : options.profilePicture || 'profiles/default.svg')}" alt=""><div class="msg-body">${options.bet ? '<span class="bet-chip"></span>' : ''}<span class="msg-sender${onFire ? ' fire-name' : ''}" style="${nameStyle}">${escapeHtml(sender)} dice:</span><br><span class="${classes.filter(Boolean).join(' ')}" style="${style}">${inner}</span></div>`;
    }

    if (options.id) {
      div.dataset.msg = options.id;
      if (options.mine) div.insertAdjacentHTML('beforeend', '<button class="msg-del" title="Borrar mensaje">&#x1F5D1;</button>');
    }

    for (const i of div.querySelectorAll('img.chat-img')) {
      i.addEventListener('error', () => {
        const a = document.createElement('a');
        a.className = 'chat-link';
        a.href = i.src;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = i.src;
        i.replaceWith(a);
      }, { once: true });
    }
    for (const img of div.querySelectorAll('img')) if (!img.complete) img.addEventListener('load', () => this.scroll(), { once: true });
    return div;
  }

  addStartButton() {
    const bar = document.getElementById('start-bar');
    const btn = bar.querySelector('button');
    btn.disabled = false;
    btn.textContent = 'Empezar VGM';
    bar.style.display = '';
  }

  addFileTransfer(initialProgress = 0, { recordTime = null, duration = 0, coverThumb = null, startedAt = Date.now(), seed = 0, backwards = false } = {}) {
    const randomSize = Math.floor(Math.random() * 500) + 100;

    const segmentsHtml = Array(PROGRESS_SEGMENT_COUNT).fill(0).map(() =>
      '<div class="msn-file-progress-segment"></div>'
    ).join('');

    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body">
      <span class="msg-sender sqrrr-msg">SQRRR dice:</span><br>
      <span class="msg-text">- envía:</span>
      <div class="msn-file-transfer${backwards ? ' reversed' : ''}">
        ${backwards ? '<b class="msn-file-flag">AL REVÉS</b>' : ''}
        <div class="msn-file-cover"><canvas width="${COVER_SIZE}" height="${COVER_SIZE}" hidden></canvas></div>
        <div class="msn-file-info">
          <div class="msn-file-name">???.mp3 (${randomSize} KB)</div>
          <div class="msn-file-track">
            <div class="msn-file-progress">
              ${segmentsHtml}
            </div>
            <div class="msn-file-record" hidden><b>RÉCORD</b></div>
          </div>
          <div class="msn-file-meta" hidden></div>
          <div class="msn-file-actions" hidden></div>
        </div>
      </div>
    </div>`;
    this.pin(div);

    this._progressSegments = div.querySelectorAll('.msn-file-progress-segment');
    this._fileNameElement = div.querySelector('.msn-file-name');
    this._transfer = div;
    this._cover = null;
    this._startedAt = startedAt;
    this._seed = seed;
    this._recordTime = recordTime;
    this._duration = duration;
    this._reversed = backwards;

    this._placeRecord();
    if (coverThumb) this.setCover(coverThumb);
    this.updateProgress(initialProgress);
  }

  updateProgress(percent) {
    if (!this._progressSegments) return;
    const filledCount = Math.min(PROGRESS_SEGMENT_COUNT, Math.round((percent / 100) * PROGRESS_SEGMENT_COUNT));
    this._progressSegments.forEach((segment, index) => {
      segment.classList.toggle('filled', index < filledCount);
    });
    this._drawCover();
  }

  setCover(thumb) {
    if (!this._transfer) return;
    const gray = Uint8Array.from(atob(thumb), ch => ch.charCodeAt(0));
    if (gray.length !== COVER_SIZE * COVER_SIZE) return;
    const image = new ImageData(COVER_SIZE, COVER_SIZE);
    gray.forEach((v, i) => image.data.set([v, v, v, 255], i * 4));
    const base = document.createElement('canvas');
    base.width = base.height = COVER_SIZE;
    base.getContext('2d').putImageData(image, 0, 0);
    const count = COVER_CHUNKS * COVER_CHUNKS;
    const mips = [1, 2, 4, 8].map(detail => {
      const mip = document.createElement('canvas');
      mip.width = mip.height = COVER_CHUNKS * detail;
      const ctx = mip.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(base, 0, 0, mip.width, mip.height);
      return mip;
    });
    const fillAt = [];
    const clearAt = [];
    shuffled(count, this._seed).forEach((chunk, turn) => { fillAt[chunk] = (turn + 1) / count * COVER_FILL_MS; });
    shuffled(count, this._seed + 1).forEach((chunk, turn) => { clearAt[chunk] = COVER_FILL_MS + turn / count * (COVER_CLEAR_MS - COVER_FILL_MS - COVER_STEP_MS * 3); });
    this._cover = { mips, fillAt, clearAt, order: null, reorderAt: 0 };
    this._drawCover();
  }

  _drawCover() {
    const canvas = this._transfer && this._transfer.querySelector('.msn-file-cover canvas');
    if (!canvas || !this._cover) return;
    const { mips, fillAt, clearAt, order, reorderAt } = this._cover;
    const elapsed = Date.now() - this._startedAt;
    const moved = order ? Math.min(1, (Date.now() - reorderAt) / COVER_REORDER_MS) : 0;
    const glide = moved * moved * (3 - 2 * moved);
    const side = COVER_SIZE / COVER_CHUNKS;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, COVER_SIZE, COVER_SIZE);
    for (let chunk = 0; chunk < fillAt.length; chunk++) {
      if (!order && elapsed < fillAt[chunk]) continue;
      const step = order ? 3 : Math.min(3, Math.max(0, Math.floor((elapsed - clearAt[chunk]) / COVER_STEP_MS)));
      const detail = 1 << step;
      const x = chunk % COVER_CHUNKS;
      const y = Math.floor(chunk / COVER_CHUNKS);
      const toX = order ? x + (order[chunk] % COVER_CHUNKS - x) * glide : x;
      const toY = order ? y + (Math.floor(order[chunk] / COVER_CHUNKS) - y) * glide : y;
      ctx.drawImage(mips[step], x * detail, y * detail, detail, detail, toX * side, toY * side, side, side);
    }
    canvas.hidden = false;
  }

  setRecord(time) {
    this._recordTime = time;
    this._placeRecord();
  }

  setDuration(duration) {
    this._duration = duration;
    this._placeRecord();
  }

  _placeRecord() {
    const mark = this._transfer && this._transfer.querySelector('.msn-file-record');
    if (!mark) return;
    const at = this._recordTime && this._duration ? this._recordTime * 1000 / this._duration : 2;
    const place = this._reversed ? 1 - at : at;
    mark.hidden = at > 1;
    mark.style.left = `${place * 100}%`;
    mark.style.setProperty('--at', place * 100);
    mark.title = this._recordTime ? `Récord: ${this._recordTime.toFixed(2)} s` : '';
  }

  reveal({ title, lines = [], actions = '', cover, order, info } = {}) {
    const flipped = !!this._flag;
    this.addFileTransfer(100, { backwards: flipped });
    this._flag = false;
    const box = this._transfer.querySelector('.msn-file-transfer');
    box.classList.add('revealed');
    if (flipped) {
      this._transfer.classList.add('backwards');
      setTimeout(() => {
        box.classList.add('flipping');
        setTimeout(() => { for (const el of this.container.querySelectorAll('.backwards')) el.classList.remove('backwards'); }, REVEAL_FLIP_MS / 2);
        setTimeout(() => box.classList.remove('flipping'), REVEAL_FLIP_MS);
      }, REVEAL_FLIP_HOLD_MS);
    }
    this._fileNameElement.innerHTML = title;
    const buttons = this._transfer.querySelector('.msn-file-actions');
    buttons.innerHTML = actions;
    buttons.hidden = !actions;
    const frame = this._transfer.querySelector('.msn-file-cover');
    const puzzle = this._cover;
    const img = document.createElement('img');
    img.className = 'reveal-cover';
    img.alt = '';
    let loaded = false;
    let solved = !(puzzle && Array.isArray(order) && order.length === puzzle.fillAt.length);
    const show = () => { if (loaded && solved) frame.appendChild(img); };
    if (cover) {
      img.addEventListener('load', () => { loaded = true; show(); }, { once: true });
      img.src = cover;
    }
    if (!solved) {
      puzzle.order = order;
      puzzle.reorderAt = Date.now();
      const tick = () => {
        if (this._cover !== puzzle) return;
        this._drawCover();
        if (Date.now() - puzzle.reorderAt < COVER_REORDER_MS + 350) return requestAnimationFrame(tick);
        solved = true;
        show();
      };
      requestAnimationFrame(tick);
    }
    const { date, composers = [], platforms = [] } = info || {};
    const fact = (label, value) => value ? `<span><b>${label}:</b> ${escapeHtml(value)}</span>` : '';
    const facts = [
      fact('Lanzamiento', formatDate(date)) + fact(composers.length > 1 ? 'Compositores' : 'Compositor', composers.join(', ')),
      fact(platforms.length > 1 ? 'Plataformas' : 'Plataforma', platforms.join(', '))
    ].filter(Boolean);
    const meta = this._transfer.querySelector('.msn-file-meta');
    meta.innerHTML = [...lines.map(line => `<div>${line}</div>`), ...facts.map(line => `<div class="msn-file-fact">${line}</div>`)].join('');
    meta.hidden = !meta.children.length;
    for (const line of meta.querySelectorAll('.msn-file-fact')) line.title = line.textContent;
    this.scroll();
  }

  addCorrectGuess(playerName, timeInSeconds, isGame, sonicType = null) {
    const message = `${playerName} ha adivinado ${isGame ? 'el juego' : 'la canción'} en ${timeInSeconds.toFixed(2)} segundos`;

    const div = document.createElement('div');
    div.className = 'chat-msg';

    if (sonicType === 'ultra' || sonicType === 'super') {
      div.innerHTML = `<span class="rainbow-horizontal${sonicType === 'ultra' ? ' ultra-msg' : ''}">${escapeHtml(message)}</span>`;
    } else {
      div.innerHTML = `<span class="correct-guess-msg">${escapeHtml(message)}</span>`;
    }

    this.append(div);
  }

  addSonicBonus(playerName, sonicType, sonicStep) {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    const bonusText = sonicType === 'ultra' ? 'ULTRA SONICO +3 puntos' : 'SUPER SONICO +2 puntos';
    div.innerHTML = `<span class="rainbow-horizontal sonic-bonus">${bonusText}</span>`;
    this.append(div);

    if (this.playSound) this.playSound(`supersonic${sonicStep || 1}`, { volume: 0.8 });
  }

  clear() {
    if (this.container) {
      this.container.innerHTML = '';
      this._nearBottom = true;
      this._unread = 0;
      if (this._pill) this._pill.style.display = 'none';
    }
    this._progressSegments = null;
    this._fileNameElement = null;
    this._transfer = null;
    this._pinned = null;
    this._correctGame = null;
    this._correctSong = null;
  }

  removeMessage(id) {
    for (const el of this.container.querySelectorAll('.chat-msg[data-msg]')) {
      if (el.dataset.msg === id) el.remove();
    }
  }

  _trimMessages() {
    if (!this.container) return;

    while (this.container.children.length > MAX_MESSAGES) {
      this.container.removeChild(this.container.firstChild);
    }
  }
}

export const vgmChat = new VGMChat();

export { replaceEmoticons, createWaveText, emoticonMap, mangle };
