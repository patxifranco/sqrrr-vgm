const { createVGMPlayer } = require('../utils');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UPLOADS = path.join(__dirname, '..', '..', 'public', 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });
for (const f of fs.readdirSync(UPLOADS)) {
  const p = path.join(UPLOADS, f);
  if (Date.now() - fs.statSync(p).mtimeMs > 30 * 24 * 3600e3) fs.unlinkSync(p);
}

let _io = null;
const VGM_ROOM = 'VGM';

const savedPlayerScores = new Map();
const EFFECTS = new Set(['none', 'wave', 'rainbow', 'quake', 'type', 'blink', 'marquee', 'fire', 'ice', 'gold', 'flip', 'mirror', 'spoiler']);
const FONTS = new Set(['normal', 'comic', 'papyrus', 'impact']);
const MODES = new Set(['normal', 'uwu', 'leet', 'caps', 'reverse', 'bilbao']);
const TIERS = ['S', 'A', 'B', 'C', 'D', 'F'];
const TIER_COLORS = { S: '#ff7f7f', A: '#ffbf7f', B: '#ffdf7f', C: '#ffff7f', D: '#bfff7f', F: '#7fff7f' };
const escapeHtml = text => String(text).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const nameHtml = name => `<b style="color:${COLORS[name] || '#000'}">${escapeHtml(name)}</b>`;
const SYS_FONT = { size: 13, color: '#666666', nameColor: '#0000ff', effect: 'none' };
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

const sent = new Map();
function chatPayload(player, message, extra = {}) {
  const fs = player.fontSettings || {};
  const id = crypto.randomBytes(6).toString('hex');
  sent.set(id, { by: player.username, file: /^\/uploads\/[a-f0-9]+\.jpg$/.test(extra.img || '') ? path.basename(extra.img) : null });
  if (sent.size > 500) sent.delete(sent.keys().next().value);
  return { id, sender: player.name, message: mangle(message, fs.mode), profilePicture: player.profilePicture, fontSettings: fs, streak: player.streak || 0, bet: (player.bet || 0) > 0, ...extra };
}
const SCORE_EXPIRY_MS = 12 * 60 * 60 * 1000;

function init(io) {
  _io = io;

  setInterval(() => {
    const now = Date.now();
    let cleaned = 0;
    for (const [username, data] of savedPlayerScores) {
      if (now - data.savedAt >= SCORE_EXPIRY_MS) {
        savedPlayerScores.delete(username);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      console.log(`[VGM] Cleaned up ${cleaned} expired saved scores`);
    }
  }, 60 * 60 * 1000);
}

function normalizeText(text) {
  return text
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ');
}

function levenshteinDistance(str1, str2) {
  const m = str1.length;
  const n = str2.length;
  const dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

function calculateSimilarity(str1, str2) {
  const distance = levenshteinDistance(str1, str2);
  const maxLen = Math.max(str1.length, str2.length);
  if (maxLen === 0) return 100;
  return Math.round((1 - distance / maxLen) * 100);
}

const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10', xi: '11', xii: '12', xiii: '13', xiv: '14', xv: '15', xvi: '16' };
function checkGuess(guess, correctAnswer) {
  const letters = text => normalizeText(text).split(' ').map(w => ROMAN[w] || w).join('');
  return letters(guess) === letters(correctAnswer);
}

function closeHint(guess, answer) {
  const fold = ch => ch.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const target = [...answer].map((ch, i) => ({ i, k: fold(ch) })).filter(c => /^[a-z0-9]$/.test(c.k));
  const g = [...normalizeText(guess).replace(/ /g, '')];
  const n = target.length, m = g.length;
  const dp = Array.from({ length: n + 1 }, (_, i) => { const row = new Array(m + 1).fill(0); row[0] = i; return row; });
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (target[i - 1].k === g[j - 1] ? 0 : 1));
    }
  }
  const hit = new Set();
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (target[i - 1].k === g[j - 1] && dp[i][j] === dp[i - 1][j - 1]) { hit.add(target[i - 1].i); i--; j--; }
    else if (dp[i][j] === dp[i - 1][j - 1] + 1) { i--; j--; }
    else if (dp[i][j] === dp[i - 1][j] + 1) i--;
    else j--;
  }
  return [...answer].map((ch, idx) => /^[a-z0-9]$/.test(fold(ch)) && !hit.has(idx) ? '*' : ch).join('');
}

function slipCost(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i * 3, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) rows[0][j] = j * 3;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 3, rows[i][j - 1] + 3, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 3));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 2);
    }
  }
  return rows[a.length][b.length];
}

function nearlyRight(guess, answer) {
  const words = text => normalizeText(text).split(' ').map(w => ROMAN[w] || w);
  const said = words(guess), real = words(answer);
  const g = said.join(''), a = real.join('');
  if (g.includes('mairo') || g.replace(/\D/g, '') !== a.replace(/\D/g, '')) return false;
  const letters = a.replace(/\d/g, '').length;
  const limit = letters >= 9 ? 5 : letters >= 6 ? 3 : letters === 5 ? 2 : 0;
  const lacks = (list, other) => list.some((_, i) => list.filter((_, j) => j !== i).join('') === other);
  return limit > 0 && !lacks(real, g) && !lacks(said, a) && slipCost(g, a) <= limit;
}

let everySong = () => [];
function matchesSong(guess, song) {
  const names = one => [one.game, ...(one.aliases || [])];
  if (names(song).some(name => checkGuess(guess, name))) return true;
  return names(song).some(name => nearlyRight(guess, name)) && !everySong().some(other => names(other).some(name => checkGuess(guess, name)));
}

function getCloseGuessPercentage(guess, correctAnswer) {
  const normalizedGuess = normalizeText(guess);
  const normalizedCorrect = normalizeText(correctAnswer);

  if (normalizedGuess.length < 2) return 0;

  let bestPercentage = 0;

  const correctWords = normalizedCorrect.split(' ');
  const guessWords = normalizedGuess.split(' ');

  for (const guessWord of guessWords) {
    if (guessWord.length < 3) continue;
    for (const correctWord of correctWords) {
      if (correctWord.length < 3) continue;
      if (guessWord === correctWord) {
        bestPercentage = Math.max(bestPercentage, calculateSimilarity(normalizedGuess, normalizedCorrect));
      }
      if (correctWord.startsWith(guessWord) && guessWord.length >= 4) {
        bestPercentage = Math.max(bestPercentage, calculateSimilarity(normalizedGuess, normalizedCorrect));
      }
    }
  }

  if (normalizedCorrect.replace(/ /g, '').startsWith(normalizedGuess.replace(/ /g, ''))) {
    bestPercentage = Math.max(bestPercentage, calculateSimilarity(normalizedGuess, normalizedCorrect), 1);
  }

  if (guessWords.length > 0 && correctWords.length > guessWords.length) {
    const firstWordsMatch = guessWords.every((word, i) => word === correctWords[i]);
    if (firstWordsMatch && normalizedGuess.length >= 3) {
      bestPercentage = Math.max(bestPercentage, calculateSimilarity(normalizedGuess, normalizedCorrect));
    }
  }

  const distance = levenshteinDistance(normalizedGuess, normalizedCorrect);
  const threshold = Math.max(2, Math.floor(normalizedCorrect.length * 0.3));
  if (distance > 0 && distance <= threshold) {
    bestPercentage = Math.max(bestPercentage, calculateSimilarity(normalizedGuess, normalizedCorrect));
  }

  return bestPercentage;
}

function generateHint(gameName) {
  return gameName.trim().split(/\s+/).map(w => w[0].toUpperCase() + w.slice(1, 2) + '*'.repeat(Math.max(0, w.length - 2))).join(' ');
}

function createLobby(roomCode) {
  return {
    roomCode,
    players: {},
    currentSong: null,
    roundStartTime: null,
    roundDuration: 20000,
    audioDuration: null,
    roundActive: false,
    roundNumber: 0,
    roundTimeout: null,
    autoPlayActive: false,
    extendVotes: new Set(),
    isExtended: false,
    recentSongs: [],
    countdownMessageId: null
  };
}

