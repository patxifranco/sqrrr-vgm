const SEAT_W = 220, SEAT_H = 268;
const ROW_X = 60, ROW_W = 1800, ROW_Y = 452, GAP = 28;
const LETTERS = 18;
const SHRINK = 500;
const REFUSED = 1600;

const stage = document.getElementById('vgm-stage');
const chat = document.getElementById('guess-input');
let round = null;
let player = null;
let me = null;

const busy = () => !!document.activeElement?.closest('.va-mini');
const seat = username => round && round.seats.find(one => one.username === username);

function headline() {
  const { view, banner } = round;
  const spy = view.role === 'impostor';
  const who = view.result && seat(view.result.who);
  const [title, note] = view.phase === 'done' ? [view.result.who === me ? 'El impostor eras tú' : `El impostor era ${who ? who.name : '?'}`, view.result.caught ? 'Pillado' : 'Se ha escapado']
    : view.phase === 'vote' ? ['¿Quién es el impostor?', view.role === 'watch' ? 'Están votando' : 'Haz clic en un jugador para votar']
    : spy ? ['Eres el impostor', 'No oyes la canción. Escribe una palabra y disimula']
    : ['Describe el juego con una palabra', view.secret ? 'Uno de vosotros oye otra canción' : 'Uno de vosotros no oye la canción'];
  banner.classList.toggle('spy', spy);
  banner.querySelector('b').textContent = title;
  banner.querySelector('span').textContent = note;
}

function label() {
  const { view } = round;
  const result = view.result;
  for (const one of round.seats) {
    const word = view.words ? view.words[one.username] || '' : '';
    const done = view.phase === 'words' ? view.ready.includes(one.username) : view.phase === 'vote' && view.voted.includes(one.username);
    const spy = !!result && result.who === one.username;
    const paid = result ? result.points[one.username] || 0 : 0;
    one.say.textContent = word || '...';
    one.say.style.fontSize = `${word.length > 13 ? 17 : word.length > 9 ? 22 : 28}px`;
    one.box.classList.toggle('said', !!view.words);
    one.box.classList.toggle('mute', !word);
    one.box.classList.toggle('got', done);
    one.box.classList.toggle('pick', view.phase === 'vote' && view.role !== 'watch' && one.username !== me);
    one.box.classList.toggle('chosen', view.phase === 'vote' && view.vote === one.username);
    one.box.classList.toggle('spy', spy);
    one.box.classList.toggle('paid', !spy && paid > 0);
    one.tip.textContent = result ? `${spy ? 'Impostor' : ''}${paid ? ` +${paid}` : ''}`.trim() : view.phase === 'words' ? (done ? 'Lista' : 'Pensando...') : done ? 'Ha votado' : '';
    one.votes.textContent = '';
    for (const [voter, target] of Object.entries(result ? result.votes : {})) {
      const from = seat(voter);
      if (target !== one.username || !from) continue;
      const face = document.createElement('img');
      face.src = from.avatar;
      face.title = from.name;
      face.draggable = false;
      one.votes.appendChild(face);
    }
  }
}

function desk() {
  const { view } = round;
  const show = view.phase === 'words' && view.role !== 'watch';
  if (!show) {
    if (!round.desk) return;
    const gone = round.desk;
    round.desk = null;
    gone.classList.add('gone');
    setTimeout(() => gone.remove(), SHRINK);
    if (!busy()) chat.focus();
    return;
  }
  if (!round.desk) {
    round.desk = document.createElement('form');
    round.desk.className = 'imp-desk';
    round.desk.innerHTML = `<label>Escribe tu palabra</label><div><input type="text" maxlength="${LETTERS}" autocomplete="off" spellcheck="false"><button type="submit">Enviar</button></div><b></b><small></small>`;
    const field = round.desk.querySelector('input');
    field.addEventListener('input', () => { field.value = field.value.replace(/\s+/g, ''); });
    round.desk.addEventListener('submit', (e) => {
      e.preventDefault();
      if (field.value && vgmImpostor.send) vgmImpostor.send('impostorWord', field.value);
    });
    stage.appendChild(round.desk);
    if (!view.word && !busy()) field.focus();
  }
  const sent = !!view.word;
  if (sent && !round.desk.classList.contains('sent') && !busy()) chat.focus();
  round.desk.classList.toggle('sent', sent);
  if (sent) round.desk.classList.remove('no');
  round.desk.querySelector('label').textContent = sent ? 'Tu palabra' : 'Escribe tu palabra';
  round.desk.querySelector('b').textContent = view.word;
  round.desk.querySelector('small').textContent = sent ? 'Esperando al resto' : 'No uses nombres de personajes';
}

function quiet() {
  player.pause();
  player.muted = true;
}

function show() {
  headline();
  label();
  desk();
  if (round.view.phase !== 'words') quiet();
}

function build(view) {
  const count = view.order.length;
  const scale = Math.min(1, (ROW_W - GAP * (count - 1)) / count / SEAT_W);
  const step = SEAT_W * scale + GAP;
  const first = ROW_X + (ROW_W - count * step + GAP) / 2 + SEAT_W * scale / 2;
  const banner = document.createElement('div');
  banner.className = 'imp-banner';
  banner.innerHTML = '<img src="wmp/impostor.svg" alt="" draggable="false"><div><b></b><span></span></div>';
  stage.appendChild(banner);
  round = { view, banner, desk: null, seats: [] };
  view.order.forEach((one, i) => {
    const box = document.createElement('div');
    box.className = one.username === me ? 'bomb-seat imp-seat mine' : 'bomb-seat imp-seat';
    box.innerHTML = '<em class="imp-say"></em><i class="seat-art"><img alt="" draggable="false"></i><b></b><span></span><div class="imp-votes"></div>';
    const avatar = one.avatar || 'profiles/default.svg';
    box.querySelector('.seat-art img').src = avatar;
    box.querySelector('b').textContent = one.name;
    box.style.left = `${first + i * step - SEAT_W / 2}px`;
    box.style.top = `${ROW_Y - SEAT_H / 2}px`;
    box.style.scale = scale;
    box.addEventListener('click', () => {
      if (!round || round.view.phase !== 'vote' || !box.classList.contains('pick') || !vgmImpostor.send) return;
      round.view.vote = one.username;
      vgmImpostor.send('impostorVote', one.username);
      label();
    });
    stage.appendChild(box);
    round.seats.push({ username: one.username, name: one.name, avatar, box, say: box.querySelector('.imp-say'), tip: box.querySelector('span'), votes: box.querySelector('.imp-votes') });
  });
}

export const vgmImpostor = {
  send: null,
  start(view, audio, username) {
    this.stop();
    if (!view) return;
    player = audio;
    me = username;
    build(view);
    show();
  },
  ready({ username }) {
    if (!round || round.view.ready.includes(username)) return;
    round.view.ready.push(username);
    if (username === me && round.desk) round.view.word = round.desk.querySelector('input').value;
    show();
  },
  refuse() {
    if (!round || !round.desk) return;
    const live = round.desk;
    live.classList.add('no');
    live.querySelector('small').textContent = 'No vale el nombre del juego';
    live.querySelector('input').select();
    setTimeout(() => {
      live.classList.remove('no');
      if (round && round.desk === live) desk();
    }, REFUSED);
  },
  words({ words }) {
    if (!round) return;
    Object.assign(round.view, { phase: 'vote', words, voted: [], vote: null });
    show();
  },
  voted({ username }) {
    if (!round || round.view.voted.includes(username)) return;
    round.view.voted.push(username);
    label();
  },
  result(result) {
    if (!round) return;
    Object.assign(round.view, { phase: 'done', result });
    show();
  },
  stop() {
    if (!round) return;
    player.muted = false;
    for (const gone of [round.banner, round.desk, ...round.seats.map(one => one.box)]) {
      if (!gone) continue;
      gone.classList.add('gone');
      setTimeout(() => gone.remove(), SHRINK);
    }
    round = null;
  }
};