const { COLORS, DEFAULT_COLOR, ytFirstVideo } = require('./tierlist');
const discord = require('../discord');
const { coverThumb, reverseClip } = require('./vgmadd');
const covers = require('../mccovers');
const SPECIAL_CHANCE = 0.2;
const SPECIAL_ROUNDS = ['backwards', 'minecraft', 'scratch', 'puzzle', 'bomb', 'secret', 'hoops', 'parejas'];
const SPECIAL_CROWD = { scratch: 2, bomb: 2, secret: 3 };
const SPEAKER_LISTEN = 15000;
const SPEAKER_ANSWER = 12000;
const SCRATCH_TIME = 30000;
const SCRATCH_POINTS = [[10000, 3], [20000, 2], [Infinity, 1]];
const PUZZLE_PIECES = 5;
const PUZZLE_PIECE = 2;
const PUZZLE_GAP = 1;
const PUZZLE_TIME = 60000;
const PUZZLE_HOLD = 1000;
const PUZZLE_POINTS = 3;
const PUZZLE_GRACE = 5000;
const PUZZLE_TURN = (PUZZLE_PIECES * PUZZLE_PIECE + PUZZLE_GAP) * 1000;
const BOMB_FUSE = [20000, 35000];
const BOMB_FLOOR = 4000;
const BOMB_FLOOR_STEP = 1000;
const BOMB_PASS = 1500;
const BOMB_BOOM = 3500;
const BOMB_END = 3000;
const BOMB_GRACE = 5000;
const BOMB_POINTS = 10;
const BOMB_BLASTS = 4;
const BOMB_SHOW = 120000;
const HOOPS_TIME = 90000;
const HOOPS_POINTS = 1;
const RASCA_CARDS = 3;
const RASCA_TIME = 15000;
const RASCA_HOLD = 5000;
const RASCA_POINTS = 3;
const PAREJAS_PAIRS = 3;
const PAREJAS_TIME = 60000;
const PAREJAS_HOLD = 4000;
const PAREJAS_POINTS = 1;
const IMPOSTOR_TIMES = { words: 45000, vote: 75000, done: 8000 };
const IMPOSTOR_CAUGHT = 3;
const IMPOSTOR_FREE = 5;
const IMPOSTOR_LETTERS = 18;
const IMPOSTOR_GRACE = 5000;
const IMPOSTOR_NEAR = 50;
const ROUND_INTRO = 4000;
const CLOCK_GRACE = 500;
const CLOCK_GRACE_SPEED = 0.2;
const roundClock = ms => Math.max(10, ms < CLOCK_GRACE ? ms * CLOCK_GRACE_SPEED : ms - CLOCK_GRACE * (1 - CLOCK_GRACE_SPEED));
const COVER_SIZE = 64, COVER_CHUNK = 8;
const gameInfo = require('../gameinfo');
const recordKey = (song, backwards) => `${song.game} - ${song.song}${backwards ? ' (al revés)' : ''}`;
const recordTime = (records, song, backwards) => ((song && records && records[recordKey(song, backwards)]) || {}).time ?? null;
async function sendCover(roomCode, lobby, song, saveSongs) {
  if (!song.cover) {
    const id = await ytFirstVideo(`${song.game} ${song.song} ost`).catch(() => null);
    if (id) {
      song.cover = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
      if (saveSongs) saveSongs();
    }
  }
  if (!song.cover || lobby.puzzle || lobby.bomb || lobby.impostor || lobby.hoops || lobby.rasca || lobby.parejas) return;
  const gray = await coverThumb(song.cover);
  if (!gray || lobby.currentSong !== song || !lobby.roundActive) return;
  const { thumb, order } = scramble(gray);
  lobby.coverThumb = thumb;
  lobby.coverOrder = order;
  _io.to(roomCode).emit('roundCover', { thumb });
}
function scramble(gray) {
  const side = COVER_SIZE / COVER_CHUNK;
  const order = Array.from({ length: side * side }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const out = Buffer.alloc(gray.length);
  order.forEach((from, to) => {
    for (let row = 0; row < COVER_CHUNK; row++) {
      const start = (Math.floor(from / side) * COVER_CHUNK + row) * COVER_SIZE + (from % side) * COVER_CHUNK;
      gray.copy(out, (Math.floor(to / side) * COVER_CHUNK + row) * COVER_SIZE + (to % side) * COVER_CHUNK, start, start + COVER_CHUNK);
    }
  });
  return { thumb: out.toString('base64'), order };
}
function getPlayerList(lobbies, roomCode) {
  const lobby = lobbies[roomCode];
  if (!lobby) return [];

  return Object.entries(lobby.players).map(([id, player]) => ({
    id,
    name: player.name,
    username: player.username,
    profilePicture: player.profilePicture,
    score: player.score,
    hintPoints: player.hintPoints,
    guessedGame: player.guessedGame,
    streak: player.streak,
    afk: !!player.afk,
    away: !!player.away,
    color: COLORS[player.username] || DEFAULT_COLOR
  }));
}

function endRound(roomCode, context) {
  const { lobbies, users, updateUserStats, saveSongs } = context;
  const lobby = lobbies[roomCode];
  if (!lobby) return;
  const everyone = Object.values(lobby.players).filter(p => !p.away);
  const heard = (lobby.puzzle ? lobby.puzzle.boards.map(board => board.song) : lobby.bomb || lobby.impostor || lobby.hoops || lobby.rasca || lobby.parejas ? [] : [lobby.currentSong]).filter(Boolean);
  for (const played of heard) {
    played.plays = (played.plays || 0) + 1;
    played.attempts = (played.attempts || 0) + everyone.length;
    for (const p of everyone) {
      if ((p.got || []).includes(played.id)) {
        played.hits = (played.hits || 0) + 1;
        played.timeSum = (played.timeSum || 0) + (p.guessTime || 0);
      }
    }
  }
  if (saveSongs) saveSongs();

  lobby.roundActive = false;

  Object.entries(lobby.players).forEach(([socketId, player]) => {
    const idle = sitsOut(lobby, player) || (!!lobby.scratch && lobby.scratch.left && !player.guessedGame);
    if (player.bet && !idle) {
      _io.to(roomCode).emit('sqrrrMessage', { message: `${player.name} ha perdido ${player.bet} $qr en el gamba`, isBold: true });
      player.bet = 0;
      _io.to(socketId).emit('betInfo', { coins: (users[player.username] || {}).coins ?? 0, bet: 0 });
    }
    let pointsEarned = player.roundPoints || 0;
    if (player.gotSuperSonic) pointsEarned++;
    if (lobby.speaker && lobby.follower === player) pointsEarned++;

    if (player.guessedGame) {
      player.streak++;

      if (player.streak > 0 && player.streak % 5 === 0) {
        player.score += 5;
        pointsEarned += 5;

        _io.to(roomCode).emit('sqrrrMessage', {
          message: `${player.name} racha de ${player.streak}! +5 puntos!`,
          isBold: false
        });
      }
    } else if (!idle) {
      player.streak = 0;
    }

    if (!idle && player.username && users[player.username]) {
      updateUserStats(
        player.username,
        (heard.find(played => played.id === (player.got || [])[0]) || songOf(lobby, player)).game,
        player.guessedGame,
        player.gotSuperSonic,
        player.usedHintThisRound,
        pointsEarned
      );
    }

    if (player.guessedGame) {
      player.hintPoints += 2;
    } else {
      player.hintPoints += 1;
    }
    if (player.hintPoints > 4) {
      player.hintPoints = 4;
    }
  });

  const players = getPlayerList(lobbies, roomCode);
  Object.entries(lobby.players).forEach(([socketId, player]) => {
    const song = songOf(lobby, player);
    _io.to(socketId).emit('roundEnd', { correctGame: song.game, correctSong: song.song, players, serverTime: Date.now() });
  });

  if (Object.keys(lobby.players).length === 0) {
    lobby.autoPlayActive = false;
    return;
  }

  if (lobby.autoPlayActive) {
    startAutoPlayCountdown(roomCode, context);
  }
}

function runCountdown(roomCode, context, from) {
  const { lobbies } = context;
  const lobby = lobbies[roomCode];
  if (!lobby || !lobby.autoPlayActive || lobby.paused) return;
  if (Object.keys(lobby.players).length === 0) {
    lobby.autoPlayActive = false;
    return;
  }
  const token = lobby.countdownToken = (lobby.countdownToken || 0) + 1;
  const id = `countdown-${Date.now()}`;
  lobby.countdownMessageId = id;
  const tick = n => {
    if (lobbies[roomCode] !== lobby || lobby.countdownToken !== token || !lobby.autoPlayActive || lobby.paused || Object.keys(lobby.players).length === 0) return;
    if (n === 0) return startNextRound(roomCode, context);
    _io.to(roomCode).emit('sqrrrCountdown', { id, seconds: n, total: from });
    setTimeout(() => tick(n - 1), 1000);
  };
  tick(from);
}

function minigameTally(lobby, due = false) {
  const votes = [...(lobby.minigameVotes || [])].filter(id => lobby.players[id] && !lobby.players[id].afk).length;
  return { votes, needed: Math.floor(Object.values(lobby.players).filter(p => !p.afk).length / 2) + 1, due };
}

function minigameCount(roomCode, lobby, voter) {
  const tally = minigameTally(lobby);
  if (!lobby.minigameDue && tally.votes > 0 && tally.votes >= tally.needed) {
    lobby.minigameDue = true;
    lobby.minigameVotes = new Set();
    _io.to(roomCode).emit('sqrrrMessage', { message: 'Minijuego votado. Sale en la siguiente ronda', isBold: true });
  } else if (voter) {
    _io.to(roomCode).emit('sqrrrMessage', { message: `${nameHtml(voter.name)} ha votado minijuego. Votos: ${tally.votes}/${tally.needed}`, isBold: true });
  }
  _io.to(roomCode).emit('minigameVotes', minigameTally(lobby, !!lobby.minigameDue));
}

function nextKind(lobby, crowd) {
  const kinds = SPECIAL_ROUNDS.filter(name => crowd >= (SPECIAL_CROWD[name] || 1));
  const played = lobby.playedKinds || [];
  const fresh = kinds.filter(name => !played.includes(name));
  const rest = kinds.filter(name => name !== played[played.length - 1]);
  const pool = fresh.length ? fresh : rest.length ? rest : kinds;
  const kind = pool[Math.floor(Math.random() * pool.length)];
  lobby.playedKinds = fresh.length ? [...played, kind] : [kind];
  return kind;
}

function queueNext(roomCode, context, from, wait = 0) {
  const { lobbies, getRandomSong } = context;
  const lobby = lobbies[roomCode];
  if (!lobby || !lobby.autoPlayActive || lobby.paused) return;
  const active = Object.values(lobby.players).filter(p => !p.afk);
  const crowd = new Set(active.map(p => p.username)).size;
  let kind = crowd && (lobby.minigameDue || Math.random() < SPECIAL_CHANCE) ? nextKind(lobby, crowd) : null;
  let song = kind === 'minecraft' ? getRandomSong(lobby.recentSongs, s => s.minecraft) : null;
  if (!song) {
    if (kind === 'minecraft') kind = null;
    song = getRandomSong(lobby.recentSongs);
  }
  const others = active.filter(p => p.username && p.username !== lobby.lastDj);
  const dj = kind === 'scratch' ? others[Math.floor(Math.random() * others.length)] || active.find(p => p.username) : null;
  if (kind === 'scratch' && !dj) kind = null;
  lobby.upNext = song ? { song, reversed: null } : null;
  if (!song || !kind) return runCountdown(roomCode, context, from);
  const token = lobby.countdownToken = (lobby.countdownToken || 0) + 1;
  const live = () => lobbies[roomCode] === lobby && lobby.countdownToken === token;
  const load = () => { if (live()) runCountdown(roomCode, context, from); };
  const ready = kind === 'backwards' ? reverseClip(song.file, 20) : Promise.resolve(null);
  ready.then(reversed => setTimeout(() => {
    if (!live()) return;
    lobby.upNext = { song, reversed, speaker: kind === 'speaker', dj: dj && dj.username, puzzle: kind === 'puzzle', bomb: kind === 'bomb', impostor: kind === 'secret', hoops: kind === 'hoops', rasca: kind === 'rasca', parejas: kind === 'parejas' };
    _io.to(roomCode).emit('roundIntro', { kind, duration: ROUND_INTRO, dj: dj && dj.username });
    setTimeout(load, ROUND_INTRO);
  }, wait), load);
}

function startFirstRoundCountdown(roomCode, context) {
  const { lobbies } = context;
  const lobby = lobbies[roomCode];
  if (!lobby || !lobby.autoPlayActive) return;

  if (Object.keys(lobby.players).length === 0) {
    lobby.autoPlayActive = false;
    return;
  }

  lobby.paused = false;
  queueNext(roomCode, context, 5, 3000);
}

function startAutoPlayCountdown(roomCode, context) {
  const { lobbies, addToChatHistory, records } = context;
  const lobby = lobbies[roomCode];
  if (!lobby || !lobby.autoPlayActive) return;

  const boards = lobby.puzzle ? lobby.puzzle.boards : [];
  const cast = lobby.impostor;
  const title = song => `<b>${escapeHtml(`${song.game} - ${song.song}`)}</b>`;
  lobby.lastSongs = boards.length ? boards.map(board => board.song) : cast ? [lobby.currentSong, cast.other] : lobby.hoops ? [...new Set(Object.values(lobby.players).map(player => songOf(lobby, player)))] : lobby.rasca ? lobby.rasca.cards.map(card => card.song) : lobby.parejas ? lobby.parejas.tiles.map(tile => tile.song) : [lobby.currentSong];
  lobby.songVotes = new Map(lobby.lastSongs.map(song => [song.id, { up: new Set(), down: new Set() }]));
  const baskets = lobby.hoops ? hoopsList(lobby) : lobby.rasca ? lobby.rasca.cards.map((card, i) => `Tarjeta ${i + 1}: ${title(card.song)}, ${card.winner ? `para ${nameHtml(card.winner)}` : 'para nadie'}`) : lobby.parejas ? parejasLines(lobby.parejas) : [];
  Object.entries(lobby.players).forEach(([socketId, player]) => {
    const others = boards.filter(board => board.username !== player.username).map(board => `${nameHtml(board.name)} tenía ${title(board.song)}`);
    if (cast) others.push(player.username === cast.who ? `Los demás oían ${title(lobby.currentSong)}` : `${nameHtml(cast.order.find(seat => seat.username === cast.who).name)} oía ${title(cast.other)}`);
    _io.to(socketId).emit('songReveal', songReveal(lobby, songOf(lobby, player), records, [...others, ...baskets]));
  });
  for (const song of lobby.lastSongs) addToChatHistory(roomCode, { sender: 'SQRRR', message: `La canción era: ${song.game} - ${song.song}`, type: 'system' });
  afterReveal(roomCode, context);
}

function songReveal(lobby, cur, records, extra) {
  const record = records ? records[recordKey(cur, lobby.backwards)] : null;
  const attr = v => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const title = `<b>${cur.game} - ${cur.song}</b><button class="reveal-edit" data-id="${cur.id}" data-game="${attr(cur.game)}" data-name="${attr(cur.song)}" data-aliases="${attr((cur.aliases || []).join(', '))}" title="Corregir">&#x270E;</button>`;
  const lines = [];
  if (record) {
    lines.push(`El récord${lobby.backwards ? ' al revés' : ''} es de ${nameHtml(record.player)} con <b>${record.time.toFixed(2)}</b> segundos`);
  }
  if (cur.minecraft) {
    lines.push(`Cover de Minecraft: <a href="https://youtu.be/${cur.src}" target="_blank" rel="noopener">${escapeHtml(cur.mcTitle)}</a> <button class="mc-wrong">Quitar este cover</button>`);
  }
  if (cur.addedBy) {
    lines.push(`Canción añadida por <b style="color:${COLORS[cur.addedBy] || '#000'}">${cur.addedBy}</b>`);
  }
  const tally = t => Object.values(cur.tiers || {}).filter(v => v === t).length;
  const tiersHtml = `<span class="reveal-tiers" data-song="${cur.id}">${TIERS.map(t => `<button class="tier-vote" data-tier="${t}" style="--tc:${TIER_COLORS[t]}">${t}<b>${tally(t) || ''}</b></button>`).join('')}</span>`;
  const actions = `<span class="reveal-votes" data-song="${cur.id}"><button class="vote-up">&#x1F44D; <b>0</b></button><button class="vote-down">&#x1F44E; <b>0</b></button><button class="vgm-pause" title="Pausa">&#x23F8;</button></span>${tiersHtml}`;

  return { title, lines: [...lines, ...extra], actions, cover: cur.cover || '', order: lobby.coverOrder || null, info: gameInfo.get(cur.game) };
}

function afterReveal(roomCode, context) {
  const { lobbies, addToChatHistory } = context;
  const lobby = lobbies[roomCode];
  const call = lobby.lastCall;
  if (call) {
    if (call.left > 0) {
      _io.to(roomCode).emit('sqrrrMessage', { message: call.left === 1 ? 'Queda 1 canción' : `Quedan ${call.left} canciones`, isBold: true });
    } else {
      lobby.lastCall = null;
      lobby.autoPlayActive = false;
      lobby.countdownToken = (lobby.countdownToken || 0) + 1;
      _io.to(roomCode).emit('sqrrrMessage', { message: 'nos bem0<br><img class="chat-img" src="nosbemo.jpg" alt="">', isBold: true });
      addToChatHistory(roomCode, { sender: 'SQRRR', message: 'nos bem0', type: 'system' });
      _io.to(roomCode).emit('gameOver');
      return;
    }
  }

  const token = lobby.countdownToken = (lobby.countdownToken || 0) + 1;
  setTimeout(() => {
    if (lobbies[roomCode] === lobby && lobby.countdownToken === token) queueNext(roomCode, context, 5);
  }, 5000);
}

function startNextRound(roomCode, context) {
  const { lobbies, getRandomSong } = context;
  const lobby = lobbies[roomCode];
  if (!lobby || lobby.roundActive || Object.keys(lobby.players).length === 0) return;

  const next = lobby.upNext || { song: getRandomSong(lobby.recentSongs), reversed: null };
  lobby.upNext = null;
  const song = next.song;
  if (!song) {
    lobby.autoPlayActive = false;
    _io.to(roomCode).emit('sqrrrMessage', { message: 'No hay canciones en el VGM. Añade alguna con "Añadir canción".', isBold: true });
    return;
  }

  beginRound(roomCode, context, song, next.reversed, next.speaker, next.dj, next.puzzle, next.bomb, next.impostor, next.hoops, next.rasca, next.parejas);
}

function speakerAnswer(lobby) {
  const ranked = Object.values(lobby.players).filter(p => !p.away).sort((a, b) => (b.followed || 0) - (a.followed || 0));
  const best = ranked[0] && ranked[0].followed > 0 ? ranked[0] : null;
  if (best) best.score += 1;
  lobby.follower = best;
  const rows = ranked.map(p => {
    const percent = Math.round((p.followed || 0) * 100);
    return `<span class="follow-row${p === best ? ' best' : ''}">${nameHtml(p.name)}<span class="follow-track"><span class="follow-fill" style="width:${percent}%;background-color:${COLORS[p.username] || DEFAULT_COLOR}"></span></span><b>${percent}%</b><span class="follow-win">${p === best ? '+1' : ''}</span></span>`;
  });
  return `<span class="follow">${rows.join('')}</span>${whichGame(lobby.currentSong.game)}`;
}

function whichGame(game) {
  const boxes = game.trim().split(/\s+/).map(word => '<span class="hint-cell"></span>'.repeat([...word].length)).join('<i class="hint-gap"></i>');
  return `<div class="speaker-ask">¿Qué juego era?</div><div class="hint-frame">${boxes}</div>`;
}

function newPuzzle(lobby, song, { getRandomSong, generateAudioToken }) {
  const players = Object.values(lobby.players).filter((player, i, all) => player.username && !player.away && all.findIndex(other => other.username === player.username) === i);
  const boards = players.map((player, i) => {
    const mine = i ? getRandomSong(lobby.recentSongs) || song : song;
    if (i) lobby.recentSongs.push(mine.file);
    const cut = Array.from({ length: PUZZLE_PIECES }, (_, k) => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);
    return { username: player.username, name: player.name, avatar: player.profilePicture, song: mine, token: generateAudioToken(mine.file), cut, scatter: cut.map(() => [Math.random(), Math.random(), Math.random()]), slots: cut.map(() => null), solved: false };
  });
  return { boards, piece: PUZZLE_PIECE, gap: PUZZLE_GAP, time: PUZZLE_TIME, answer: boards.length * PUZZLE_TURN, done: false, answerAt: null };
}

const puzzleView = (puzzle, elapsed) => ({
  piece: puzzle.piece,
  gap: puzzle.gap,
  time: puzzle.time,
  done: puzzle.done,
  elapsed,
  boards: puzzle.boards.map(({ song, ...board }) => board)
});

const puzzleBoard = (lobby, player) => lobby.puzzle && player ? lobby.puzzle.boards.find(board => board.username === player.username) : null;
const impostorSong = (lobby, player) => lobby.impostor && player && lobby.impostor.who === player.username ? lobby.impostor.other : null;
const hoopsShot = (lobby, player) => lobby.hoops && player ? lobby.hoops[player.username] : null;
const hoopsView = (lobby, username) => {
  const shot = lobby.hoops[username] || {};
  return { time: HOOPS_TIME, left: Math.max(0, lobby.roundStartTime + HOOPS_TIME - Date.now()), right: shot.right || 0, token: shot.live ? shot.token : null, at: shot.live ? Date.now() - shot.at : 0 };
};
const hoopsList = lobby => Object.values(lobby.players).filter((player, i, all) => player.username && !player.away && all.findIndex(other => other.username === player.username) === i).map((player) => {
  const { log = [], right: got = 0 } = hoopsShot(lobby, player) || {};
  const songs = log.map(({ song, right }) => `<span style="color:${right ? '#1a8a1a' : '#888'}">${right ? '&#x2714;' : '&#x2718;'} ${escapeHtml(`${song.game} - ${song.song}`)}</span>`);
  return `${nameHtml(player.name)}: ${log.length} ${log.length === 1 ? 'canasta' : 'canastas'}, ${got} ${got === 1 ? 'adivinada' : 'adivinadas'}${songs.length ? `<br>${songs.join('<br>')}` : ''}`;
});
const songOf = (lobby, player) => (puzzleBoard(lobby, player) || {}).song || impostorSong(lobby, player) || (hoopsShot(lobby, player) || {}).song || lobby.currentSong;
const here = (lobby, username) => Object.values(lobby.players).some(player => player.username === username && !player.away);
const sitsOut = (lobby, player) => !!player.away || (!!lobby.scratch && lobby.scratch.dj === player.username) || (!!lobby.puzzle && !puzzleBoard(lobby, player)) || !!lobby.bomb || !!lobby.impostor || !!lobby.hoops || !!lobby.rasca || !!lobby.parejas;
const rascaView = (lobby) => {
  const { cards, open } = lobby.rasca;
  return { card: cards.length + (open ? 1 : 0), of: RASCA_CARDS, time: RASCA_TIME, token: open ? lobby.currentAudioToken : null, at: Date.now() - lobby.roundStartTime, winners: cards.map(card => card.winner) };
};

function newParejas(lobby, { getSongs, generateAudioToken }) {
  const mix = list => list.map(one => [Math.random(), one]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);
  const byGame = {};
  for (const song of getSongs()) {
    if (!song.minecraft) (byGame[normalizeText(song.game)] = byGame[normalizeText(song.game)] || []).push(song);
  }
  const games = mix(Object.values(byGame).filter(list => list.length > 1)).slice(0, PAREJAS_PAIRS);
  if (games.length < PAREJAS_PAIRS) return null;
  const tiles = mix(games.flatMap((list, pair) => mix(list).slice(0, 2).map(song => ({ song, pair, token: generateAudioToken(song.file) }))));
  for (const { song } of tiles) lobby.recentSongs.push(song.file);
  return { tiles, boards: {}, done: false };
}

const parejasReveal = round => round.tiles.map(({ song, pair }) => ({ pair, game: song.game, song: song.song, cover: song.cover || '' }));
const parejasLines = round => Array.from({ length: PAREJAS_PAIRS }, (_, pair) => {
  const two = round.tiles.filter(tile => tile.pair === pair).map(tile => tile.song);
  return `<b>${escapeHtml(two[0].game)}</b>: ${escapeHtml(two.map(song => song.song).join(' / '))}`;
});
const parejasRight = (round, slots) => slots ? Array.from({ length: PAREJAS_PAIRS }, (_, dock) => slots.slice(dock * 2, dock * 2 + 2).map(id => round.tiles[id])).filter(([one, two]) => one && two && one.pair === two.pair).length : 0;
const parejasView = (lobby, username) => {
  const round = lobby.parejas, board = round.boards[username] || {};
  return {
    pairs: PAREJAS_PAIRS,
    time: PAREJAS_TIME,
    left: Math.max(0, lobby.roundStartTime + PAREJAS_TIME - Date.now()),
    tokens: round.tiles.map(tile => tile.token),
    slots: board.slots || null,
    reveal: round.done || board.done ? parejasReveal(round) : null
  };
};

function parejasClose(roomCode, context, round) {
  const lobby = context.lobbies[roomCode];
  if (!lobby || lobby.parejas !== round || !lobby.roundActive || round.done) return;
  round.done = true;
  clearTimeout(lobby.roundTimeout);
  const reveal = parejasReveal(round), tally = {};
  for (const [id, player] of Object.entries(lobby.players)) {
    const board = player.away ? {} : round.boards[player.username] || {};
    const slots = board.slots || null;
    const won = parejasRight(round, slots) * PAREJAS_POINTS;
    if (board.done) continue;
    if (player.username && !player.away) tally[player.username] = `${nameHtml(player.name)} ${won / PAREJAS_POINTS} de ${PAREJAS_PAIRS}${won ? ` (+${won})` : ''}`;
    player.score += won;
    player.roundPoints += won;
    _io.to(id).emit('parejasDone', { reveal, slots, won });
  }
  if (Object.keys(tally).length) _io.to(roomCode).emit('sqrrrMessage', { message: `Parejas: ${Object.values(tally).join(', ')}`, isBold: true });
  _io.to(roomCode).emit('playerList', getPlayerList(context.lobbies, roomCode));
  lobby.roundTimeout = setTimeout(() => {
    if (context.lobbies[roomCode] === lobby && lobby.parejas === round && lobby.roundActive) endRound(roomCode, context);
  }, PAREJAS_HOLD);
}

function parejasEveryone(roomCode, context) {
  const lobby = context.lobbies[roomCode];
  const round = lobby && lobby.roundActive && lobby.parejas;
  if (!round || round.done) return;
  const playing = Object.values(lobby.players).filter(player => player.username && !player.away);
  if (playing.length && playing.every(player => (round.boards[player.username] || {}).done)) parejasClose(roomCode, context, round);
}

function puzzleEveryone(roomCode, context) {
  const lobby = context.lobbies[roomCode];
  const puzzle = lobby && lobby.puzzle;
  const playing = puzzle ? puzzle.boards.filter(board => here(lobby, board.username)) : [];
  if (playing.length && playing.every(board => board.solved)) closePuzzle(roomCode, context, puzzle);
}

function remember(lobby, player) {
  if (!player.username) return;
  const { score, streak, hintPoints, guessedGame, gotSuperSonic, usedHintThisRound, roundPoints, guessTime, bet, got } = player;
  savedPlayerScores.set(player.username, {
    score, streak, hintPoints,
    savedAt: Date.now(),
    round: lobby.roundActive ? lobby.roundStartTime : null,
    afk: !!player.afk,
    state: { guessedGame, gotSuperSonic, usedHintThisRound, roundPoints, guessTime, bet, got, away: !!player.away }
  });
}

function setAfk(roomCode, context, player) {
  const lobby = context.lobbies[roomCode];
  player.afk = !player.afk;
  if (player.afk || !lobby.roundActive) player.away = player.afk;
  _io.to(roomCode).emit('sqrrrMessage', { message: `${nameHtml(player.name)} ${player.afk ? 'está AFK' : player.away ? 'ha vuelto y juega en la siguiente ronda' : 'ha vuelto'}`, isBold: true });
  _io.to(roomCode).emit('playerList', getPlayerList(context.lobbies, roomCode));
  if (player.afk) departed(roomCode, context, player);
  else minigameCount(roomCode, lobby);
}

function departed(roomCode, context, player) {
  const lobby = context.lobbies[roomCode];
  const players = Object.values(lobby.players);
  setTimeout(() => {
    puzzleEveryone(roomCode, context);
    parejasEveryone(roomCode, context);
  }, PUZZLE_GRACE);
  const bomb = lobby.bomb;
  if (bomb) setTimeout(() => bombLeft(roomCode, context, bomb, player.username), BOMB_GRACE);
  const cast = lobby.impostor;
  if (cast) {
    const mark = cast.away[player.username] = {};
    setTimeout(() => {
      if (cast.away[player.username] === mark) delete cast.away[player.username];
      impostorMove(roomCode, context, cast);
    }, IMPOSTOR_GRACE);
  }
  minigameCount(roomCode, lobby);
  if (!lobby.roundActive || !lobby.scratch || lobby.scratch.dj !== player.username || !players.length || here(lobby, player.username)) return;
  _io.to(roomCode).emit('sqrrrMessage', { message: `${nameHtml(player.name)} era el DJ y se ha ido`, isBold: true });
  lobby.scratch.left = true;
  clearTimeout(lobby.roundTimeout);
  endRound(roomCode, context);
}

function vacate(lobby) {
  clearTimeout(lobby.roundTimeout);
  savedPlayerScores.clear();
  Object.assign(lobby, { roundTimeout: null, roundActive: false, autoPlayActive: false, currentSong: null, roundNumber: 0, roundStartTime: null, lastCall: null, upNext: null, minigameDue: false, minigameVotes: new Set(), paused: false });
  lobby.countdownToken = (lobby.countdownToken || 0) + 1;
}

function closePuzzle(roomCode, context, board) {
  const { lobbies } = context;
  const lobby = lobbies[roomCode];
  if (!lobby || !lobby.roundActive || lobby.puzzle !== board || board.done) return;
  board.done = true;
  _io.to(roomCode).emit('puzzleDone');
  lobby.roundDuration = Date.now() - lobby.roundStartTime + PUZZLE_HOLD + board.answer;
  clearTimeout(lobby.roundTimeout);
  lobby.roundTimeout = setTimeout(() => {
    if (lobby.roundActive) endRound(roomCode, context);
  }, PUZZLE_HOLD + board.answer);
  setTimeout(() => {
    if (lobbies[roomCode] !== lobby || !lobby.roundActive || lobby.puzzle !== board) return;
    board.answerAt = Date.now();
    _io.to(roomCode).emit('puzzleResult', {
      html: board.boards.map(one => `<div class="puzzle-turn"><div class="puzzle-who">${nameHtml(one.name)}</div>${whichGame(one.song.game)}</div>`),
      duration: lobby.roundDuration
    });
  }, PUZZLE_HOLD);
}

const bombFuse = () => ({ left: BOMB_FUSE[0] + Math.random() * (BOMB_FUSE[1] - BOMB_FUSE[0]), floor: BOMB_FLOOR });
const bombSpare = bomb => {
  if (bomb.left >= bomb.floor) return;
  bomb.left = bomb.floor;
  bomb.floor -= BOMB_FLOOR_STEP;
};
const bombAlive = bomb => bomb.order.filter(seat => !bomb.out.includes(seat.username));
const bombLive = (roomCode, context, bomb) => {
  const lobby = context.lobbies[roomCode];
  return !!lobby && lobby.bomb === bomb && lobby.roundActive && !bomb.done;
};

const seated = lobby => Object.values(lobby.players)
  .filter((player, i, all) => player.username && !player.away && all.findIndex(other => other.username === player.username) === i)
  .map(player => ({ username: player.username, name: player.name, avatar: player.profilePicture }));

function newBomb(lobby) {
  const order = seated(lobby).map(seat => [Math.random(), seat]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);
  if (order.length < 2) return null;
  return { order, out: [], holder: order[0].username, ...bombFuse(), litAt: null, songAt: null, dueAt: 0, timer: null, song: null, token: null, gone: false, done: false };
}

const bombView = bomb => ({
  order: bomb.order,
  out: bomb.out,
  holder: bomb.holder,
  token: bomb.token,
  gone: bomb.gone || bomb.done,
  wait: bomb.litAt ? 0 : Math.max(0, bomb.dueAt - Date.now()),
  at: bomb.litAt ? Date.now() - bomb.songAt : 0,
  left: Math.max(0, bomb.left - (bomb.litAt ? Date.now() - bomb.litAt : 0)),
  full: BOMB_FUSE[1]
});

function bombNext(bomb, username) {
  const from = bomb.order.findIndex(seat => seat.username === username);
  return bomb.order.map((_, i) => bomb.order[(from + 1 + i) % bomb.order.length]).find(seat => !bomb.out.includes(seat.username));
}

function bombDouse(bomb) {
  clearTimeout(bomb.timer);
  if (!bomb.litAt) return;
  bomb.left -= Date.now() - bomb.litAt;
  bomb.litAt = null;
}

function bombHeard(song, time, saveSongs) {
  song.plays = (song.plays || 0) + 1;
  song.attempts = (song.attempts || 0) + 1;
  if (time !== null) {
    song.hits = (song.hits || 0) + 1;
    song.timeSum = (song.timeSum || 0) + time;
  }
  if (saveSongs) saveSongs();
}

function bombArm(roomCode, context, bomb) {
  clearTimeout(bomb.timer);
  bomb.timer = setTimeout(() => {
    if (!bombLive(roomCode, context, bomb)) return;
    bomb.litAt = bomb.songAt = Date.now();
    bomb.timer = setTimeout(() => bombBlow(roomCode, context, bomb), bomb.left);
  }, Math.max(0, bomb.dueAt - Date.now()));
}

function bombServe(roomCode, context, bomb) {
  const { lobbies, getRandomSong, generateAudioToken, saveSongs } = context;
  const lobby = lobbies[roomCode];
  const song = getRandomSong(lobby.recentSongs) || bomb.song;
  lobby.recentSongs.push(song.file);
  while (lobby.recentSongs.length > 200) lobby.recentSongs.shift();
  bomb.song = lobby.currentSong = song;
  bomb.token = lobby.currentAudioToken = generateAudioToken(song.file);
  bomb.dueAt = Date.now() + BOMB_PASS;
  sendCover(roomCode, lobby, song, saveSongs).catch(() => {});
  gameInfo.fetchInfo(song.game, song.aliases);
  _io.to(roomCode).emit('bombSong', bombView(bomb));
  bombArm(roomCode, context, bomb);
}

function bombPass(roomCode, context, bomb, player) {
  const lobby = context.lobbies[roomCode];
  const song = bomb.song;
  const time = roundClock(Date.now() - bomb.songAt) / 1000;
  const sonicType = time <= 2 ? 'ultra' : time <= 4 ? 'super' : null;
  if (sonicType) lobby.sonicCount = (lobby.sonicCount || 0) + 1;
  bombDouse(bomb);
  bombHeard(song, time, context.saveSongs);
  bombSpare(bomb);
  bomb.holder = bombNext(bomb, player.username).username;
  _io.to(roomCode).emit('bombPass', { username: player.username, name: player.name, game: song.game, time, sonicType, sonicStep: sonicType ? Math.min(lobby.sonicCount, 6) : null });
  bombServe(roomCode, context, bomb);
}

function bombBlow(roomCode, context, bomb) {
  if (!bombLive(roomCode, context, bomb)) return;
  const seat = bomb.order.find(one => one.username === bomb.holder);
  bombDouse(bomb);
  bomb.gone = true;
  bomb.out.push(seat.username);
  bombHeard(bomb.song, null, context.saveSongs);
  _io.to(roomCode).emit('bombBoom', { username: seat.username, blast: Math.floor(Math.random() * BOMB_BLASTS) });
  _io.to(roomCode).emit('sqrrrMessage', { message: `A ${nameHtml(seat.name)} le ha explotado la bomba. Era <b>${escapeHtml(`${bomb.song.game} - ${bomb.song.song}`)}</b>`, isBold: true });
  bomb.timer = setTimeout(() => {
    if (!bombLive(roomCode, context, bomb)) return;
    const alive = bombAlive(bomb);
    if (alive.length < 2) return bombEnd(roomCode, context, bomb);
    Object.assign(bomb, { gone: false, ...bombFuse(), holder: bombNext(bomb, seat.username).username });
    bombServe(roomCode, context, bomb);
  }, BOMB_BOOM);
}

function bombLeft(roomCode, context, bomb, username) {
  if (!bombLive(roomCode, context, bomb) || bomb.out.includes(username) || !bomb.order.some(seat => seat.username === username)) return;
  if (here(context.lobbies[roomCode], username)) return;
  bomb.out.push(username);
  _io.to(roomCode).emit('bombOut', { username });
  if (bombAlive(bomb).length < 2) return bombEnd(roomCode, context, bomb);
  if (bomb.gone || bomb.holder !== username) return;
  bombDouse(bomb);
  bombSpare(bomb);
  bomb.holder = bombNext(bomb, username).username;
  bombServe(roomCode, context, bomb);
}

function bombEnd(roomCode, context, bomb) {
  const { lobbies } = context;
  const lobby = lobbies[roomCode];
  const [last] = bombAlive(bomb);
  const winner = last && Object.values(lobby.players).find(player => player.username === last.username);
  bombDouse(bomb);
  bomb.done = true;
  if (winner) {
    winner.score += BOMB_POINTS;
    winner.roundPoints = BOMB_POINTS;
    _io.to(roomCode).emit('bombWin', { username: winner.username });
    _io.to(roomCode).emit('sqrrrMessage', { message: `${nameHtml(winner.name)} sobrevive a la bomba. +${BOMB_POINTS}`, isBold: true });
    _io.to(roomCode).emit('playerList', getPlayerList(lobbies, roomCode));
  }
  bomb.timer = setTimeout(() => {
    if (lobbies[roomCode] === lobby && lobby.bomb === bomb && lobby.roundActive) endRound(roomCode, context);
  }, winner ? BOMB_END : 0);
}

function hoopsDone(socket, room, username, shot, time, saveSongs) {
  shot.live = false;
  shot.log[shot.log.length - 1].right = time !== null;
  bombHeard(shot.song, time, saveSongs);
  socket.to(room).emit('hoopBusy', { username, busy: false });
  socket.emit('hoopDone', { right: time !== null, game: shot.song.game, song: shot.song.song, time });
}

function rascaArm(roomCode, context) {
  const lobby = context.lobbies[roomCode], rasca = lobby.rasca;
  lobby.roundTimeout = setTimeout(() => {
    if (context.lobbies[roomCode] === lobby && lobby.rasca === rasca && lobby.roundActive && rasca.open) rascaClose(roomCode, context, null, null);
  }, RASCA_TIME);
}

function rascaClose(roomCode, context, winner, time) {
  const lobby = context.lobbies[roomCode], rasca = lobby.rasca, song = lobby.currentSong;
  rasca.open = false;
  rasca.cards.push({ song, winner: winner && winner.name });
  bombHeard(song, time, context.saveSongs);
  _io.to(roomCode).emit('rascaEnd', { winner: winner && winner.name, username: winner && winner.username, game: song.game, song: song.song });
  _io.to(roomCode).emit('sqrrrMessage', { message: winner ? `${nameHtml(winner.name)} ha adivinado ${escapeHtml(song.game)} en ${time.toFixed(2)} segundos` : `Nadie lo ha adivinado. Era ${escapeHtml(`${song.game} - ${song.song}`)}`, isBold: true });
  clearTimeout(lobby.roundTimeout);
  lobby.roundTimeout = setTimeout(() => {
    if (context.lobbies[roomCode] !== lobby || lobby.rasca !== rasca || !lobby.roundActive) return;
    if (rasca.cards.length >= RASCA_CARDS) return endRound(roomCode, context);
    const next = context.getRandomSong(lobby.recentSongs, one => !one.minecraft) || song;
    lobby.recentSongs.push(next.file);
    Object.assign(lobby, { currentSong: next, currentAudioToken: context.generateAudioToken(next.file), roundStartTime: Date.now() });
    rasca.open = true;
    sendCover(roomCode, lobby, next, context.saveSongs).catch(() => {});
    gameInfo.fetchInfo(next.game, next.aliases);
    _io.to(roomCode).emit('rascaCard', rascaView(lobby));
    rascaArm(roomCode, context);
  }, RASCA_HOLD);
}

function spoils(text, song) {
  if (!song) return false;
  const said = normalizeText(text);
  const names = [song.game, ...(song.aliases || [])].map(normalizeText).filter(Boolean);
  const part = said.length > 2 && !said.includes(' ') && names.some(name => name.split(' ').some(word => word === said || (said.length > 3 && word.startsWith(said))));
  return matchesSong(text, song) || part || names.some(name => ` ${said} `.includes(` ${name} `) || getCloseGuessPercentage(said, name) >= IMPOSTOR_NEAR);
}

function newImpostor(lobby, song, { getRandomSong, generateAudioToken }) {
  const order = seated(lobby);
  const other = getRandomSong(lobby.recentSongs, one => !one.minecraft && one.game !== song.game);
  if (order.length < SPECIAL_CROWD.secret || !other) return null;
  lobby.recentSongs.push(other.file);
  return { order, who: order[Math.floor(Math.random() * order.length)].username, other, otherToken: generateAudioToken(other.file), words: {}, votes: {}, away: {}, phase: 'words', dueAt: 0, timer: null, result: null };
}

function impostorView(lobby, username) {
  const round = lobby.impostor;
  const mine = round.who === username;
  return {
    order: round.order,
    role: !round.order.some(seat => seat.username === username) ? 'watch' : 'crew',
    token: mine ? round.otherToken : lobby.currentAudioToken,
    phase: round.phase,
    time: IMPOSTOR_TIMES[round.phase],
    left: Math.max(0, round.dueAt - Date.now()),
    ready: Object.keys(round.words),
    word: round.words[username] || '',
    words: round.phase === 'words' ? null : round.words,
    voted: Object.keys(round.votes),
    vote: round.votes[username] || null,
    result: round.result
  };
}

const impostorLive = (roomCode, context, round) => {
  const lobby = context.lobbies[roomCode];
  return !!lobby && lobby.impostor === round && lobby.roundActive;
};

function impostorPhase(roomCode, context, round, phase, next) {
  clearTimeout(round.timer);
  round.phase = phase;
  round.dueAt = Date.now() + IMPOSTOR_TIMES[phase];
  round.timer = setTimeout(() => {
    if (impostorLive(roomCode, context, round)) next(roomCode, context, round);
  }, IMPOSTOR_TIMES[phase]);
}

function impostorMove(roomCode, context, round) {
  if (!impostorLive(roomCode, context, round)) return;
  const present = round.order.filter(seat => round.away[seat.username] || here(context.lobbies[roomCode], seat.username));
  if (!present.length) {
    clearTimeout(round.timer);
    return endRound(roomCode, context);
  }
  if (round.phase === 'words' && present.every(seat => round.words[seat.username])) impostorReveal(roomCode, context, round);
  else if (round.phase === 'vote' && present.every(seat => round.votes[seat.username])) impostorTally(roomCode, context, round);
}

function impostorReveal(roomCode, context, round) {
  impostorPhase(roomCode, context, round, 'vote', impostorTally);
  _io.to(roomCode).emit('impostorWords', { words: round.words, time: IMPOSTOR_TIMES.vote });
}

function impostorTally(roomCode, context, round) {
  const { lobbies } = context;
  const lobby = lobbies[roomCode];
  const count = {};
  for (const target of Object.values(round.votes)) count[target] = (count[target] || 0) + 1;
  const most = Math.max(0, ...Object.values(count));
  const caught = count[round.who] === most && Object.values(count).filter(n => n === most).length === 1;
  const points = {};
  for (const seat of round.order) {
    const player = Object.values(lobby.players).find(one => one.username === seat.username);
    const won = seat.username === round.who ? (caught ? 0 : IMPOSTOR_FREE) : round.votes[seat.username] === round.who ? IMPOSTOR_CAUGHT : 0;
    if (!player || !won) continue;
    player.score += won;
    player.roundPoints = won;
    points[seat.username] = won;
  }
  round.result = { who: round.who, caught, votes: round.votes, points };
  impostorPhase(roomCode, context, round, 'done', () => endRound(roomCode, context));
  _io.to(roomCode).emit('impostorResult', { ...round.result, time: IMPOSTOR_TIMES.done });
  const name = nameHtml(round.order.find(seat => seat.username === round.who).name);
  _io.to(roomCode).emit('sqrrrMessage', { message: caught ? `El impostor era ${name}. Pillado` : `El impostor era ${name} y se ha escapado${points[round.who] ? `. +${IMPOSTOR_FREE}` : ''}`, isBold: true });
  _io.to(roomCode).emit('playerList', getPlayerList(lobbies, roomCode));
}

function beginRound(roomCode, context, song, reversed, speaker, dj, puzzle, bomb, impostor, hoops, rasca, parejas) {
  const { lobbies, records, generateAudioToken, saveSongs } = context;
  const lobby = lobbies[roomCode];

  if (lobby.lastCall) lobby.lastCall.left--;
  lobby.recentSongs.push(song.file);
  while (lobby.recentSongs.length > 200) {
    lobby.recentSongs.shift();
  }

  if (lobby.roundTimeout) {
    clearTimeout(lobby.roundTimeout);
    lobby.roundTimeout = null;
  }

  Object.values(lobby.players).forEach(player => {
    player.away = !!player.afk;
    player.guessedGame = false;
    player.gotSuperSonic = false;
    player.usedHintThisRound = false;
    player.closeGuesses = [];
    player.followed = 0;
    player.roundPoints = 0;
    player.got = [];
  });

  lobby.scratch = dj && here(lobby, dj) ? { dj } : null;
  if (lobby.scratch) lobby.lastDj = dj;
  lobby.puzzle = puzzle ? newPuzzle(lobby, song, context) : null;
  lobby.bomb = bomb ? newBomb(lobby) : null;
  lobby.impostor = impostor ? newImpostor(lobby, song, context) : null;
  lobby.hoops = hoops ? {} : null;
  lobby.rasca = rasca ? { cards: [], open: true } : null;
  lobby.parejas = parejas ? newParejas(lobby, context) : null;
  if (lobby.parejas) song = lobby.parejas.tiles[0].song;
  if (lobby.minigameDue && (reversed || speaker || lobby.scratch || lobby.puzzle || lobby.bomb || lobby.impostor || lobby.hoops || lobby.rasca || lobby.parejas || song.minecraft)) {
    lobby.minigameDue = false;
    _io.to(roomCode).emit('minigameVotes', minigameTally(lobby));
  }
  lobby.roundDuration = speaker ? SPEAKER_LISTEN + SPEAKER_ANSWER : lobby.scratch ? SCRATCH_TIME : lobby.puzzle ? PUZZLE_TIME + PUZZLE_HOLD + lobby.puzzle.answer : lobby.bomb ? BOMB_SHOW : lobby.impostor ? IMPOSTOR_TIMES.words : lobby.hoops ? HOOPS_TIME : lobby.rasca ? RASCA_TIME : lobby.parejas ? PAREJAS_TIME : 20000;
  lobby.audioDuration = null;
  lobby.extendVotes = new Set();
  lobby.isExtended = false;
  lobby.currentSong = song;
  lobby.coverThumb = null;
  lobby.coverOrder = null;
  lobby.backwards = !!reversed;
  lobby.speaker = speaker ? { seed: Math.floor(Math.random() * 0x7fffffff), listen: SPEAKER_LISTEN } : null;
  lobby.follower = null;
  lobby.sonicCount = 0;
  lobby.minecraft = !!song.minecraft;
  lobby.currentAudioToken = generateAudioToken(reversed || song.file);
  lobby.roundStartTime = Date.now();
  lobby.roundActive = true;
  lobby.roundNumber++;
  if (lobby.bomb) Object.assign(lobby.bomb, { song, token: lobby.currentAudioToken, dueAt: Date.now() + BOMB_PASS });
  for (const played of lobby.puzzle ? lobby.puzzle.boards.map(board => board.song) : lobby.parejas ? lobby.parejas.tiles.map(tile => tile.song) : [song, lobby.impostor && lobby.impostor.other].filter(Boolean)) {
    sendCover(roomCode, lobby, played, saveSongs).catch(() => {});
    gameInfo.fetchInfo(played.game, played.aliases);
  }

  const start = {
    roundNumber: lobby.roundNumber,
    audioToken: lobby.currentAudioToken,
    duration: lobby.roundDuration,
    recordTime: lobby.hoops || lobby.rasca || lobby.parejas ? null : recordTime(records, song, lobby.backwards),
    backwards: lobby.backwards,
    speaker: lobby.speaker && { ...lobby.speaker, elapsed: 0 },
    scratch: lobby.scratch,
    bomb: lobby.bomb && bombView(lobby.bomb),
    hoops: lobby.hoops && hoopsView(lobby),
    rasca: lobby.rasca && rascaView(lobby),
    parejas: lobby.parejas && parejasView(lobby),
    serverTime: Date.now(),
    roundStartTime: lobby.roundStartTime
  };
  if (lobby.impostor) {
    impostorPhase(roomCode, context, lobby.impostor, 'words', impostorReveal);
    for (const [id, player] of Object.entries(lobby.players)) {
      const view = impostorView(lobby, player.username);
      _io.to(id).emit('roundStart', { ...start, audioToken: view.token, recordTime: null, impostor: view });
    }
  } else _io.to(roomCode).emit('roundStart', lobby.puzzle ? { ...start, puzzle: puzzleView(lobby.puzzle, 0) } : start);
  _io.to(roomCode).emit('playerList', getPlayerList(lobbies, roomCode));

  if (lobby.bomb) bombArm(roomCode, context, lobby.bomb);
  else if (lobby.rasca) rascaArm(roomCode, context);
  else if (lobby.parejas) {
    const round = lobby.parejas;
    lobby.roundTimeout = setTimeout(() => parejasClose(roomCode, context, round), PAREJAS_TIME);
  }
  else if (!lobby.impostor) lobby.roundTimeout = setTimeout(() => {
    if (lobby.roundActive) {
      endRound(roomCode, context);
    }
  }, lobby.roundDuration);

  const round = lobby.speaker;
  if (round) setTimeout(() => {
    if (lobbies[roomCode] !== lobby || !lobby.roundActive || lobby.speaker !== round) return;
    _io.to(roomCode).emit('speakerAnswer', { html: speakerAnswer(lobby) });
    _io.to(roomCode).emit('playerList', getPlayerList(lobbies, roomCode));
  }, SPEAKER_LISTEN);

  const board = lobby.puzzle;
  if (board) setTimeout(() => closePuzzle(roomCode, context, board), PUZZLE_TIME);
}

function setupHandlers(io, socket, context) {
  const {
    lobbies,
    users,
    records,
    chatHistory,
    typingUsers,
    getUser,
    getLoggedInUsername,
    setCurrentRoom,
    getCurrentRoom,
    getPlayerName,
    setPlayerName,
    updateUserStats,
    saveUser,
    saveRecord,
    addToChatHistory,
    clearChatHistoryForRoom,
    removeFromChatHistory,
    getRandomSong,
    generateAudioToken
  } = context;
  everySong = context.getSongs;

  socket.on('vgmCoverWrong', () => {
    const room = getCurrentRoom();
    const lobby = lobbies[room];
    const player = lobby && lobby.players[socket.id];
    const song = lobby && (lobby.lastSongs || []).find(last => last.minecraft);
    if (!player || !song) return;
    lobby.lastSongs = [];
    covers.drop(song);
    io.to(room).emit('sqrrrMessage', { message: `${nameHtml(player.name)} ha quitado este cover de Minecraft`, isBold: true });
  });

  socket.on('vgmCursor', (pos) => {
    const room = getCurrentRoom();
    const username = getLoggedInUsername();
    if (!room || !username || !pos) return;
    socket.to(room).volatile.emit('vgmCursor', { username, x: +pos.x || 0, y: +pos.y || 0 });
  });

  socket.on('vgmSpeakerScore', (value) => {
    const lobby = lobbies[getCurrentRoom()];
    const player = lobby && lobby.players[socket.id];
    if (player && !player.away && lobby.roundActive && lobby.speaker) player.followed = Math.min(1, Math.max(0, +value || 0));
  });

  socket.on('voteMinigame', () => {
    const room = getCurrentRoom();
    const lobby = lobbies[room];
    const player = lobby && lobby.players[socket.id];
    if (!player || player.afk || !lobby.autoPlayActive || lobby.minigameDue) return;
    lobby.minigameVotes = lobby.minigameVotes || new Set();
    if (lobby.minigameVotes.has(socket.id)) return;
    lobby.minigameVotes.add(socket.id);
    minigameCount(room, lobby, player);
  });

  socket.on('vgmScratch', (deck) => {
    const room = getCurrentRoom();
    const lobby = lobbies[room];
    if (!lobby || !lobby.roundActive || !lobby.scratch || !deck || lobby.scratch.dj !== getLoggedInUsername()) return;
    socket.to(room).volatile.emit('vgmScratch', { x: +deck.x || 0, y: +deck.y || 0, pos: +deck.pos || 0, rate: +deck.rate || 0 });
  });

  const myPuzzle = () => {
    const lobby = lobbies[getCurrentRoom()];
    const player = lobby && lobby.players[socket.id];
    const board = player && !player.away && lobby.roundActive && lobby.puzzle && !lobby.puzzle.done ? puzzleBoard(lobby, player) : null;
    return board && !board.solved ? board : null;
  };

  socket.on('puzzleDrag', (hold) => {
    const board = myPuzzle();
    if (!board || !hold) return;
    socket.to(getCurrentRoom()).volatile.emit('puzzleDrag', { username: board.username, piece: hold.piece | 0, x: +hold.x || 0, y: +hold.y || 0 });
  });

  socket.on('hoopScore', () => {
    const lobby = lobbies[getCurrentRoom()];
    const player = lobby && lobby.players[socket.id];
    if (!player || !player.username || player.away || !lobby.roundActive || !lobby.hoops || (hoopsShot(lobby, player) || {}).live) return;
    const song = context.getRandomSong(lobby.recentSongs, one => !one.minecraft) || lobby.currentSong;
    lobby.recentSongs.push(song.file);
    while (lobby.recentSongs.length > 200) lobby.recentSongs.shift();
    const shot = lobby.hoops[player.username] = { right: 0, log: [], ...hoopsShot(lobby, player), song, token: context.generateAudioToken(song.file), at: Date.now(), live: true };
    shot.log.push({ song, right: false });
    gameInfo.fetchInfo(song.game, song.aliases);
    socket.emit('hoopSong', { token: shot.token, at: 0 });
    socket.to(getCurrentRoom()).emit('hoopBusy', { username: player.username, busy: true });
  });

  socket.on('hoopBall', (ball) => {
    const room = getCurrentRoom();
    const lobby = lobbies[room];
    const player = lobby && lobby.players[socket.id];
    if (!player || !player.username || !lobby.roundActive || !lobby.hoops) return;
    socket.to(room).emit('hoopBall', ball ? { username: player.username, x: +ball.x || 0, y: +ball.y || 0, vx: +ball.vx || 0, vy: +ball.vy || 0, shot: !!ball.shot } : { username: player.username, gone: true });
  });

  socket.on('hoopGuess', (guess) => {
    const room = getCurrentRoom();
    const lobby = lobbies[room];
    const player = lobby && lobby.players[socket.id];
    const shot = lobby && lobby.roundActive && hoopsShot(lobby, player);
    if (!shot || !shot.live || player.away || typeof guess !== 'string') return;
    const song = shot.song;
    guess = guess.slice(0, 100);
    if (!matchesSong(guess, song)) {
      const close = Math.max(...[song.game, ...(song.aliases || [])].map(name => getCloseGuessPercentage(guess, name)));
      return socket.emit('hoopMiss', { hint: close > 0 ? closeHint(guess, song.game) : null });
    }
    player.score += HOOPS_POINTS;
    player.roundPoints += HOOPS_POINTS;
    shot.right++;
    hoopsDone(socket, room, player.username, shot, roundClock(Date.now() - shot.at) / 1000, context.saveSongs);
    io.to(room).emit('playerList', getPlayerList(lobbies, room));
  });

  socket.on('rascaGuess', (guess) => {
    const room = getCurrentRoom();
    const lobby = lobbies[room];
    const player = lobby && lobby.players[socket.id];
    if (!player || player.away || !lobby.roundActive || !lobby.rasca || !lobby.rasca.open || typeof guess !== 'string') return;
    const song = lobby.currentSong;
    guess = guess.slice(0, 100);
    if (!matchesSong(guess, song)) {
      const close = Math.max(...[song.game, ...(song.aliases || [])].map(name => getCloseGuessPercentage(guess, name)));
      return socket.emit('rascaMiss', { hint: close > 0 ? closeHint(guess, song.game) : null });
    }
    player.score += RASCA_POINTS;
    player.roundPoints += RASCA_POINTS;
    rascaClose(room, { ...context, lobbies }, player, roundClock(Date.now() - lobby.roundStartTime) / 1000);
    io.to(room).emit('playerList', getPlayerList(lobbies, room));
  });

  socket.on('parejasMove', (slots) => {
    const room = getCurrentRoom();
    const lobby = lobbies[room];
    const player = lobby && lobby.players[socket.id];
    const round = lobby && lobby.roundActive && lobby.parejas;
    if (!player || !player.username || player.away || !round || round.done || !Array.isArray(slots) || slots.length !== round.tiles.length) return;
    const placed = slots.filter(id => id !== null);
    if (!placed.every(id => Number.isInteger(id) && id >= 0 && id < slots.length) || new Set(placed).size !== placed.length) return;
    const board = round.boards[player.username] || (round.boards[player.username] = {});
    if (board.done) return;
    board.slots = slots;
    if (parejasRight(round, slots) < PAREJAS_PAIRS) return;
    board.done = true;
    const won = PAREJAS_PAIRS * PAREJAS_POINTS;
    player.score += won;
    player.roundPoints += won;
    socket.emit('parejasDone', { reveal: parejasReveal(round), slots, won });
    io.to(room).emit('sqrrrMessage', { message: `${nameHtml(player.name)} ha juntado las parejas en ${(roundClock(Date.now() - lobby.roundStartTime) / 1000).toFixed(2)} segundos. +${won}`, isBold: true });
    io.to(room).emit('playerList', getPlayerList(lobbies, room));
    parejasEveryone(room, context);
  });

  socket.on('hoopSkip', () => {
    const lobby = lobbies[getCurrentRoom()];
    const player = lobby && lobby.players[socket.id];
    const shot = lobby && lobby.roundActive && hoopsShot(lobby, player);
    if (shot && shot.live) hoopsDone(socket, getCurrentRoom(), player.username, shot, null, context.saveSongs);
  });

  socket.on('puzzleMove', (slots) => {
    const room = getCurrentRoom();
    const board = myPuzzle();
    if (!board || !Array.isArray(slots) || slots.length !== PUZZLE_PIECES) return;
    const placed = slots.filter(id => id !== null);
    if (!placed.every(id => Number.isInteger(id) && id >= 0 && id < PUZZLE_PIECES) || new Set(placed).size !== placed.length) return;
    board.slots = slots;
    socket.to(room).emit('puzzleMove', { username: board.username, slots });
    if (!slots.every((id, k) => board.cut[id] === k)) return;
    const lobby = lobbies[room];
    const player = lobby.players[socket.id];
    board.solved = true;
    player.roundPoints = (player.roundPoints || 0) + PUZZLE_POINTS;
    player.score += PUZZLE_POINTS;
    io.to(room).emit('puzzleSolved', { username: board.username });
    io.to(room).emit('sqrrrMessage', { message: `${nameHtml(player.name)} ha resuelto el puzzle. +${PUZZLE_POINTS}`, isBold: true });
    io.to(room).emit('playerList', getPlayerList(lobbies, room));
    puzzleEveryone(room, context);
  });

  const myImpostor = (phase) => {
    const lobby = lobbies[getCurrentRoom()];
    const round = lobby && lobby.roundActive && lobby.impostor;
    const username = getLoggedInUsername();
    return round && round.phase === phase && here(lobby, username) && round.order.some(seat => seat.username === username) ? { lobby, round, username } : {};
  };

  socket.on('impostorWord', (word) => {
    const { lobby, round, username } = myImpostor('words');
    if (!round || typeof word !== 'string' || round.words[username]) return;
    const clean = word.trim().split(/\s+/)[0].slice(0, IMPOSTOR_LETTERS);
    if (!clean) return;
    if (spoils(clean, username === round.who ? round.other : lobby.currentSong)) return socket.emit('impostorNo');
    round.words[username] = clean;
    for (const [id, player] of Object.entries(lobby.players)) io.to(id).emit('impostorReady', player.username === username ? { username, word: clean } : { username });
    impostorMove(getCurrentRoom(), context, round);
  });

  socket.on('impostorVote', (target) => {
    const { round, username } = myImpostor('vote');
    if (!round || target === username || !round.order.some(seat => seat.username === target)) return;
    round.votes[username] = target;
    io.to(getCurrentRoom()).emit('impostorVoted', { username });
    impostorMove(getCurrentRoom(), context, round);
  });

  socket.on('vgmSnow', (data) => {
    const room = getCurrentRoom();
    const username = getLoggedInUsername();
    if (!room || !username || !data) return;
    socket.to(room).volatile.emit('vgmSnow', { username, r: Math.max(0, Math.min(150, +data.r || 0)) });
  });

  let lastSnowThrow = 0;
  socket.on('vgmSnowThrow', (data) => {
    const room = getCurrentRoom();
    const username = getLoggedInUsername();
    if (!room || !username || !data || Date.now() - lastSnowThrow < 300) return;
    lastSnowThrow = Date.now();
    const within = (v, limit) => Math.max(-limit, Math.min(limit, +v || 0));
    socket.to(room).emit('vgmSnowThrow', { username, id: +data.id || 0, x: within(data.x, 4000), y: within(data.y, 4000), vx: within(data.vx, 3000), vy: within(data.vy, 3000), r: Math.max(4, Math.min(150, +data.r || 0)) });
  });

  socket.on('vgmSnowHit', (data) => {
    const room = getCurrentRoom();
    const username = getLoggedInUsername();
    if (!room || !username || !data) return;
    const within = (v, limit) => Math.max(-limit, Math.min(limit, +v || 0));
    socket.to(room).emit('vgmSnowHit', {
      username, id: +data.id || 0, hits: within(data.hits, 9), dead: !!data.dead,
      x: within(data.x, 4000), y: within(data.y, 4000), vx: within(data.vx, 6000), vy: within(data.vy, 6000),
      tx: within(data.tx, 4000), ty: within(data.ty, 4000), r: Math.max(4, Math.min(150, +data.r || 0))
    });
  });

  socket.on('joinVGM', () => {
    const loggedInUsername = getLoggedInUsername();
    if (!loggedInUsername) {
      socket.emit('error', 'Please log in first');
      return;
    }

    const user = users[loggedInUsername];
    const playerName = user.username;
    setPlayerName(playerName);

    if (!lobbies[VGM_ROOM]) {
      lobbies[VGM_ROOM] = createLobby(VGM_ROOM);
    }

    const lobby = lobbies[VGM_ROOM];

    let restoredScore = 0;
    let restoredStreak = 0;
    let restoredHintPoints = 4;

    const savedData = savedPlayerScores.get(loggedInUsername);
    if (savedData && (Date.now() - savedData.savedAt) < SCORE_EXPIRY_MS) {
      restoredScore = savedData.score;
      restoredStreak = savedData.streak;
      restoredHintPoints = savedData.hintPoints;
      savedPlayerScores.delete(loggedInUsername);
    } else if (savedData) {
      savedPlayerScores.delete(loggedInUsername);
    }

    lobby.players[socket.id] = {
      name: playerName,
      username: loggedInUsername,
      profilePicture: user.profilePicture,
      score: restoredScore,
      hintPoints: restoredHintPoints,
      usedHintThisRound: false,
      guessedGame: false,
      gotSuperSonic: false,
      streak: restoredStreak,
      afk: !!(savedData && savedData.afk),
      away: !!(savedData && savedData.afk),
      fontSettings: { size: 13, color: '#000000', nameColor: '#0000ff', effect: 'none' },
      closeGuesses: []
    };
    if (savedData && lobby.roundActive && savedData.round === lobby.roundStartTime) Object.assign(lobby.players[socket.id], savedData.state);

    socket.join(VGM_ROOM);
    setCurrentRoom(VGM_ROOM);

    const bomb = lobby.roundActive && lobby.bomb ? bombView(lobby.bomb) : null;
    const impostor = lobby.roundActive && lobby.impostor ? impostorView(lobby, loggedInUsername) : null;
    socket.emit('vgmJoined', {
      roomCode: VGM_ROOM,
      playerName,
      roundActive: lobby.roundActive,
      autoPlayActive: lobby.autoPlayActive,
      roundNumber: lobby.roundNumber,
      currentAudioToken: impostor ? impostor.token : lobby.currentAudioToken || null,
      roundStartTime: bomb ? Date.now() - bomb.at : impostor ? Date.now() - impostor.time + impostor.left : lobby.roundStartTime,
      roundDuration: impostor ? impostor.time : lobby.roundDuration,
      recordTime: lobby.roundActive && !impostor && !lobby.hoops && !lobby.rasca && !lobby.parejas ? recordTime(records, lobby.currentSong, lobby.backwards) : null,
      backwards: lobby.roundActive && !!lobby.backwards,
      speaker: lobby.roundActive && lobby.speaker ? { ...lobby.speaker, elapsed: Date.now() - lobby.roundStartTime } : null,
      scratch: lobby.roundActive && lobby.scratch || null,
      puzzle: lobby.roundActive && lobby.puzzle ? puzzleView(lobby.puzzle, Date.now() - lobby.roundStartTime) : null,
      bomb,
      impostor,
      hoops: lobby.roundActive && lobby.hoops ? hoopsView(lobby, loggedInUsername) : null,
      rasca: lobby.roundActive && lobby.rasca ? rascaView(lobby) : null,
      parejas: lobby.roundActive && lobby.parejas ? parejasView(lobby, loggedInUsername) : null,
      guessed: !!lobby.players[socket.id].guessedGame,
      paused: !!lobby.paused,
      coverThumb: lobby.roundActive ? lobby.coverThumb || null : null,
      serverTime: Date.now()
    });

    io.to(VGM_ROOM).emit('playerList', getPlayerList(lobbies, VGM_ROOM));
    io.to(VGM_ROOM).emit('minigameVotes', minigameTally(lobby, !!lobby.minigameDue));
    io.emit('vgmPresence', presence());
    io.to(VGM_ROOM).emit('chatMessage', { system: true, message: `${playerName} se ha unido!` });

    const roomHistory = chatHistory.filter(msg => msg.roomCode === VGM_ROOM);
    socket.emit('chatHistory', roomHistory);
  });

  socket.on('lastCall', (n) => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const lobby = lobbies[currentRoom];
    const player = lobby.players[socket.id];
    n = Math.round(Number(n));
    if (!player || !(n >= 1 && n <= 20)) return;
    lobby.lastCall = { by: player.name, left: n };
    io.to(currentRoom).emit('sqrrrMessage', { message: `${nameHtml(player.name)} dice ${n} más y ya fr`, isBold: true });
  });

  socket.on('vgmPause', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const lobby = lobbies[currentRoom];
    const player = lobby.players[socket.id];
    if (!player || lobby.roundActive || !lobby.autoPlayActive) return;
    lobby.paused = !lobby.paused;
    lobby.countdownToken = (lobby.countdownToken || 0) + 1;
    io.to(currentRoom).emit('vgmPaused', { paused: lobby.paused, by: player.name });
    if (!lobby.paused) (lobby.upNext ? runCountdown : queueNext)(currentRoom, { ...context, lobbies }, 3);
  });

  socket.on('startRound', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;

    const lobby = lobbies[currentRoom];

    if (lobby.autoPlayActive || lobby.roundActive) {
      return;
    }

    lobby.autoPlayActive = true;
    io.to(currentRoom).emit('vgmStart');
    discord.announce('VGM!!!!!!! 🚨 https://www.sqrrr.com');
    startFirstRoundCountdown(currentRoom, { ...context, lobbies });
  });

  socket.on('updateFontSettings', (settings) => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    if (!player) return;

    player.fontSettings = {
      size: Math.min(64, Math.max(8, parseInt(settings.size) || 13)),
      color: settings.color || '#000000',
      nameColor: settings.nameColor || '#0000ff',
      effect: EFFECTS.has(settings.effect) ? settings.effect : 'none',
      font: FONTS.has(settings.font) ? settings.font : 'normal',
      mode: MODES.has(settings.mode) ? settings.mode : 'normal'
    };
  });

  const tell = message => socket.emit('gameChatMessage', { sender: 'SQRRR', message, profilePicture: null, fontSettings: SYS_FONT });
  const presence = () => ({ players: lobbies[VGM_ROOM] ? getPlayerList(lobbies, VGM_ROOM).map(p => ({ name: p.name, color: p.color })) : [] });
  socket.emit('vgmPresence', presence());

  socket.on('betInfo', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    const user = users[getLoggedInUsername()];
    if (!player || !user) return;
    socket.emit('betInfo', { coins: user.coins ?? 0, bet: player.bet || 0 });
  });

  socket.on('placeBet', (amount) => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    const user = users[getLoggedInUsername()];
    if (!player || !user) return;
    const n = Math.floor(Number(amount));
    if (player.bet) return tell(`Ya has metido ${player.bet} $qr al gamba`);
    if (!(n >= 10) || n > (user.coins ?? 0)) return tell('No tienes tantos $qr');
    user.coins -= n;
    saveUser(user.username);
    player.bet = n;
    io.to(currentRoom).emit('sqrrrMessage', { message: `${player.name} ha metido ${n} $qr al gamba`, isBold: true });
    socket.emit('betInfo', { coins: user.coins, bet: n });
  });

  socket.on('guess', (guess) => {
    if (typeof guess !== 'string') return;
    guess = guess.slice(0, 100);

    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;

    const lobby = lobbies[currentRoom];

    if (guess.trim().toLowerCase() === '/afk') {
      if (lobby.players[socket.id]) setAfk(currentRoom, context, lobby.players[socket.id]);
      return;
    }

    if (!lobby.roundActive || !lobby.currentSong) {
      const player = lobby.players[socket.id];
      if (!player) return;

      if (guess.trim().toLowerCase() === '/fail') {
        const allCloseGuesses = [];
        Object.values(lobby.players).forEach(p => {
          if (p.closeGuesses && p.closeGuesses.length > 0) {
            p.closeGuesses.forEach(g => {
              allCloseGuesses.push(`${p.name}: ${g}`);
            });
          }
        });

        if (allCloseGuesses.length > 0) {
          const guessesText = allCloseGuesses.join('\n');
          io.to(currentRoom).emit('gameChatMessage', {
            sender: 'SQRRR',
            message: `Fails XD\n${guessesText}`,
            profilePicture: null,
            fontSettings: { size: 13, color: '#666666', nameColor: '#0000ff', effect: 'none' }
          });
        } else {
          io.to(currentRoom).emit('gameChatMessage', {
            sender: 'SQRRR',
            message: 'No hubo fails esta ronda.',
            profilePicture: null,
            fontSettings: { size: 13, color: '#666666', nameColor: '#0000ff', effect: 'none' }
          });
        }
        return;
      }

      addToChatHistory(currentRoom, {
        sender: player.name,
        message: guess,
        type: 'chat'
      });

      io.to(currentRoom).emit('gameChatMessage', chatPayload(player, guess));
      return;
    }

    const player = lobby.players[socket.id];
    if (!player) return;

    if (player.away) {
      const secret = [lobby.currentSong, lobby.impostor && lobby.impostor.other, ...(lobby.puzzle ? lobby.puzzle.boards.map(board => board.song) : [])].some(song => spoils(guess, song));
      if (!secret) addToChatHistory(currentRoom, { sender: player.name, message: guess, type: 'chat' });
      (secret ? socket : io.to(currentRoom)).emit('gameChatMessage', chatPayload(player, guess));
      return;
    }

    if (lobby.bomb) {
      const bomb = lobby.bomb;
      const song = bomb.done ? null : bomb.song;
      const holding = !!song && !!bomb.litAt && bomb.holder === player.username;
      const right = !!song && matchesSong(guess, song);
      if (holding && right) return bombPass(currentRoom, context, bomb, player);
      const close = song ? Math.max(...[song.game, ...(song.aliases || [])].map(name => getCloseGuessPercentage(guess, name))) : 0;
      if (right || close > 0) {
        socket.emit('gameChatMessage', chatPayload(player, guess));
        if (holding) socket.emit('closeGuess', { guess, type: 'game', percentage: close, hint: closeHint(guess, song.game) });
        return;
      }
      addToChatHistory(currentRoom, { sender: player.name, message: guess, type: 'chat' });
      io.to(currentRoom).emit('gameChatMessage', chatPayload(player, guess));
      if (holding) socket.emit('guessResult', { correct: false, type: 'game' });
      return;
    }

    if (lobby.hoops || lobby.parejas) {
      addToChatHistory(currentRoom, { sender: player.name, message: guess, type: 'chat' });
      io.to(currentRoom).emit('gameChatMessage', chatPayload(player, guess));
      return;
    }

    if (lobby.rasca) {
      const secret = lobby.rasca.open && spoils(guess, lobby.currentSong);
      if (!secret) addToChatHistory(currentRoom, { sender: player.name, message: guess, type: 'chat' });
      (secret ? socket : io.to(currentRoom)).emit('gameChatMessage', chatPayload(player, guess));
      return;
    }

    if (lobby.impostor) {
      const secret = lobby.impostor.phase !== 'done' && [lobby.currentSong, lobby.impostor.other].some(song => spoils(guess, song));
      if (!secret) addToChatHistory(currentRoom, { sender: player.name, message: guess, type: 'chat' });
      (secret ? socket : io.to(currentRoom)).emit('gameChatMessage', chatPayload(player, guess));
      return;
    }

    const answering = !!lobby.puzzle && !!lobby.puzzle.answerAt;
    const building = !!lobby.puzzle && !answering;
    const songs = answering ? lobby.puzzle.boards.map(board => board.song) : [songOf(lobby, player)];
    const listening = lobby.speaker ? SPEAKER_LISTEN : answering ? lobby.puzzle.answerAt - lobby.roundStartTime : 0;
    if (!building && Date.now() - lobby.roundStartTime < listening) return;
    if (lobby.scratch && lobby.scratch.dj === player.username) return;
    const got = player.got || (player.got = []);
    const turn = answering ? Math.min(songs.length - 1, Math.floor((Date.now() - lobby.puzzle.answerAt) / PUZZLE_TURN)) : 0;
    const open = building ? [] : songs.filter((one, i) => !got.includes(one.id) && (!answering || i === turn || lobby.puzzle.boards[i].username === player.username));
    const song = open.find(one => matchesSong(guess, one));
    if (!song && songs.some(one => matchesSong(guess, one))) return socket.emit('gameChatMessage', chatPayload(player, guess));
    const timeSinceStart = roundClock(Date.now() - lobby.roundStartTime - listening);
    const isUltraSonico = !lobby.speaker && !lobby.scratch && !lobby.puzzle && timeSinceStart <= 2000;
    const isSuperSonico = !lobby.speaker && !lobby.scratch && !lobby.puzzle && timeSinceStart <= 4000 && !isUltraSonico;

    if (open.length) {
      if (song) {
        got.push(song.id);
        player.guessedGame = true;
        player.guessTime = timeSinceStart / 1000;
        const won = lobby.scratch ? SCRATCH_POINTS.find(([limit]) => timeSinceStart <= limit)[1] : lobby.backwards ? 2 : 1;
        player.roundPoints = (player.roundPoints || 0) + won;
        player.score += won;
        const spinner = lobby.scratch && Object.values(lobby.players).find(p => p.username === lobby.scratch.dj);
        if (spinner && !spinner.roundPoints) {
          spinner.roundPoints = player.roundPoints;
          spinner.score += player.roundPoints;
          io.to(currentRoom).emit('sqrrrMessage', { message: `${nameHtml(spinner.name)} gana +${player.roundPoints} por pinchar`, isBold: true });
        }

        let sonicType = null;
        if (isUltraSonico) {
          player.score += 2;
          player.gotSuperSonic = true;
          sonicType = 'ultra';
        } else if (isSuperSonico) {
          player.score += 1;
          player.gotSuperSonic = true;
          sonicType = 'super';
        }
        let sonicStep = null;
        if (sonicType) {
          const everyone = Object.values(lobby.players).filter(p => !p.away);
          lobby.sonicCount = (lobby.sonicCount || 0) + 1;
          sonicStep = everyone.length > 1 && everyone.every(p => p.guessedGame) ? 'all' : Math.min(lobby.sonicCount, 6);
        }

        const songKey = recordKey(song, lobby.backwards);
        const recordName = lobby.backwards ? 'récord al revés' : 'récord';
        const currentRecord = records[songKey];
        const isNewRecord = !lobby.speaker && !lobby.minecraft && !lobby.scratch && !lobby.puzzle && (!currentRecord || player.guessTime < currentRecord.time);

        if (isNewRecord) {
          const previousRecord = currentRecord ? { ...currentRecord } : null;

          records[songKey] = {
            player: player.name,
            time: player.guessTime,
            date: Date.now()
          };
          saveRecord(songKey);

          let recordMessage;
          if (previousRecord) {
            recordMessage = `El nuevo ${recordName} es de ${nameHtml(player.name)} con ${player.guessTime.toFixed(2)} segundos, mejorando el anterior récord de ${nameHtml(previousRecord.player)} con ${previousRecord.time.toFixed(2)} segundos!`;
          } else {
            recordMessage = `El nuevo ${recordName} es de ${nameHtml(player.name)} con ${player.guessTime.toFixed(2)} segundos!`;
          }

          io.to(currentRoom).emit('sqrrrMessage', {
            message: recordMessage,
            isRecord: true
          });

          io.to(currentRoom).emit('newRecord', {
            player: player.name,
            time: player.guessTime,
            previousPlayer: previousRecord ? previousRecord.player : null,
            previousTime: previousRecord ? previousRecord.time : null
          });
        }

        socket.emit('gameChatMessage', chatPayload(player, guess));

        io.to(currentRoom).emit('correctGuess', {
          playerName: player.name,
          type: 'game',
          sonicType: sonicType,
          sonicStep,
          timeElapsed: timeSinceStart / 1000
        });

        if (player.bet) {
          const win = player.bet * 2;
          player.bet = 0;
          const better = users[getLoggedInUsername()];
          if (better) {
            better.coins = (better.coins ?? 0) + win;
            saveUser(better.username);
            socket.emit('coinsEarned', { amount: win, total: better.coins });
          }
          io.to(currentRoom).emit('sqrrrMessage', { message: `${player.name} ha ganado ${win} $qr en el gamba`, isBold: true });
          socket.emit('betInfo', { coins: better ? better.coins : 0, bet: 0 });
        }

        socket.emit('guessResult', { correct: true, type: 'game', sonicType: sonicType, sonicStep, timeElapsed: timeSinceStart / 1000 });
        io.to(currentRoom).emit('playerList', getPlayerList(lobbies, currentRoom));

        socket.emit('roundComplete');

        const loggedInUser = getLoggedInUsername();
        if (loggedInUser && users[loggedInUser]) {
          let coinsEarned = 10;
          if (isUltraSonico) coinsEarned = 30;
          else if (isSuperSonico) coinsEarned = 20;

          users[loggedInUser].coins = (users[loggedInUser].coins ?? 1000) + coinsEarned;
          saveUser(loggedInUser);
          socket.emit('coinsEarned', { amount: coinsEarned, total: users[loggedInUser].coins });
        }
      } else {
        if (player.bet) {
          io.to(currentRoom).emit('sqrrrMessage', { message: `${player.name} ha perdido ${player.bet} $qr en el gamba`, isBold: true });
          player.bet = 0;
          socket.emit('betInfo', { coins: (users[getLoggedInUsername()] || {}).coins ?? 0, bet: 0 });
        }
        if (normalizeText(guess).includes('mairo')) {
          io.to(currentRoom).emit('gameChatMessage', chatPayload(player, guess));
          io.to(currentRoom).emit('gameChatMessage', {
            sender: 'SQRRR',
            message: `${player.name} es subnormal y no sabe escribir xDDDDD`,
            profilePicture: null,
            fontSettings: { size: 13, color: '#666666', nameColor: '#0000ff', effect: 'none' }
          });
        } else {
          const [closePercentage, near] = open.map(one => [Math.max(...[one.game, ...(one.aliases || [])].map(name => getCloseGuessPercentage(guess, name))), one]).sort((a, b) => b[0] - a[0])[0];
          if (closePercentage > 0) {
            if (!player.closeGuesses) player.closeGuesses = [];
            player.closeGuesses.push(guess);

            socket.emit('gameChatMessage', chatPayload(player, guess));
            socket.emit('closeGuess', { guess: guess, type: 'game', percentage: closePercentage, hint: closeHint(guess, near.game) });
          } else {
            const payload = chatPayload(player, guess);
            addToChatHistory(currentRoom, {
              id: payload.id,
              sender: player.name,
              message: guess,
              type: 'guess'
            });
            io.to(currentRoom).emit('gameChatMessage', payload);
            socket.emit('guessResult', { correct: false, type: 'game' });
          }
        }
      }
    } else {
      addToChatHistory(currentRoom, {
        sender: player.name,
        message: guess,
        type: 'chat'
      });
      io.to(currentRoom).emit('gameChatMessage', chatPayload(player, guess));
    }
  });

  socket.on('requestHint', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;

    const lobby = lobbies[currentRoom];
    if (!lobby.roundActive || !lobby.currentSong) return;

    const player = lobby.players[socket.id];
    if (!player || sitsOut(lobby, player)) return;

    if (player.bet) {
      socket.emit('hintResult', { success: false, reason: 'Con gamba no hay pista' });
      return;
    }

    if (player.usedHintThisRound) {
      socket.emit('hintResult', { success: false, reason: 'Ya has usado una pista en esta ronda' });
      return;
    }

    if (player.guessedGame) {
      socket.emit('hintResult', { success: false, reason: 'Ya has adivinado el juego' });
      return;
    }

    if (player.hintPoints < 4) {
      socket.emit('hintResult', { success: false, reason: `Necesitas 4 puntos de pista (tienes ${player.hintPoints})` });
      return;
    }

    player.hintPoints -= 4;
    player.usedHintThisRound = true;

    const hint = generateHint(songOf(lobby, player).game);
    socket.emit('hintResult', {
      success: true,
      hint: hint,
      hintPoints: player.hintPoints
    });

    io.to(currentRoom).emit('playerUsedHint', { playerName: player.name });
    io.to(currentRoom).emit('playerList', getPlayerList(lobbies, currentRoom));
  });

  socket.on('reportAudioDuration', (report) => {
    const { duration } = report || {};
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const lobby = lobbies[currentRoom];
    if (lobby.audioDuration === null && duration > 0) {
      lobby.audioDuration = duration;
      io.to(currentRoom).emit('audioDurationUpdate', { duration: duration });
    }
  });

  socket.on('voteExtend', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const lobby = lobbies[currentRoom];
    const player = lobby.players[socket.id];

    if (!player || player.away || !lobby.roundActive || lobby.isExtended || lobby.backwards || lobby.speaker || lobby.scratch || lobby.puzzle || lobby.bomb || lobby.impostor || lobby.hoops || lobby.rasca || lobby.parejas) return;

    const elapsed = Date.now() - lobby.roundStartTime;
    if (elapsed >= 22000) return;

    lobby.extendVotes.add(socket.id);

    const totalPlayers = Object.values(lobby.players).filter(p => !p.away).length;
    const votesNeeded = Math.ceil(totalPlayers / 2);
    const currentVotes = lobby.extendVotes.size;

    io.to(currentRoom).emit('gameChatMessage', {
      sender: 'SQRRR',
      message: `${player.name} ha votado para extender la canción. Votos: ${currentVotes}/${votesNeeded}`,
      profilePicture: null,
      fontSettings: { size: 13, color: '#666666', nameColor: '#0000ff', effect: 'none' }
    });

    io.to(currentRoom).emit('extendVotesUpdate', {
      votes: currentVotes,
      needed: votesNeeded,
      totalPlayers: totalPlayers
    });

    if (currentVotes >= votesNeeded && lobby.audioDuration) {
      lobby.isExtended = true;
      lobby.roundDuration = lobby.audioDuration;

      if (lobby.roundTimeout) {
        clearTimeout(lobby.roundTimeout);
      }

      const remaining = Math.max(0, lobby.audioDuration - elapsed);
      lobby.roundTimeout = setTimeout(() => {
        if (lobby.roundActive) {
          endRound(currentRoom, { ...context, lobbies });
        }
      }, remaining);

      io.to(currentRoom).emit('gameChatMessage', {
        sender: 'SQRRR',
        message: 'Canción extendida hasta el final',
        profilePicture: null,
        fontSettings: { size: 13, color: '#666666', nameColor: '#0000ff', effect: 'none' }
      });

      io.to(currentRoom).emit('roundExtended', { newDuration: lobby.audioDuration });
    }
  });

  socket.on('chatMessage', (message) => {
    if (typeof message !== 'string') return;
    message = message.slice(0, 100);

    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    if (!player) return;

    addToChatHistory(currentRoom, {
      sender: player.name,
      message: message,
      type: 'chat'
    });

    io.to(currentRoom).emit('gameChatMessage', chatPayload(player, message));
  });

  socket.on('deleteMessage', (id) => {
    const currentRoom = getCurrentRoom();
    const msg = sent.get(id);
    if (!currentRoom || !msg || msg.by !== getLoggedInUsername()) return;
    sent.delete(id);
    if (msg.file) fs.unlink(path.join(UPLOADS, msg.file), () => {});
    removeFromChatHistory(id);
    io.to(currentRoom).emit('messageDeleted', { id });
  });

  socket.on('tierVote', (vote) => {
    const { id, tier } = vote || {};
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const lobby = lobbies[currentRoom];
    const player = lobby.players[socket.id];
    const song = (lobby.lastSongs || []).find(last => last.id === Number(id));
    if (!player || !song || !TIERS.includes(tier)) return;
    song.tiers = song.tiers || {};
    song.tiers[player.name] = tier;
    if (context.saveSongs) context.saveSongs();
    const counts = {};
    for (const t of Object.values(song.tiers)) counts[t] = (counts[t] || 0) + 1;
    io.to(currentRoom).emit('tierVote', { id: song.id, tier, by: player.name, counts });
  });

  socket.on('songVote', (vote) => {
    const { id, type } = vote || {};
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const lobby = lobbies[currentRoom];
    const player = lobby.players[socket.id];
    const song = (lobby.lastSongs || []).find(last => last.id === Number(id));
    const v = song && lobby.songVotes && lobby.songVotes.get(song.id);
    if (!player || !v || !['up', 'down'].includes(type)) return;
    if (v[type].has(player.name)) return;
    v[type === 'up' ? 'down' : 'up'].delete(player.name);
    v[type].add(player.name);
    io.to(currentRoom).emit('songVote', { id: song.id, type, by: player.name, up: v.up.size, down: v.down.size });
  });

  socket.on('sendGif', (url) => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    if (!player || typeof url !== 'string' || !/^https:\/\/static\.klipy\.com\/[\w\/.-]+\.gif$/.test(url)) return;
    if (player.imgAt && Date.now() - player.imgAt < 3000) return;
    player.imgAt = Date.now();
    io.to(currentRoom).emit('gameChatMessage', chatPayload(player, '', { img: url }));
  });

  socket.on('sendImage', (data) => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    if (!player || typeof data !== 'string' || data.length > 420000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)) return;
    if (player.imgAt && Date.now() - player.imgAt < 3000) return;
    player.imgAt = Date.now();
    const name = `${crypto.randomBytes(8).toString('hex')}.jpg`;
    fs.writeFile(path.join(UPLOADS, name), Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'), err => {
      if (err) return;
      io.to(currentRoom).emit('gameChatMessage', chatPayload(player, '', { img: `/uploads/${name}` }));
    });
  });

  socket.on('sendInk', (data) => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    if (!player || typeof data !== 'string' || data.length > 60000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data)) return;
    if (player.inkAt && Date.now() - player.inkAt < 3000) return;
    player.inkAt = Date.now();
    io.to(currentRoom).emit('gameChatMessage', chatPayload(player, '', { ink: data }));
  });

  socket.on('sendNudge', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    if (!player) return;

    io.to(currentRoom).emit('nudgeReceived', {
      senderName: player.name
    });
  });

  socket.on('startTyping', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom || !lobbies[currentRoom]) return;
    const player = lobbies[currentRoom].players[socket.id];
    if (!player) return;

    if (!typingUsers[currentRoom]) {
      typingUsers[currentRoom] = new Map();
    }
    typingUsers[currentRoom].set(socket.id, player.name);

    socket.broadcast.to(currentRoom).emit('typingUpdate', {
      typing: Array.from(typingUsers[currentRoom].values())
    });
  });

  socket.on('stopTyping', () => {
    const currentRoom = getCurrentRoom();
    if (!currentRoom) return;
    if (typingUsers[currentRoom]) {
      typingUsers[currentRoom].delete(socket.id);
      io.to(currentRoom).emit('typingUpdate', {
        typing: Array.from(typingUsers[currentRoom].values())
      });
    }
  });

  return {
    handleDisconnect: () => {
      const currentRoom = getCurrentRoom();
      if (currentRoom && lobbies[currentRoom]) {
        const lobby = lobbies[currentRoom];
        const player = lobby.players[socket.id];

        if (typingUsers[currentRoom]) {
          typingUsers[currentRoom].delete(socket.id);
          io.to(currentRoom).emit('typingUpdate', {
            typing: Array.from(typingUsers[currentRoom].values())
          });
        }

        if (player) {
          remember(lobby, player);

          io.to(currentRoom).emit('chatMessage', {
            system: true,
            message: `${player.name} left the lobby.`
          });
          delete lobby.players[socket.id];
          departed(currentRoom, context, player);
          io.to(currentRoom).emit('playerList', getPlayerList(lobbies, currentRoom));
          if (currentRoom === VGM_ROOM) io.emit('vgmPresence', presence());
        }

        if (currentRoom === VGM_ROOM && Object.keys(lobby.players).length === 0) {
          vacate(lobby);
          clearChatHistoryForRoom(currentRoom);
        }

        if (currentRoom !== VGM_ROOM && Object.keys(lobby.players).length === 0) {
          clearChatHistoryForRoom(currentRoom);
          delete lobbies[currentRoom];
        }
      }
    },
    handleLeaveRoom: () => {
      const currentRoom = getCurrentRoom();
      if (currentRoom && lobbies[currentRoom]) {
        const lobby = lobbies[currentRoom];
        const player = lobby.players[socket.id];

        if (typingUsers[currentRoom]) {
          typingUsers[currentRoom].delete(socket.id);
          io.to(currentRoom).emit('typingUpdate', {
            typing: Array.from(typingUsers[currentRoom].values())
          });
        }

        if (player) {
          remember(lobby, player);

          io.to(currentRoom).emit('chatMessage', {
            system: true,
            message: `${player.name} ha salido.`
          });
          delete lobby.players[socket.id];
          departed(currentRoom, context, player);
          socket.leave(currentRoom);
          io.to(currentRoom).emit('playerList', getPlayerList(lobbies, currentRoom));
          if (currentRoom === VGM_ROOM) io.emit('vgmPresence', presence());
        }

        if (currentRoom === VGM_ROOM && Object.keys(lobby.players).length === 0) {
          vacate(lobby);
          clearChatHistoryForRoom(currentRoom);
        }

        if (currentRoom !== VGM_ROOM && Object.keys(lobby.players).length === 0) {
          clearChatHistoryForRoom(currentRoom);
          delete lobbies[currentRoom];
        }

        setCurrentRoom(null);
      }
    }
  };
}

module.exports = {
  init,
  setupHandlers,
  createLobby,
  createVGMPlayer,
  getPlayerList,
  VGM_ROOM,
  checkGuess,
  matchesSong,
  closeHint,
  getCloseGuessPercentage,
  normalizeText,
  generateHint
};
