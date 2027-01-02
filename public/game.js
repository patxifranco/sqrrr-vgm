import { timerManager, socketManager, audioManager, logger, escapeHtml } from './js/core/index.js';
import { vgmChat, mangle } from './js/games/vgm/chat.js';
import { vgmTimer } from './js/games/vgm/timer.js';
import { vgmPlayer } from './js/games/vgm/player.js';
import { vgmSpeaker } from './js/games/vgm/speaker.js';
import { vgmScratch } from './js/games/vgm/scratch.js';
import { vgmPuzzle } from './js/games/vgm/puzzle.js';
import { vgmBomb } from './js/games/vgm/bomb.js';
import { vgmImpostor } from './js/games/vgm/impostor.js';
import { vgmHoops } from './js/games/vgm/hoops.js';
import { vgmRasca } from './js/games/vgm/rasca.js';
import { vgmParejas } from './js/games/vgm/parejas.js';
import { windowControls } from './js/games/vgm/window-controls.js';
import { createHands } from './js/hands.js';
import { leaderboardUI } from './js/ui/leaderboard.js';
import { showCoinAnimation } from './js/ui/coin-animation.js';
import { shopUI } from './js/ui/shop.js';
import { cardAlbumUI } from './js/ui/card-album.js';

const socket = socketManager.connect();

window._sqrrrSocket = socket;

socket.on('loanCollectionNotice', (data) => {
  console.log('[PENALTY] Collection notice received:', data);
  showPenaltyPopup(data);
});

function showPenaltyPopup(data) {
  const overlay = document.getElementById('loan-collection-overlay');
  if (!overlay) return;

  const titleBar = overlay.querySelector('.title-bar-text');
  const messageEl = overlay.querySelector('.loan-collection-message');

  if (data.isPenalty) {
    titleBar.textContent = 'Benjamin Netanyahu - Confiscación';
    messageEl.innerHTML = `<strong>${data.penaltyReason}</strong><br><br>Se te han confiscado <strong>${data.actualDeduction.toLocaleString()}</strong> $qr.<br><br>Nuevo balance: <strong>${data.newBalance.toLocaleString()}</strong> $qr`;
  } else {
    titleBar.textContent = 'Benjamin Netanyahu - Cobro de Deudas';
    messageEl.innerHTML = `Israel ha deducido <span id="loan-total-due">${data.totalDue}</span>$ de tu cuenta con un 75%
      (<span id="loan-interest">${data.totalInterest}</span>$) de interes de tus <span id="loan-count">${data.loansCollected}</span> prestamos.`;
    document.getElementById('loan-new-balance').textContent = data.newBalance;
  }

  overlay.classList.add('active');

  const closeBtn = document.getElementById('loan-collection-close');
  const okBtn = document.getElementById('loan-collection-ok');
  const closePopup = () => overlay.classList.remove('active');

  closeBtn?.addEventListener('click', closePopup, { once: true });
  okBtn?.addEventListener('click', closePopup, { once: true });
}

const log = logger.scope('VGM');

audioManager.preload('notify', 'windows_xp_notify.mp3');
const christmas = document.documentElement.classList.contains('christmas');
audioManager.preload('logon', christmas ? 'christmas/logon.mp3' : 'windows_xp_logon.mp3');
audioManager.preload('logoff', 'windows_xp_logoff.mp3');
audioManager.preload('nudge', 'msn_nudge_sound.mp3');
audioManager.preload('correct', 'correct.mp3');
audioManager.preload('close', 'close.mp3');
audioManager.preload('backwards', 'al_reves.mp3');
audioManager.preload('speaker', 'speaker_game.mp3');
audioManager.preload('minecraft', 'minecraft_game.mp3');
audioManager.preload('scratch', 'al_reves.mp3');
audioManager.preload('puzzle', 'al_reves.mp3');
audioManager.preload('bomb', 'bomb_minigame.mp3');
audioManager.preload('secret', 'al_reves.mp3');
audioManager.preload('hoops', 'basketball_popup.mp3');
audioManager.preload('rasca', 'scratch_popup.mp3');
audioManager.preload('parejas', 'al_reves.mp3');
for (const step of [1, 2, 3, 4, 5, 6, 'all']) audioManager.preload(`supersonic${step}`, `supersonic_${step}.mp3`);
audioManager.preload('empezar', christmas ? 'christmas/start.mp3' : 'empezar.mp3');

function playNotifySound() {
  audioManager.play('notify', { volume: 0.6 });
}

function playLogonSound() {
  audioManager.play('logon', { volume: 0.2 });
}

function playLogoffSound() {
  audioManager.play('logoff', { volume: 0.2 });
}

function setupModalClose(modal, closeBtn) {
  closeBtn.addEventListener('click', () => modal.classList.remove('active'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('active');
  });
}

let currentUser = null;
let usersList = [];
let lastPlayerCount = 0;

const screens = {
  login: document.getElementById('login-screen'),
  hub: document.getElementById('hub-screen'),
  menu: document.getElementById('menu-screen'),
  lobby: document.getElementById('lobby-screen'),
  game: document.getElementById('game-screen'),
  vgmChoice: document.getElementById('vgm-choice-screen'),
  vgmAdd: document.getElementById('vgm-add-screen'),
  roundEnd: document.getElementById('round-end-screen'),
  drawingLobby: document.getElementById('drawing-lobby-screen'),
  drawingGame: document.getElementById('drawing-game-screen'),
  drawingResults: document.getElementById('drawing-results-screen')
};

const userSelect = document.getElementById('user-select');
const loginPassword = document.getElementById('login-password');
const loginAvatar = document.getElementById('login-avatar');
const loginBtn = document.getElementById('login-btn');
const loginError = document.getElementById('login-error');
const rememberMe = document.getElementById('remember-me');

const hubAvatar = document.getElementById('hub-avatar');
const hubUsername = document.getElementById('hub-username');
const hubUserInfo = document.getElementById('hub-user-info');
const hubLogoutBtn = document.getElementById('hub-logout-btn');
const hubAdminIndicator = document.getElementById('hub-admin-indicator');
const vgmBtn = document.getElementById('vgm-btn');

const userAvatar = document.getElementById('user-avatar');
const userDisplayName = document.getElementById('user-display-name');
const userInfoBtn = document.getElementById('user-info-btn');
const backToHubBtn = document.getElementById('back-to-hub-btn');
const adminIndicator = document.getElementById('admin-indicator');
const createLobbyBtn = document.getElementById('create-lobby-btn');
const roomCodeInput = document.getElementById('room-code-input');
const joinLobbyBtn = document.getElementById('join-lobby-btn');

const profileModal = document.getElementById('profile-modal');
const profileClose = document.getElementById('profile-close');
const profileAvatar = document.getElementById('profile-avatar');
const profileUsername = document.getElementById('profile-username');
const statGamesPlayed = document.getElementById('stat-games-played');
const statGamesGuessed = document.getElementById('stat-games-guessed');
const statSongsGuessed = document.getElementById('stat-songs-guessed');
const statSuperSonics = document.getElementById('stat-super-sonics');
const statTotalPoints = document.getElementById('stat-total-points');
const statHintsUsed = document.getElementById('stat-hints-used');
const mostGuessedGame = document.getElementById('most-guessed-game');
const currentPasswordInput = document.getElementById('current-password');
const newPasswordInput = document.getElementById('new-password');
const confirmPasswordInput = document.getElementById('confirm-password');
const passwordError = document.getElementById('password-error');
const passwordSuccess = document.getElementById('password-success');
const changePasswordBtn = document.getElementById('change-password-btn');

const adminSection = document.getElementById('admin-section');
const adminUserSelect = document.getElementById('admin-user-select');
const adminNewPassword = document.getElementById('admin-new-password');
const adminError = document.getElementById('admin-error');
const adminSuccess = document.getElementById('admin-success');
const adminResetBtn = document.getElementById('admin-reset-btn');

const playerProfilePopup = document.getElementById('player-profile-popup');
const popupProfileClose = document.getElementById('popup-profile-close');
const popupProfileAvatar = document.getElementById('popup-profile-avatar');
const popupProfileUsername = document.getElementById('popup-profile-username');
const popupStatGamesPlayed = document.getElementById('popup-stat-games-played');
const popupStatGamesGuessed = document.getElementById('popup-stat-games-guessed');
const popupStatSongsGuessed = document.getElementById('popup-stat-songs-guessed');
const popupStatSuperSonics = document.getElementById('popup-stat-super-sonics');
const popupStatTotalPoints = document.getElementById('popup-stat-total-points');
const popupStatHintsUsed = document.getElementById('popup-stat-hints-used');
const popupStatRecordsHeld = document.getElementById('popup-stat-records-held');
const popupMostGuessed = document.getElementById('popup-most-guessed');

const roomCodeDisplay = document.getElementById('room-code-display');
const playerList = document.getElementById('player-list');
const startGameBtn = document.getElementById('start-game-btn');
const chatMessages = document.getElementById('chat-messages');

const startRoundBtnGame = document.getElementById('start-round-btn-game');
const backToHubGame = document.getElementById('back-to-hub-game');

const gameRoomCode = document.getElementById('game-room-code');
const roundNumber = document.getElementById('round-number');
const timerFill = document.getElementById('timer-fill');
const timerText = document.getElementById('timer-text');
const gameStatus = document.getElementById('game-status');
const gameStatusValue = document.getElementById('game-status-value');
const songStatus = document.getElementById('song-status');
const songStatusValue = document.getElementById('song-status-value');
const guessInput = document.getElementById('guess-input');
const hintBtn = document.getElementById('hint-btn');
const hintFill = document.getElementById('hint-fill');
const hintPointsText = document.getElementById('hint-points-text');
const hintDisplay = document.getElementById('hint-display');
const gamePlayerList = document.getElementById('game-player-list');
const gameMessages = document.getElementById('game-messages');
const audioPlayer = document.getElementById('audio-player');
const volumeSlider = document.getElementById('volume-slider');
const voteExtendBtn = document.getElementById('vote-extend-btn');
const extendVotesDisplay = document.getElementById('extend-votes');
const nudgeBtn = document.getElementById('nudge-btn');

const NUDGE_COOLDOWN_MS = 2 * 60 * 1000;
let nudgeCooldownUntil = 0;

audioManager.setMainPlayer(audioPlayer);

vgmChat.init({
  container: gameMessages,
  emit: (event, data) => socket.emit(event, data),
  playSound: (name, opts) => audioManager.play(name, opts)
});

vgmTimer.init({
  timerFill,
  timerText,
  audioPlayer,
  volumeSlider,
  voteExtendBtn,
  onProgressUpdate: (percent) => updateProgressSegments(percent)
});

audioPlayer.addEventListener('error', (e) => {
  if (!audioPlayer.src || audioPlayer.src === '' || audioPlayer.src === window.location.href) {
    return;
  }
  addMsnMessage('SQRRR', `Error de audio: ${audioPlayer.error?.message || 'desconocido'}`, false);
});

const gameUserAvatar = document.getElementById('game-user-avatar');
const gameUserName = document.getElementById('game-user-name');
const gameStatusText = document.getElementById('game-status-text');

const revealFull = document.getElementById('reveal-full');
const finalPlayerList = document.getElementById('final-player-list');
const nextRoundBtn = document.getElementById('next-round-btn');
const backToLobbyBtn = document.getElementById('back-to-lobby-btn');

let currentRoom = null;
let roundStartTime = null;
let roundDuration = 25000;
let fullAudioDuration = null;
let guessedGame = false;
let hintPoints = 4;
let usedHintThisRound = false;
let roundActive = false;
let hasVotedExtend = false;
let fadeOutStarted = false;
let isExtended = false;
let countdownMessages = {};

let messageHistory = [];
let messageHistoryIndex = -1;
const MAX_MESSAGE_HISTORY = 20;

let userFontSize = localStorage.getItem('chatFontSize') || '13';
let userFontColor = localStorage.getItem('chatFontColor') || '#000000';
let userNameColor = localStorage.getItem('chatNameColor') || '#0000ff';
let userTextEffect = localStorage.getItem('chatTextEffect') || 'none';
let userFont = localStorage.getItem('chatFont') || 'normal';
let userMode = localStorage.getItem('chatMode') || 'normal';
let currentCorrectGame = null;
let currentCorrectSong = null;
let originalVolume = 1;

const documentListeners = {
  clickToPlay: null,
  fontPopupClose: null,
  emoticonPopupClose: null,
  gifPopupClose: null,
  lastPopupClose: null,
  dragMove: null,
  dragEnd: null,
  resizeMove: null,
  resizeEnd: null,
  windowFocus: null,
  visibilityChange: null
};

function cleanupDocumentListeners() {
  if (documentListeners.clickToPlay) {
    document.removeEventListener('click', documentListeners.clickToPlay);
    documentListeners.clickToPlay = null;
  }
  if (documentListeners.fontPopupClose) {
    document.removeEventListener('click', documentListeners.fontPopupClose);
    documentListeners.fontPopupClose = null;
  }
  if (documentListeners.emoticonPopupClose) {
    document.removeEventListener('click', documentListeners.emoticonPopupClose);
    documentListeners.emoticonPopupClose = null;
  }
  if (documentListeners.gifPopupClose) {
    document.removeEventListener('click', documentListeners.gifPopupClose);
    documentListeners.gifPopupClose = null;
  }
  if (documentListeners.lastPopupClose) {
    document.removeEventListener('click', documentListeners.lastPopupClose);
    documentListeners.lastPopupClose = null;
  }
  if (documentListeners.dragMove) {
    document.removeEventListener('mousemove', documentListeners.dragMove);
    documentListeners.dragMove = null;
  }
  if (documentListeners.dragEnd) {
    document.removeEventListener('mouseup', documentListeners.dragEnd);
    documentListeners.dragEnd = null;
  }
  if (documentListeners.resizeMove) {
    document.removeEventListener('mousemove', documentListeners.resizeMove);
    documentListeners.resizeMove = null;
  }
  if (documentListeners.resizeEnd) {
    document.removeEventListener('mouseup', documentListeners.resizeEnd);
    documentListeners.resizeEnd = null;
  }
  if (documentListeners.windowFocus) {
    window.removeEventListener('focus', documentListeners.windowFocus);
    documentListeners.windowFocus = null;
  }
  if (documentListeners.visibilityChange) {
    document.removeEventListener('visibilitychange', documentListeners.visibilityChange);
    documentListeners.visibilityChange = null;
  }
  log.info('Cleaned up document event listeners');
}

let currentScreen = null;

let hands = null;
function showScreen(screenName) {
  const previousScreen = currentScreen;
  if (hands && previousScreen === 'game' && screenName !== 'game') hands.clear();

  if (previousScreen === 'game' && screenName !== 'game') {
    timerManager.clearByPrefix('vgm-');
    socketManager.cleanupScope('vgm');
    cleanupDocumentListeners();
    document.dispatchEvent(new CustomEvent('vaMini', { detail: false }));
    vgmChat.hideStartButton();
    if (audioPlayer) {
      audioPlayer.pause();
      audioPlayer.src = '';
    }
    vgmSpeaker.stop();
    vgmScratch.stop();
    vgmPuzzle.stop();
    vgmBomb.stop();
    vgmImpostor.stop();
    vgmHoops.stop();
    vgmRasca.stop();
    vgmParejas.stop();
    log.info('Left VGM game, cleaned up timers, socket listeners, and document listeners');
  }

  if (previousScreen === 'roundEnd' && screenName !== 'roundEnd') {
    timerManager.clear('vgm-reveal');
  }

  Object.values(screens).forEach(screen => {
    if (screen) screen.classList.remove('active');
  });

  if (screens[screenName]) {
    screens[screenName].classList.add('active');
    currentScreen = screenName;
    if (hands && screenName === 'game') hands.fit();
    if (previousScreen !== screenName) document.title = screenName === 'game' ? 'SQRRR VGM' : 'SQRRR';
  }
}

const playerListCache = new WeakMap();

function updatePlayerList(players, listElement) {
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

  let cache = playerListCache.get(listElement);
  if (!cache) {
    cache = { elements: new Map(), order: [] };
    playerListCache.set(listElement, cache);
  }

  const currentIds = new Set(sortedPlayers.map(p => p.id || p.username));

  for (const [id, li] of cache.elements) {
    if (!currentIds.has(id)) {
      li.remove();
      cache.elements.delete(id);
    }
  }

  sortedPlayers.forEach((player, index) => {
    const playerId = player.id || player.username;
    let li = cache.elements.get(playerId);

    if (!li) {
      li = document.createElement('li');
      li.style.cursor = 'pointer';
      li.addEventListener('click', () => {
        socket.emit('getPlayerProfile', { username: player.username || player.name });
      });
      cache.elements.set(playerId, li);
    }

    const avatarSrc = player.profilePicture || 'profiles/default.svg';
    const hasStreak = player.streak > 0;
    const streakHtml = player.afk ? '<span class="player-afk">AFK</span>' : hasStreak ? `<span class="player-streak">Racha: ${player.streak}</span>` : '';
    li.classList.toggle('afk', !!player.afk);

    const newContent = `
      <img src="${avatarSrc}" class="player-avatar-small" alt="">
      <span class="player-name" style="color:${player.color || ''}">${escapeHtml(player.name)}</span>
      <span class="player-score">${player.score} pts</span>
      ${streakHtml}
    `;

    if (li.dataset.content !== newContent) {
      li.innerHTML = newContent;
      li.dataset.content = newContent;
    }

    const newBorder = player.guessedSong ? '3px solid #f39c12' :
                      player.guessedGame ? '3px solid #2ecc71' : '';
    if (li.style.borderLeft !== newBorder) {
      li.style.borderLeft = newBorder;
    }

    const currentChild = listElement.children[index];
    if (currentChild !== li) {
      if (currentChild) {
        listElement.insertBefore(li, currentChild);
      } else {
        listElement.appendChild(li);
      }
    }
  });
}

window.showScreen = showScreen;

function addMessage(container, message, className = '') {
  const p = document.createElement('p');
  p.className = className;
  p.textContent = message;
  container.appendChild(p);
  container.scrollTop = container.scrollHeight;
}

function addMsnMessage(sender, message, isSystem = false, options = {}) {
  vgmChat.addMsnMessage(sender, message, isSystem, options);
}

function addStartVGMButton() {
  vgmChat.addStartButton();
}

function updateProgressSegments(percent) {
  vgmPlayer.progress(percent);
}

function addCorrectGuessMessage(playerName, timeInSeconds, isGame, sonicType = null) {
  vgmChat.addCorrectGuess(playerName, timeInSeconds, isGame, sonicType);
}

function addSonicBonusMessage(playerName, sonicType, sonicStep) {
  vgmChat.addSonicBonus(playerName, sonicType, sonicStep);
}

function syncFontSettings() {
  vgmChat.setFontSettings({
    size: parseInt(userFontSize),
    color: userFontColor,
    nameColor: userNameColor,
    effect: userTextEffect
  });
}

syncFontSettings();

function startTimer(duration) {
  roundStartTime = Date.now();
  roundDuration = duration;
  fadeOutStarted = false;
  vgmTimer.start(duration);
}

function restoreVolume() {
  vgmTimer.restoreVolume();
}

function updateHintDisplay() {
  const percent = (hintPoints / 8) * 100;
  hintFill.style.width = percent + '%';
  hintPointsText.textContent = `${hintPoints}/4`;

  if (hintPoints >= 4 && !usedHintThisRound && !guessedGame && !activeBet) {
    hintBtn.disabled = false;
  } else {
    hintBtn.disabled = true;
  }
}

function resetRoundState() {
  guessedGame = false;
  usedHintThisRound = false;
  roundActive = false;
  hasVotedExtend = false;
  fadeOutStarted = false;
  isExtended = false;
  fullAudioDuration = null;
  vgmTimer.reset();
  restoreVolume();
  if (gameStatus) gameStatus.classList.remove('guessed');
  if (gameStatusValue) gameStatusValue.textContent = 'Sin adivinar';
  if (gameStatusText) gameStatusText.textContent = '';
  guessInput.value = '';
  guessInput.disabled = false;
  if (voteExtendBtn) {
    voteExtendBtn.disabled = false;
    voteExtendBtn.style.opacity = '1';
  }
  if (extendVotesDisplay) extendVotesDisplay.textContent = '0/0';
  if (hintDisplay) {
    hintDisplay.textContent = '';
    hintDisplay.style.display = 'none';
    hintDisplay.classList.remove('active');
  }
  updateHintDisplay();
}

function clearPasswordFields() {
  if (currentPasswordInput) currentPasswordInput.value = '';
  if (newPasswordInput) newPasswordInput.value = '';
  if (confirmPasswordInput) confirmPasswordInput.value = '';
  if (passwordError) passwordError.textContent = '';
  if (passwordSuccess) passwordSuccess.textContent = '';
  if (adminNewPassword) adminNewPassword.value = '';
  if (adminError) adminError.textContent = '';
  if (adminSuccess) adminSuccess.textContent = '';
}

function updateLoginAvatar() {
  const selectedUser = userSelect.value;
  if (selectedUser && usersList[selectedUser]) {
    loginAvatar.src = usersList[selectedUser].profilePicture || 'profiles/default.svg';
    const savedPasswords = JSON.parse(localStorage.getItem('savedPasswords') || '{}');
    if (savedPasswords[selectedUser]) {
      loginPassword.value = savedPasswords[selectedUser];
    } else {
      loginPassword.value = '';
    }
  } else {
    loginAvatar.src = 'profiles/default.svg';
    loginPassword.value = '';
  }
}

socket.emit('getUserList');

socket.on('userList', (users) => {
  usersList = users;
  userSelect.innerHTML = '<option value="">Selecciona tu cuenta pringao</option>';

  const sortedUsers = Object.keys(users).sort((a, b) => a.localeCompare(b));
  for (const username of sortedUsers) {
    const option = document.createElement('option');
    option.value = username;
    option.textContent = username;
    userSelect.appendChild(option);
  }

  const lastUser = localStorage.getItem('lastUser');
  if (lastUser && users[lastUser]) {
    userSelect.value = lastUser;
    updateLoginAvatar();
  }
});

userSelect.addEventListener('change', () => {
  updateLoginAvatar();
});

loginBtn.addEventListener('click', () => {
  const selectedUser = userSelect.value;
  const password = loginPassword.value;

  if (!selectedUser) {
    loginError.textContent = 'Selecciona tu cuenta';
    return;
  }

  if (!password) {
    loginError.textContent = 'Introduce tu contraseña';
    return;
  }

  loginError.textContent = '';

  if (rememberMe.checked) {
    localStorage.setItem('lastUser', selectedUser);
    const savedPasswords = JSON.parse(localStorage.getItem('savedPasswords') || '{}');
    savedPasswords[selectedUser] = password;
    localStorage.setItem('savedPasswords', JSON.stringify(savedPasswords));
  }

  socket.emit('login', { username: selectedUser, password: password });
});

socket.on('loginResult', ({ success, user, error }) => {
  if (success && reconnecting) {
    reconnecting = false;
    netToast.style.display = 'none';
    currentUser = user;
    if (currentScreen === 'game') { vgmChat.clear(); socket.emit('joinVGM'); }
    return;
  }
  if (success) {
    currentUser = user;
    window.currentUser = user;
    window.currentUsername = user.username;
    window.currentProfilePicture = user.profilePicture || 'profiles/default.svg';

    vgmChat.setCurrentUser(user);

    playLogonSound();

    hubAvatar.src = user.profilePicture || 'profiles/default.svg';
    hubUsername.textContent = user.username;

    userAvatar.src = user.profilePicture || 'profiles/default.svg';
    userDisplayName.textContent = user.username;

    if (user.isAdmin) {
      if (hubAdminIndicator) hubAdminIndicator.textContent = '[Admin]';
      if (adminIndicator) adminIndicator.textContent = '[Admin]';
    } else {
      if (hubAdminIndicator) hubAdminIndicator.textContent = '';
      if (adminIndicator) adminIndicator.textContent = '';
    }

    showScreen('hub');
  } else {
    loginError.textContent = error;
  }
});

socket.on('kicked', ({ reason }) => {
  socket.emit('leaveRoom');
  alert(reason);
  currentUser = null;
  showScreen('login');
});

vgmBtn.addEventListener('click', () => {
  showScreen('vgmChoice');
});
document.getElementById('vgm-play-btn').addEventListener('click', () => {
  socket.emit('joinVGM');
});
document.getElementById('vgm-add-btn').addEventListener('click', () => {
  showScreen('vgmAdd');
});
document.getElementById('vgm-choice-back').addEventListener('click', () => {
  showScreen('hub');
});
document.getElementById('vgm-choice-menu').addEventListener('click', () => {
  showScreen('hub');
});
socketManager.on('vgmPresence', ({ players }) => {
  const small = vgmBtn.querySelector('small');
  if (small) small.innerHTML = players.length ? 'Jugando: ' + players.map(p => `<b style="color:${p.color || '#333'}">${escapeHtml(p.name)}</b>`).join(', ') : 'Música de frikitones';
});
document.addEventListener('paste', (e) => {
  if (currentScreen !== 'game' || document.querySelector('.va-mini')) return;
  const file = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/'));
  if (!file) return;
  e.preventDefault();
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 640 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * scale));
    c.height = Math.max(1, Math.round(img.height * scale));
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    let data = c.toDataURL('image/jpeg', 0.8);
    if (data.length > 400000) data = c.toDataURL('image/jpeg', 0.55);
    URL.revokeObjectURL(img.src);
    socket.emit('sendImage', data);
  };
  img.src = URL.createObjectURL(file);
});
document.addEventListener('keydown', (e) => {
  if (currentScreen !== 'game') return;
  if (e.ctrlKey && !e.altKey && (e.key === 'g' || e.key === 'G')) { e.preventDefault(); if (gifBtn) gifBtn.click(); return; }
  if (e.ctrlKey && !e.altKey && (e.key === 'e' || e.key === 'E')) { e.preventDefault(); if (emoticonBtn) emoticonBtn.click(); return; }
  if (e.key === 'Escape') {
    for (const p of [fontPopup, betPopup, inkPopup, emoticonPopup, lastPopup]) if (p) p.style.display = 'none';
    if (gifPopup) closeGifs();
    return;
  }
  const a = document.activeElement;
  if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
  if (e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1) return;
  if (document.querySelector('.va-mini') || !document.getElementById('va-dlg').hidden) return;
  guessInput.focus();
});
document.getElementById('game-add-song-btn').addEventListener('click', () => {
  document.dispatchEvent(new CustomEvent('vaMini', { detail: true }));
});
document.addEventListener('showScreen', (e) => {
  showScreen(e.detail);
});

backToHubBtn.addEventListener('click', () => {
  showScreen('hub');
});

hubLogoutBtn.addEventListener('click', () => {
  playLogoffSound();
  socket.emit('logout');
  currentUser = null;
  currentRoom = null;
  showScreen('login');
});

hubUserInfo.addEventListener('click', () => {
  if (currentUser) {
    socket.emit('getPlayerProfile', { username: currentUser.username });
  }
});

userInfoBtn.addEventListener('click', () => {
  socket.emit('getProfile');
  profileModal.classList.add('active');
  clearPasswordFields();
});

setupModalClose(profileModal, profileClose);

setupModalClose(playerProfilePopup, popupProfileClose);

socket.on('playerProfileData', ({ user, recordsHeld }) => {
  if (!user) return;

  popupProfileAvatar.src = user.profilePicture || 'profiles/default.svg';
  popupProfileUsername.textContent = user.username;

  const stats = user.stats || {};
  popupStatGamesPlayed.textContent = stats.gamesPlayed || 0;
  popupStatGamesGuessed.textContent = stats.gamesGuessed || 0;
  popupStatSongsGuessed.textContent = stats.songsGuessed || 0;
  popupStatSuperSonics.textContent = stats.superSonics || 0;
  popupStatTotalPoints.textContent = stats.totalPoints || 0;
  popupStatHintsUsed.textContent = stats.hintsUsed || 0;
  if (popupStatRecordsHeld) popupStatRecordsHeld.textContent = recordsHeld || 0;

  const gameHistory = stats.gameHistory || {};
  const entries = Object.entries(gameHistory);
  if (entries.length > 0) {
    const sorted = entries.sort((a, b) => b[1] - a[1]);
    popupMostGuessed.textContent = `${sorted[0][0]} (${sorted[0][1]}x)`;
  } else {
    popupMostGuessed.textContent = 'Ninguno todavia';
  }

  playerProfilePopup.classList.add('active');
});

socket.on('profileData', ({ user, users }) => {
  profileAvatar.src = user.profilePicture || 'profiles/default.svg';
  profileUsername.textContent = user.username;

  const stats = user.stats || {};
  statGamesPlayed.textContent = stats.gamesPlayed || 0;
  statGamesGuessed.textContent = stats.gamesGuessed || 0;
  statSongsGuessed.textContent = stats.songsGuessed || 0;
  statSuperSonics.textContent = stats.superSonics || 0;
  statTotalPoints.textContent = stats.totalPoints || 0;
  statHintsUsed.textContent = stats.hintsUsed || 0;

  const gameHistory = stats.gameHistory || {};
  let maxGame = null;
  let maxCount = 0;
  for (const [game, count] of Object.entries(gameHistory)) {
    if (count > maxCount) {
      maxCount = count;
      maxGame = game;
    }
  }

  if (maxGame) {
    mostGuessedGame.textContent = `${maxGame} (${maxCount} times)`;
  } else {
    mostGuessedGame.textContent = 'No games guessed yet';
  }

  if (user.isAdmin && users) {
    adminSection.style.display = 'block';
    adminUserSelect.innerHTML = '<option value="">Select user...</option>';
    users.forEach(u => {
      if (u !== user.username) {
        const option = document.createElement('option');
        option.value = u;
        option.textContent = u;
        adminUserSelect.appendChild(option);
      }
    });
  } else {
    adminSection.style.display = 'none';
  }
});

changePasswordBtn.addEventListener('click', () => {
  const current = currentPasswordInput.value;
  const newPwd = newPasswordInput.value;
  const confirm = confirmPasswordInput.value;

  passwordError.textContent = '';
  passwordSuccess.textContent = '';

  if (!current || !newPwd || !confirm) {
    passwordError.textContent = 'Please fill in all fields';
    return;
  }

  if (newPwd !== confirm) {
    passwordError.textContent = 'New passwords do not match';
    return;
  }

  if (newPwd.length < 4) {
    passwordError.textContent = 'Password must be at least 4 characters';
    return;
  }

  socket.emit('changePassword', { currentPassword: current, newPassword: newPwd });
});

socket.on('passwordChangeResult', ({ success, error }) => {
  if (success) {
    passwordSuccess.textContent = 'Password changed successfully';
    currentPasswordInput.value = '';
    newPasswordInput.value = '';
    confirmPasswordInput.value = '';
  } else {
    passwordError.textContent = error;
  }
});

adminResetBtn.addEventListener('click', () => {
  const targetUser = adminUserSelect.value;
  const newPwd = adminNewPassword.value;

  adminError.textContent = '';
  adminSuccess.textContent = '';

  if (!targetUser) {
    adminError.textContent = 'Please select a user';
    return;
  }

  if (!newPwd || newPwd.length < 4) {
    adminError.textContent = 'Password must be at least 4 characters';
    return;
  }

  socket.emit('adminResetPassword', { targetUsername: targetUser, newPassword: newPwd });
});

socket.on('adminResetResult', ({ success, error }) => {
  if (success) {
    adminSuccess.textContent = 'Password reset successfully';
    adminNewPassword.value = '';
    adminUserSelect.value = '';
  } else {
    adminError.textContent = error;
  }
});

createLobbyBtn.addEventListener('click', () => {
  if (!currentUser) {
    alert('Please log in first');
    return;
  }
  socket.emit('createLobby', currentUser.username);
});

joinLobbyBtn.addEventListener('click', () => {
  if (!currentUser) {
    alert('Please log in first');
    return;
  }

  const roomCode = roomCodeInput.value.trim().toUpperCase();

  if (roomCode.length !== 4) {
    alert('Please enter a 4-letter room code');
    return;
  }

  socket.emit('joinLobby', { roomCode, name: currentUser.username });
});

roomCodeInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') joinLobbyBtn.click();
});

startGameBtn.addEventListener('click', () => {
  socket.emit('startRound');
});

if (startRoundBtnGame) {
  startRoundBtnGame.addEventListener('click', () => {
    socket.emit('startRound');
  });
}

if (backToHubGame) {
  backToHubGame.addEventListener('click', () => {
    audioPlayer.pause();
    audioPlayer.currentTime = 0;
    audioPlayer.src = '';
    timerManager.clearByPrefix('vgm-');
    roundActive = false;
    gameMessages.innerHTML = '';

    socket.emit('leaveRoom');
    currentRoom = null;
    showScreen('hub');
  });
}

function requestHint() {
  socket.emit('requestHint');
}

function submitGuess() {
  const guess = guessInput.value.trim();
  if (guess) {
    if (guess === '?') {
      guessInput.value = '';
      requestHint();
      return;
    }

    rememberGuess(guess);

    socket.emit('guess', guess);
    guessInput.value = '';
  }
}

function rememberGuess(guess) {
  if (messageHistory.length === 0 || messageHistory[0] !== guess) {
    messageHistory.unshift(guess);
    if (messageHistory.length > MAX_MESSAGE_HISTORY) {
      messageHistory.pop();
    }
  }
  messageHistoryIndex = -1;
}

function recallGuess(e, input) {
  if (!input.value) messageHistoryIndex = -1;
  if ((e.key === 'ArrowUp' || e.key === 'Tab') && messageHistory.length > 0) {
    e.preventDefault();
    if (messageHistoryIndex < messageHistory.length - 1) {
      messageHistoryIndex++;
      input.value = messageHistory[messageHistoryIndex];
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }
  else if (e.key === 'ArrowDown' && messageHistory.length > 0) {
    e.preventDefault();
    if (messageHistoryIndex > 0) {
      messageHistoryIndex--;
      input.value = messageHistory[messageHistoryIndex];
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (messageHistoryIndex === 0) {
      messageHistoryIndex = -1;
      input.value = '';
    }
  }
}
vgmHoops.memory = { remember: rememberGuess, recall: recallGuess };

guessInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    submitGuess();
  }
  else recallGuess(e, guessInput);
});

hintBtn.addEventListener('click', requestHint);

if (voteExtendBtn) {
  voteExtendBtn.addEventListener('click', () => {
    if (!hasVotedExtend && !vgmTimer.isFading() && roundActive) {
      socket.emit('voteExtend');
      hasVotedExtend = true;
      voteExtendBtn.disabled = true;
      voteExtendBtn.style.opacity = '0.5';
    }
  });
}

if (volumeSlider) {
  volumeSlider.addEventListener('input', () => {
    audioPlayer.volume = volumeSlider.value / 100;
    originalVolume = audioPlayer.volume;
    vgmTimer.setOriginalVolume(audioPlayer.volume);
  });
}

if (nudgeBtn) {
  nudgeBtn.addEventListener('click', () => {
    const now = Date.now();
    if (now < nudgeCooldownUntil) {
      return;
    }
    socket.emit('sendNudge');
    nudgeCooldownUntil = now + NUDGE_COOLDOWN_MS;
    nudgeBtn.disabled = true;
    setTimeout(() => {
      nudgeBtn.disabled = false;
    }, NUDGE_COOLDOWN_MS);
  });
}

nextRoundBtn.addEventListener('click', () => {
  resetRoundState();
  showScreen('game');
  socket.emit('startRound');
});

backToLobbyBtn.addEventListener('click', () => {
  resetRoundState();
  showScreen('lobby');
});

socketManager.on('lobbyCreated', ({ roomCode, playerName }) => {
  currentRoom = roomCode;
  roomCodeDisplay.textContent = roomCode;
  gameRoomCode.textContent = roomCode;
  showScreen('lobby');
});

socketManager.on('lobbyJoined', ({ roomCode, playerName }) => {
  currentRoom = roomCode;
  roomCodeDisplay.textContent = roomCode;
  gameRoomCode.textContent = roomCode;
  showScreen('lobby');
});

socketManager.on('vgmJoined', ({ roomCode, playerName, roundActive: isRoundActive, autoPlayActive: isAutoPlayActive, roundNumber: currentRoundNum, currentAudioToken, roundStartTime: serverRoundStartTime, roundDuration: serverRoundDuration, recordTime, backwards, speaker, scratch, puzzle, bomb, impostor, hoops, rasca, parejas, guessed, paused }) => {
  currentRoom = roomCode;
  gameRoomCode.textContent = 'VGM';
  lastPlayerCount = 0;

  if (currentUser) {
    gameUserAvatar.src = currentUser.profilePicture || 'profiles/default.svg';
    gameUserName.textContent = currentUser.username;
  }

  resetRoundState();
  vgmSpeaker.stop();
  vgmScratch.stop();
  vgmPuzzle.stop();
  vgmBomb.stop();
  vgmImpostor.stop();
  vgmHoops.stop();
  vgmRasca.stop();
  vgmParejas.stop();

  showScreen('game');
  sendFontSettings();

  if (isRoundActive && currentAudioToken) {
    roundActive = true;
    roundNumber.textContent = currentRoundNum;

    const elapsed = Date.now() - serverRoundStartTime;
    const remaining = serverRoundDuration - elapsed;

    if (remaining > 0) {
      vgmChat.setBackwards(!!backwards);
      vgmPlayer.start({ duration: serverRoundDuration, recordTime, backwards: !!backwards, open: !!bomb });
      if ((backwards || speaker || scratch || puzzle || bomb || impostor || hoops || rasca || parejas) && voteExtendBtn) {
        voteExtendBtn.disabled = true;
        voteExtendBtn.style.opacity = '0.5';
      }
      audioPlayer.src = scratch || puzzle || bomb || hoops || rasca || parejas || !currentAudioToken ? '' : `/audio-stream/${currentAudioToken}`;
      audioPlayer.currentTime = elapsed / 1000;
      audioPlayer.play().catch(() => {});
      vgmSpeaker.start(speaker, audioPlayer);
      vgmScratch.start(scratch, `/audio-stream/${currentAudioToken}`, audioPlayer, currentUser && currentUser.username);
      vgmPuzzle.start(puzzle, audioPlayer, currentUser && currentUser.username);
      vgmBomb.start(bomb, audioPlayer, currentUser && currentUser.username);
      vgmImpostor.start(impostor, audioPlayer, currentUser && currentUser.username);
      vgmHoops.start(hoops, audioPlayer, currentUser);
      vgmRasca.start(rasca, audioPlayer, currentUser);
      vgmParejas.start(parejas, audioPlayer, currentUser);

      roundStartTime = serverRoundStartTime;
      roundDuration = serverRoundDuration;
      startTimer(serverRoundDuration);

      addMsnMessage('SQRRR', 'Te has unido a una ronda en progreso', false);
      if (guessed) {
        guessedGame = true;
        if (gameStatus) gameStatus.classList.add('guessed');
        if (gameStatusValue) gameStatusValue.textContent = 'Correcto';
        hintBtn.disabled = true;
      }
    }
  } else if (isAutoPlayActive) {
    addMsnMessage('SQRRR', 'Bienvenido a SQRRR VGM. Esperando siguiente ronda...', false);
    vgmPausedState = !!paused;
    if (paused) addMsnMessage('SQRRR', 'El VGM está en pausa <button class="vgm-pause" title="Pausa">&#x25B6;</button>', false, { isBold: true });
  } else {
    addMsnMessage('SQRRR', 'Bienvenido a SQRRR VGM', false);
    window.showStartButtonAfterHistory = true;
  }
});

socketManager.on('playerList', (players) => {
  if (players.length > lastPlayerCount && lastPlayerCount > 0) {
    playNotifySound();
  }
  lastPlayerCount = players.length;

  updatePlayerList(players, playerList);
  updatePlayerList(players, gamePlayerList);
  if (hands) hands.keep(players.map(p => p.username));

  const me = players.find(p => p.id === socket.id);
  document.getElementById('vgm-stage').classList.toggle('afk', !!(me && me.away));
  if (me && me.hintPoints !== undefined) {
    hintPoints = me.hintPoints;
    updateHintDisplay();
  }
});

socketManager.on('chatMessage', ({ system, message }) => {
  addMessage(chatMessages, message, system ? 'system-message' : '');
});

vgmSpeaker.report = score => socketManager.emit('vgmSpeakerScore', score);
vgmScratch.send = deck => socketManager.emit('vgmScratch', deck);
socketManager.on('vgmScratch', deck => vgmScratch.follow(deck));
vgmPuzzle.send = (name, data) => socketManager.emit(name, data);
socketManager.on('puzzleDrag', hold => vgmPuzzle.drag(hold));
socketManager.on('puzzleMove', state => vgmPuzzle.move(state));
socketManager.on('puzzleSolved', state => vgmPuzzle.solved(state));
socketManager.on('puzzleDone', () => vgmPuzzle.done());
socketManager.on('puzzleResult', ({ html, duration }) => {
  roundDuration = duration;
  vgmTimer.setDuration(duration);
  vgmPlayer.setDuration(duration);
  const show = (i, strip) => {
    const div = sqrrrSays(html[i]);
    if (strip) div.querySelector('.puzzle-turn').insertBefore(strip, div.querySelector('.speaker-ask'));
    vgmChat.append(div);
  };
  if (!vgmPuzzle.result(show)) html.forEach((turn, i) => show(i));
});
socketManager.on('bombSong', (view) => {
  vgmBomb.song(view);
  startTimer(roundDuration);
});
socketManager.on('bombPass', ({ username, name, game, time, sonicType, sonicStep }) => {
  vgmBomb.pass({ username, game });
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = `<span class="${sonicType ? `rainbow-horizontal${sonicType === 'ultra' ? ' ultra-msg' : ''}` : 'correct-guess-msg'}"></span>`;
  div.firstChild.textContent = `${name} ha adivinado ${game} en ${time.toFixed(2)} segundos`;
  vgmChat.append(div);
  audioManager.play(sonicType ? `supersonic${sonicStep || 1}` : 'correct', { volume: 0.8 });
});
socketManager.on('bombBoom', hit => vgmBomb.boom(hit));
socketManager.on('bombOut', gone => vgmBomb.out(gone));
socketManager.on('bombWin', best => vgmBomb.win(best));
vgmImpostor.send = (name, data) => socketManager.emit(name, data);
vgmHoops.send = (name, data) => socketManager.emit(name, data);
vgmHoops.pointers = () => hands ? hands.others() : [];
socketManager.on('hoopBall', ball => vgmHoops.ball(ball));
socketManager.on('hoopBusy', who => vgmHoops.busy(who));
socketManager.on('hoopMiss', ({ hint }) => {
  vgmHoops.miss(hint);
  if (hint) audioManager.play('close', { volume: 0.8 });
});
socketManager.on('hoopSong', view => vgmHoops.song(view));
vgmRasca.send = (name, data) => socketManager.emit(name, data);
vgmParejas.send = (name, data) => socketManager.emit(name, data);
socketManager.on('parejasDone', (result) => {
  vgmParejas.done(result);
  if (result.won) audioManager.play('correct', { volume: 0.8 });
});
socketManager.on('rascaCard', (view) => {
  restoreVolume();
  vgmRasca.card(view);
  vgmPlayer.setDuration(view.time);
  startTimer(view.time);
});
socketManager.on('rascaEnd', (result) => {
  vgmTimer.stop();
  restoreVolume();
  vgmRasca.end(result);
  if (currentUser && result.username === currentUser.username) audioManager.play('correct', { volume: 0.8 });
});
socketManager.on('rascaMiss', ({ hint }) => {
  vgmRasca.miss(hint);
  if (hint) audioManager.play('close', { volume: 0.8 });
});
socketManager.on('hoopDone', (result) => {
  vgmHoops.done(result);
  const div = sqrrrSays('<b></b>');
  div.querySelector('b').textContent = result.right ? `Has adivinado ${result.game} en ${result.time.toFixed(2)} segundos` : `Era ${result.game} - ${result.song}`;
  vgmChat.append(div);
  if (result.right) audioManager.play('correct', { volume: 0.8 });
});
socketManager.on('impostorReady', who => vgmImpostor.ready(who));
socketManager.on('impostorNo', () => vgmImpostor.refuse());
socketManager.on('impostorVoted', who => vgmImpostor.voted(who));
socketManager.on('impostorWords', ({ words, time }) => {
  vgmImpostor.words({ words });
  vgmPlayer.setDuration(time);
  startTimer(time);
});
socketManager.on('impostorResult', ({ time, ...result }) => {
  vgmImpostor.result(result);
  vgmPlayer.setDuration(time);
  startTimer(time);
});
const roundPops = { backwards: document.getElementById('backwards-pop'), speaker: document.getElementById('speaker-pop'), minecraft: document.getElementById('minecraft-pop'), scratch: document.getElementById('scratch-pop'), puzzle: document.getElementById('puzzle-pop'), bomb: document.getElementById('bomb-pop'), secret: document.getElementById('secret-pop'), hoops: document.getElementById('hoops-pop'), rasca: document.getElementById('rasca-pop'), parejas: document.getElementById('parejas-pop') };
let roundPopTimer = null;
socketManager.on('roundIntro', ({ kind, duration = 4000, dj }) => {
  const pop = roundPops[kind];
  if (!pop) return;
  if (dj) pop.querySelector('span').textContent = currentUser && dj === currentUser.username ? 'Eres el DJ. Gira el vinilo con el ratón' : `Pincha ${dj}. Adivina el juego`;
  clearTimeout(roundPopTimer);
  for (const el of Object.values(roundPops)) el.hidden = true;
  pop.style.setProperty('--t', `${duration}ms`);
  void pop.offsetWidth;
  pop.hidden = false;
  audioManager.play(kind, { volume: 0.5 });
  roundPopTimer = setTimeout(() => { pop.hidden = true; }, duration);
});

document.getElementById('minigame-btn').addEventListener('click', () => socketManager.emit('voteMinigame'));
socketManager.on('minigameVotes', ({ votes, needed, due }) => {
  document.getElementById('minigame-votes').textContent = due ? '\u2713' : `${votes}/${needed}`;
});

function sqrrrSays(html) {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body"><span class="msg-sender sqrrr-msg">SQRRR dice:</span><br>${html}</div>`;
  return div;
}

socketManager.on('speakerAnswer', ({ html }) => {
  vgmSpeaker.hush();
  vgmChat.append(sqrrrSays(html));
});

socketManager.on('songReveal', (reveal) => {
  vgmChat.reveal(reveal);
});

socketManager.on('roundStart', ({ roundNumber: num, audioToken, duration, recordTime, backwards, speaker, scratch, puzzle, bomb, impostor, hoops, rasca, parejas }) => {
  log.info(`Round ${num} starting`);
  document.title = `SQRRR VGM · Ronda ${num}`;
  vgmPausedState = false;
  clearCountdowns();
  vgmChat.hideStartButton();
  resetRoundState();
  roundActive = true;
  roundNumber.textContent = num;
  showScreen('game');

  if (startRoundBtnGame) startRoundBtnGame.disabled = true;

  if (currentUser) {
    gameUserAvatar.src = currentUser.profilePicture || 'profiles/default.svg';
    gameUserName.textContent = currentUser.username;
  }

  vgmChat.setBackwards(!!backwards);
  vgmPlayer.start({ duration, recordTime, backwards: !!backwards, open: !!bomb });
  if ((backwards || speaker || scratch || puzzle || bomb || impostor || hoops || rasca || parejas) && voteExtendBtn) {
    voteExtendBtn.disabled = true;
    voteExtendBtn.style.opacity = '0.5';
  }

  audioPlayer.src = scratch || puzzle || bomb || hoops || rasca || parejas ? '' : `/audio-stream/${audioToken}`;
  audioPlayer.currentTime = 0;
  vgmSpeaker.start(speaker, audioPlayer);
  vgmScratch.start(scratch, `/audio-stream/${audioToken}`, audioPlayer, currentUser && currentUser.username);
  vgmPuzzle.start(puzzle, audioPlayer, currentUser && currentUser.username);
  vgmBomb.start(bomb, audioPlayer, currentUser && currentUser.username);

  audioPlayer.onloadedmetadata = () => {
    const audioDurationMs = audioPlayer.duration * 1000;
    socket.emit('reportAudioDuration', { duration: audioDurationMs });
  };

  audioManager.resume();

  startTimer(duration);
  if (!document.activeElement?.closest('.va-mini')) guessInput.focus();
  vgmImpostor.start(impostor, audioPlayer, currentUser && currentUser.username);
  vgmHoops.start(hoops, audioPlayer, currentUser);
  vgmRasca.start(rasca, audioPlayer, currentUser);
  vgmParejas.start(parejas, audioPlayer, currentUser);
});

documentListeners.clickToPlay = (e) => {
  if (roundActive && audioPlayer.paused && audioPlayer.src &&
      !e.target.closest('button') && !e.target.closest('input') && !e.target.closest('textarea')) {
    audioPlayer.play().catch(() => {});
  }
};
document.addEventListener('click', documentListeners.clickToPlay);

socketManager.on('guessResult', ({ correct, type, sonicType, sonicStep, timeElapsed }) => {
  if (correct) {
    const time = timeElapsed || ((Date.now() - roundStartTime) / 1000);

    if (type === 'game') {
      guessedGame = true;
      if (gameStatus) gameStatus.classList.add('guessed');
      if (gameStatusValue) gameStatusValue.textContent = 'Correcto';
      if (gameStatusText) gameStatusText.textContent = '';
      guessInput.classList.add('pulse');
      hintBtn.disabled = true;
      if (hintDisplay) hintDisplay.classList.remove('active');

      addCorrectGuessMessage(currentUser.username, time, true, sonicType);

      if (sonicType) {
        addSonicBonusMessage(currentUser.username, sonicType, sonicStep);
      } else {
        audioManager.play('correct', { volume: 0.8 });
      }
    }
  } else {
    guessInput.classList.add('shake');
  }

  setTimeout(() => {
    guessInput.classList.remove('pulse', 'shake');
  }, 500);
});

socketManager.on('roundComplete', () => {
});

socketManager.on('correctGuess', ({ playerName, type, sonicType, sonicStep, timeElapsed }) => {
  if (currentUser && playerName !== currentUser.username) {
    const time = timeElapsed || ((Date.now() - roundStartTime) / 1000);
    addCorrectGuessMessage(playerName, time, type === 'game', sonicType);

    if (sonicType) {
      addSonicBonusMessage(playerName, sonicType, sonicStep);
    }
  }
});

socketManager.on('hintResult', ({ success, hint, hintPoints: newPoints, reason }) => {
  if (success) {
    hintPoints = newPoints;
    usedHintThisRound = true;
    updateHintDisplay();
    addFrameMessage(hint);
  } else {
    addMsnMessage('SQRRR', reason, false);
  }
});

socketManager.on('playerUsedHint', ({ playerName }) => {
  if (currentUser && playerName !== currentUser.username) {
    addMsnMessage('', `${playerName} ha usado una pista`, true);
  }
});

socketManager.on('roundEnd', ({ correctGame, correctSong, players }) => {
  log.info('Round ended', { correctGame, correctSong });
  vgmTimer.stop();
  vgmChat.setBackwards(false);
  roundActive = false;
  audioManager.pause();

  updateProgressSegments(100);

  currentCorrectGame = correctGame;
  currentCorrectSong = correctSong;
  vgmChat.setCorrectAnswer(correctGame, correctSong);
  vgmPlayer.stop(`${correctGame} - ${correctSong}`);
  vgmSpeaker.stop();
  vgmScratch.stop();
  vgmPuzzle.stop();
  vgmBomb.stop();
  vgmImpostor.stop();
  vgmHoops.stop();
  vgmRasca.stop();
  vgmParejas.stop();

  updatePlayerList(players, gamePlayerList);

  hintBtn.disabled = true;
  if (gameStatusText) gameStatusText.textContent = '';

  if (startRoundBtnGame) startRoundBtnGame.disabled = false;
});

socketManager.on('sqrrrMessage', ({ message, isBold, isRecord }) => {
  if (message.startsWith('nos bem0')) vgmChat.release();
  if (isRecord) {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    div.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body"><span class="msg-sender sqrrr-msg">SQRRR dice:</span><br><span class="msg-text record-text">${message}</span></div>`;
    vgmChat.append(div);
  } else {
    addMsnMessage('SQRRR', message, false, { isBold: isBold });
  }

  if (message.startsWith('No hay canciones')) {
    clearCountdowns();
    vgmChat.addStartButton();
  }
  if (message.startsWith('nos bem0')) vgmChat.scroll();
});

socketManager.on('coinsEarned', ({ amount, total }) => {
  showCoinAnimation(amount);
  log.info(`Earned ${amount} $qr, total: ${total}`);
});

function clearCountdowns() {
  for (const d of Object.values(countdownMessages)) d.remove();
  countdownMessages = {};
}
socketManager.on('gameOver', () => {
  vgmPausedState = false;
  clearCountdowns();
  vgmChat.addStartButton();
});
socketManager.on('vgmStart', () => {
  audioManager.play('empezar', { volume: 0.5 });
});
let vgmPausedState = false;
socketManager.on('vgmPaused', ({ paused }) => {
  vgmPausedState = paused;
  for (const b of gameMessages.querySelectorAll('.vgm-pause')) b.innerHTML = paused ? '&#x25B6;' : '&#x23F8;';
  if (!paused) return;
  for (const d of Object.values(countdownMessages)) {
    const fill = d.querySelector('.xp-bar-fill');
    const w = getComputedStyle(fill).width;
    fill.style.transition = 'none';
    fill.style.width = w;
    d.querySelector('.xp-copy-time').textContent = 'Pausado';
  }
});
socketManager.on('sqrrrCountdown', ({ id, seconds, total = 5 }) => {
  let countdownDiv = countdownMessages[id];
  if (!countdownDiv) {
    clearCountdowns();
    countdownDiv = document.createElement('div');
    countdownDiv.className = 'chat-msg countdown-msg';
    countdownDiv.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body"><span class="msg-sender sqrrr-msg">SQRRR dice:</span><br>
      <div class="window xp-copy">
        <div class="title-bar"><div class="title-bar-text">Copiando...</div><div class="title-bar-controls"><button aria-label="Close"></button></div></div>
        <div class="window-body">
          <div class="xp-copy-anim"><i class="xp-folder"></i><span class="xp-papers"><b></b><b></b><b></b></span><i class="xp-folder"></i></div>
          <div class="xp-copy-name"><span>Cargando siguiente canción</span><span class="xp-copy-right"><button class="vgm-pause" title="Pausa">${vgmPausedState ? '&#x25B6;' : '&#x23F8;'}</button><span class="xp-copy-time"><b>5</b> s</span></span></div>
          <div class="xp-bar"><div class="xp-bar-fill"></div></div>
        </div>
      </div></div>`;
    vgmChat.pin(countdownDiv);
    countdownMessages[id] = countdownDiv;
    const fill = countdownDiv.querySelector('.xp-bar-fill');
    fill.style.width = `${(total - seconds) / total * 100}%`;
    requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.transition = `width ${seconds}s linear`; fill.style.width = '100%'; }));
  }
  const num = countdownDiv.querySelector('.xp-copy-time b');
  if (num) num.textContent = seconds;
  vgmChat.scroll();
});

function burst(el, type) {
  const r = el.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'burst-layer';
  document.body.appendChild(layer);
  const up = type === 'up';
  const colors = up ? ['#e53935', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#fb8c00'] : ['#333', '#555', '#777', '#999'];
  const bits = Array.from({ length: up ? 28 : 12 }, () => {
    const i = document.createElement('i');
    i.style.background = colors[Math.floor(Math.random() * colors.length)];
    layer.appendChild(i);
    const a = -Math.PI / 2 + (Math.random() - 0.5) * (up ? 1.6 : 0.6);
    const sp = up ? 260 + Math.random() * 260 : 40 + Math.random() * 60;
    return { el: i, x: r.left + r.width / 2, y: r.top + r.height / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (up ? 1 : -1), rot: Math.random() * 360, vr: (Math.random() - 0.5) * 720 };
  });
  const t0 = performance.now();
  let last = t0;
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const b of bits) {
      b.vy += 900 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
      b.el.style.transform = `translate(${b.x}px, ${b.y}px) rotate(${b.rot}deg)`;
    }
    if (now - t0 < 1800) requestAnimationFrame(step); else layer.remove();
  };
  requestAnimationFrame(step);
}
function showCover(src) {
  const o = document.createElement('div');
  o.className = 'cover-zoom';
  const img = document.createElement('img');
  img.src = src.replace('/mqdefault.jpg', '/hqdefault.jpg').replace('/thumbs/', '/');
  img.onerror = () => { if (img.src !== src) img.src = src; };
  o.appendChild(img);
  document.body.appendChild(o);
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
  o.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
}
gameMessages.addEventListener('click', (e) => {
  const pb = e.target.closest('.vgm-pause');
  if (pb) return socket.emit('vgmPause');
  const del = e.target.closest('.msg-del');
  if (del) return socket.emit('deleteMessage', del.closest('.chat-msg').dataset.msg);
  const tv = e.target.closest('.tier-vote');
  if (tv) return socket.emit('tierVote', { id: +tv.closest('.reveal-tiers').dataset.song, tier: tv.dataset.tier });
  const cover = e.target.closest('.reveal-cover, .chat-img');
  if (cover) return showCover(cover.src);
  const wrong = e.target.closest('.mc-wrong');
  if (wrong) {
    wrong.disabled = true;
    return socket.emit('vgmCoverWrong');
  }
  const edit = e.target.closest('.reveal-edit');
  if (edit) return document.dispatchEvent(new CustomEvent('vaEdit', { detail: { id: +edit.dataset.id, game: edit.dataset.game, song: edit.dataset.name, aliases: edit.dataset.aliases } }));
  const b = e.target.closest('.vote-up, .vote-down');
  if (!b) return;
  socket.emit('songVote', { id: +b.closest('.reveal-votes').dataset.song, type: b.classList.contains('vote-up') ? 'up' : 'down' });
});
socketManager.on('songVote', ({ id, type, up, down }) => {
  const box = gameMessages.querySelector(`.reveal-votes[data-song="${id}"]`);
  if (!box) return;
  box.querySelector('.vote-up b').textContent = up;
  box.querySelector('.vote-down b').textContent = down;
  burst(box.querySelector(type === 'up' ? '.vote-up' : '.vote-down'), type);
});

socketManager.on('gameChatMessage', ({ sender, message, profilePicture, fontSettings, ...rest }) => {
  addMsnMessage(sender, message, false, { senderFontSettings: fontSettings, profilePicture, mine: !!currentUser && sender === currentUser.username, ...rest });
});

socketManager.on('messageDeleted', ({ id }) => {
  vgmChat.removeMessage(id);
});

socketManager.on('tierVote', ({ id, tier, by, counts }) => {
  const box = gameMessages.querySelector(`.reveal-tiers[data-song="${id}"]`);
  if (!box) return;
  for (const b of box.querySelectorAll('.tier-vote')) {
    b.querySelector('b').textContent = counts[b.dataset.tier] || '';
    if (currentUser && by === currentUser.username) b.classList.toggle('mine', b.dataset.tier === tier);
  }
});

const inkBtn = document.getElementById('ink-btn');
const inkPopup = document.getElementById('ink-popup');
const inkCanvas = document.getElementById('ink-canvas');
const inkCtx = inkCanvas.getContext('2d');
let inking = false;
let inkDirty = false;
inkCtx.lineWidth = 2.5;
inkCtx.lineCap = 'round';
inkCtx.lineJoin = 'round';
const inkPos = (e) => {
  const r = inkCanvas.getBoundingClientRect();
  return [(e.clientX - r.left) * inkCanvas.width / r.width, (e.clientY - r.top) * inkCanvas.height / r.height];
};
const inkClear = () => { inkCtx.clearRect(0, 0, inkCanvas.width, inkCanvas.height); inkDirty = false; };
inkCanvas.addEventListener('pointerdown', (e) => {
  inking = true;
  inkDirty = true;
  inkCtx.strokeStyle = userFontColor;
  inkCtx.beginPath();
  inkCtx.moveTo(...inkPos(e));
  inkCanvas.setPointerCapture(e.pointerId);
});
inkCanvas.addEventListener('pointermove', (e) => {
  if (!inking) return;
  inkCtx.lineTo(...inkPos(e));
  inkCtx.stroke();
});
inkCanvas.addEventListener('pointerup', () => { inking = false; });
inkBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  inkPopup.style.display = inkPopup.style.display === 'none' ? 'block' : 'none';
});
document.getElementById('ink-clear').addEventListener('click', inkClear);
document.getElementById('ink-send').addEventListener('click', () => {
  if (!inkDirty) return;
  socket.emit('sendInk', inkCanvas.toDataURL('image/png'));
  inkClear();
  inkPopup.style.display = 'none';
});
const betBtn = document.getElementById('bet-btn');
const betPopup = document.getElementById('bet-popup');
const betSlider = document.getElementById('bet-slider');
const betAmount = document.getElementById('bet-amount');
const betSend = document.getElementById('bet-send');
const betInfo = document.getElementById('bet-info');
let activeBet = false;
betBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const open = betPopup.style.display === 'none';
  betPopup.style.display = open ? 'block' : 'none';
  if (open) socket.emit('betInfo');
});
betSlider.addEventListener('input', () => { betAmount.textContent = `${betSlider.value} $qr`; });
betSend.addEventListener('click', () => {
  socket.emit('placeBet', +betSlider.value);
  betPopup.style.display = 'none';
});
socketManager.on('betInfo', ({ coins, bet }) => {
  const max = Math.floor(coins / 10) * 10;
  betSlider.max = Math.max(10, max);
  betSlider.value = Math.min(+betSlider.value || 10, Math.max(10, max));
  betAmount.textContent = `${betSlider.value} $qr`;
  betInfo.textContent = bet ? `Ya has metido ${bet} $qr` : `Tienes ${coins} $qr`;
  betSlider.disabled = betSend.disabled = !!bet || max < 10;
  activeBet = !!bet;
  updateHintDisplay();
});
document.addEventListener('click', (e) => {
  if (!inkPopup.contains(e.target) && !inkBtn.contains(e.target)) inkPopup.style.display = 'none';
  if (!betPopup.contains(e.target) && !betBtn.contains(e.target)) betPopup.style.display = 'none';
});

socketManager.on('nudgeReceived', () => {
  audioManager.play('nudge', { volume: 0.1 });
  const gameScreen = document.getElementById('game-screen');
  if (gameScreen) {
    gameScreen.classList.add('msn-shake');
    setTimeout(() => {
      gameScreen.classList.remove('msn-shake');
    }, 500);
  }
});

function addFrameMessage(mask) {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  const cells = [...(mask || '')].map(ch => ch === ' ' ? '<i class="hint-gap"></i>' : `<span class="hint-cell${ch === '*' ? ' miss' : ''}">${escapeHtml(ch)}</span>`).join('');
  div.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body"><span class="msg-sender sqrrr-msg">SQRRR dice:</span><br><div class="hint-frame">${cells}</div></div>`;
  vgmChat.append(div);
}
socketManager.on('closeGuess', ({ guess, type, percentage, hint }) => {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  const cells = [...(hint || '')].map(ch => ch === ' ' ? '<i class="hint-gap"></i>' : `<span class="hint-cell${ch === '*' ? ' miss' : ''}">${escapeHtml(ch)}</span>`).join('');
  div.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body"><span class="msg-sender sqrrr-msg">SQRRR dice:</span><br><div class="hint-frame">${cells}</div></div>`;
  vgmChat.append(div);

  audioManager.play('close', { volume: 0.8 });
});

socketManager.on('easterEgg', ({ type, message }) => {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = `<img class="msg-avatar" src="jovani.png" alt=""><div class="msg-body"><span class="msg-sender sqrrr-msg">SQRRR dice:</span><br><span class="msg-system">${escapeHtml(message)}</span></div>`;
  vgmChat.append(div);
});

socketManager.on('newRecord', ({ player, time, previousPlayer, previousTime }) => {
  vgmPlayer.setRecord(time);
});

socketManager.on('audioDurationUpdate', ({ duration }) => {
  fullAudioDuration = duration;
});

socketManager.on('extendVotesUpdate', ({ votes, needed, totalPlayers }) => {
  if (extendVotesDisplay) {
    extendVotesDisplay.textContent = `${votes}/${needed}`;
  }
});

socketManager.on('roundExtended', ({ newDuration }) => {
  isExtended = true;
  roundDuration = newDuration;
  vgmTimer.setDuration(newDuration);
  vgmPlayer.setDuration(newDuration);
  vgmTimer.restoreVolume();
  if (voteExtendBtn) {
    voteExtendBtn.disabled = true;
    voteExtendBtn.style.opacity = '0.5';
  }
  addMsnMessage('SQRRR', 'La ronda se ha extendido hasta el final de la canción', false);
});

socketManager.on('chatHistory', (history) => {
  history.forEach(msg => {
    if (msg.type === 'guess') {
      addMsnMessage(msg.sender, msg.message, false, { id: msg.id, mine: !!currentUser && msg.sender === currentUser.username });
    } else if (msg.type === 'system') {
      addMsnMessage(msg.sender, msg.message, false, { isBold: true });
    }
  });

  if (window.showStartButtonAfterHistory) {
    window.showStartButtonAfterHistory = false;
    addStartVGMButton();
  }
});

socket.on('error', (message) => {
  alert(message);
});

socket.on('connect', () => {
  log.info('Connected to server');
  socket.emit('getUserList');
  if (reconnecting && currentUser) socket.emit('loginSimple', { username: currentUser.username });
});

let reconnecting = false;
const netToast = document.getElementById('net-toast');
socket.on('disconnect', () => {
  log.warn('Disconnected from server');
  if (!currentUser) return;
  reconnecting = true;
  netToast.style.display = 'block';
});

const fontBtn = document.getElementById('font-btn');
const fontPopup = document.getElementById('font-popup');
const fontSizeSelect = document.getElementById('font-size-select');
const fontColorInput = document.getElementById('font-color-input');
const nameColorInput = document.getElementById('name-color-input');
const fontEffectSelect = document.getElementById('font-effect-select');
const fontFamilySelect = document.getElementById('font-family-select');
const fontModeSelect = document.getElementById('font-mode-select');
fontFamilySelect.value = userFont;
fontModeSelect.value = userMode;

if (fontSizeSelect) fontSizeSelect.value = userFontSize;
if (fontColorInput) fontColorInput.value = userFontColor;
if (nameColorInput) nameColorInput.value = userNameColor;
if (fontEffectSelect) fontEffectSelect.value = userTextEffect;

const fontPreview = document.getElementById('font-preview');
function renderFontPreview() {
  const text = guessInput.value.trim() || 'ieeepa xDD';
  const fs = { size: parseInt(userFontSize), color: userFontColor, nameColor: userNameColor, effect: userTextEffect, font: userFont, mode: userMode };
  fontPreview.replaceChildren(vgmChat.buildMessage(currentUser ? currentUser.username : 'Yo', mangle(text, userMode), false, { senderFontSettings: fs }));
}
if (fontBtn) {
  fontBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (fontPopup) {
      fontPopup.style.display = fontPopup.style.display === 'none' ? 'block' : 'none';
      if (fontPopup.style.display !== 'none') renderFontPreview();
    }
  });
}
guessInput.addEventListener('input', () => { if (fontPopup && fontPopup.style.display !== 'none') renderFontPreview(); });
document.addEventListener('click', (e) => {
  if (fontPopup && fontPopup.style.display !== 'none' && !fontPopup.contains(e.target) && !fontBtn.contains(e.target)) fontPopup.style.display = 'none';
});

function sendFontSettings() {
  socket.emit('updateFontSettings', {
    size: userFontSize,
    color: userFontColor,
    nameColor: userNameColor,
    effect: userTextEffect,
    font: userFont,
    mode: userMode
  });
}
function applyFontSettings() {
    userFontSize = fontSizeSelect.value;
    userFontColor = fontColorInput.value;
    userNameColor = nameColorInput.value;
    userTextEffect = fontEffectSelect.value;
    userFont = fontFamilySelect.value;
    userMode = fontModeSelect.value;
    localStorage.setItem('chatFont', userFont);
    localStorage.setItem('chatMode', userMode);

    localStorage.setItem('chatFontSize', userFontSize);
    localStorage.setItem('chatFontColor', userFontColor);
    localStorage.setItem('chatNameColor', userNameColor);
    localStorage.setItem('chatTextEffect', userTextEffect);

    syncFontSettings();

    sendFontSettings();
    renderFontPreview();
}
for (const el of [fontSizeSelect, fontColorInput, nameColorInput, fontEffectSelect, fontFamilySelect, fontModeSelect]) el.addEventListener('change', applyFontSettings);

const emoticonBtn = document.getElementById('emoticon-btn');
const emoticonPopup = document.getElementById('emoticon-popup');

if (emoticonBtn) {
  emoticonBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (emoticonPopup) {
      emoticonPopup.style.display = emoticonPopup.style.display === 'none' ? 'block' : 'none';
    }
  });
}

if (emoticonPopup) {
  emoticonPopup.addEventListener('click', (e) => {
    if (e.target.tagName === 'IMG' && e.target.dataset.code) {
      const code = e.target.dataset.code;
      if (guessInput) {
        const start = guessInput.selectionStart;
        const end = guessInput.selectionEnd;
        const text = guessInput.value;
        guessInput.value = text.substring(0, start) + code + text.substring(end);
        guessInput.focus();
        guessInput.setSelectionRange(start + code.length, start + code.length);
      }
      emoticonPopup.style.display = 'none';
    }
  });
}

documentListeners.emoticonPopupClose = (e) => {
  if (emoticonPopup && !emoticonPopup.contains(e.target) && !emoticonBtn?.contains(e.target)) {
    emoticonPopup.style.display = 'none';
  }
};
document.addEventListener('click', documentListeners.emoticonPopupClose);

const lastBtn = document.getElementById('last-btn');
const lastPopup = document.getElementById('last-popup');
const lastSlider = document.getElementById('last-slider');
const lastAmount = document.getElementById('last-amount');
const lastSend = document.getElementById('last-send');
if (lastBtn) {
  lastBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    lastPopup.style.display = lastPopup.style.display === 'none' ? 'block' : 'none';
  });
  lastSlider.addEventListener('input', () => { lastAmount.textContent = `${lastSlider.value} más`; });
  lastSend.addEventListener('click', () => {
    socket.emit('lastCall', +lastSlider.value);
    lastPopup.style.display = 'none';
  });
  documentListeners.lastPopupClose = (e) => {
    if (!lastPopup.contains(e.target) && !lastBtn.contains(e.target)) lastPopup.style.display = 'none';
  };
  document.addEventListener('click', documentListeners.lastPopupClose);
}

const gifBtn = document.getElementById('gif-btn');
const gifPopup = document.getElementById('gif-popup');
const gifSearch = document.getElementById('gif-search');
const gifGrid = document.getElementById('gif-grid');
let gifTimer = null;
let gifSeq = 0;
function closeGifs() {
  gifPopup.style.display = 'none';
  if (!gifSearch.value) return;
  clearTimeout(gifTimer);
  gifSeq++;
  gifSearch.value = '';
  gifGrid.innerHTML = '';
}
async function loadGifs(q) {
  const seq = ++gifSeq;
  gifGrid.innerHTML = '<div class="gif-empty">Buscando...</div>';
  try {
    const list = await (await fetch('/api/gifs?q=' + encodeURIComponent(q))).json();
    if (seq !== gifSeq) return;
    gifGrid.replaceChildren(...list.map(g => {
      const img = document.createElement('img');
      img.src = g.p;
      img.dataset.url = g.u;
      img.loading = 'lazy';
      return img;
    }));
    if (!list.length) gifGrid.innerHTML = '<div class="gif-empty">Nada por aquí</div>';
  } catch (err) {
    if (seq === gifSeq) gifGrid.innerHTML = '<div class="gif-empty">Sin GIFs ahora mismo</div>';
  }
}
if (gifBtn) {
  gifBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = gifPopup.style.display === 'none';
    if (!open) closeGifs();
    if (open) {
      gifPopup.style.display = 'block';
      if (!gifGrid.children.length) loadGifs(gifSearch.value.trim());
      gifSearch.focus();
    }
  });
  gifSearch.addEventListener('input', () => {
    clearTimeout(gifTimer);
    gifTimer = setTimeout(() => loadGifs(gifSearch.value.trim()), 400);
  });
  gifSearch.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') closeGifs();
  });
  gifGrid.addEventListener('click', (e) => {
    const url = e.target.dataset ? e.target.dataset.url : null;
    if (!url) return;
    socket.emit('sendGif', url);
    closeGifs();
  });
  documentListeners.gifPopupClose = (e) => {
    if (!gifPopup.contains(e.target) && !gifBtn.contains(e.target)) closeGifs();
  };
  document.addEventListener('click', documentListeners.gifPopupClose);
}

windowControls.init({ guessInput }, documentListeners);
hands = createHands({
  stage: document.getElementById('vgm-stage'),
  layer: document.getElementById('vgm-cursors'),
  socket,
  event: 'vgmCursor',
  isActive: () => currentScreen === 'game',
  getMe: () => currentUser && currentUser.username
});

const typingIndicator = document.getElementById('typing-indicator');
const typingIndicatorText = document.getElementById('typing-indicator-text');
let typingTimeout = null;
let isTyping = false;

guessInput.addEventListener('input', () => {
  if (!isTyping) {
    isTyping = true;
    socket.emit('startTyping');
  }

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    isTyping = false;
    socket.emit('stopTyping');
  }, 1500);
});

socketManager.on('typingUpdate', ({ typing }) => {
  const othersTyping = typing.filter(name => name !== currentUser?.username);

  if (othersTyping.length === 0) {
    typingIndicator.style.visibility = 'hidden';
  } else if (othersTyping.length === 1) {
    typingIndicatorText.textContent = `${othersTyping[0]} está escribiendo...`;
    typingIndicator.style.visibility = 'visible';
  } else if (othersTyping.length === 2) {
    typingIndicatorText.textContent = `${othersTyping[0]} y ${othersTyping[1]} están escribiendo...`;
    typingIndicator.style.visibility = 'visible';
  } else {
    const lastPerson = othersTyping.pop();
    typingIndicatorText.textContent = `${othersTyping.join(', ')} y ${lastPerson} están escribiendo...`;
    typingIndicator.style.visibility = 'visible';
  }
});

leaderboardUI.init({ emit: (event, data) => socket.emit(event, data) });

leaderboardUI.bindOpenButton(document.getElementById('hub-leaderboard-btn'), 'vgm');
leaderboardUI.bindOpenButton(document.getElementById('game-leaderboard-btn'), 'vgm');
leaderboardUI.bindOpenButton(document.getElementById('typing-leaderboard-btn'), 'typing');

socket.on('leaderboardData', (data) => leaderboardUI.updateData(data));

const gameToolbar = document.querySelector('#game-screen .game-toolbar');
if (gameToolbar) {
  const tiendaBtn = document.createElement('button');
  tiendaBtn.className = 'slot-popup-btn tienda-btn';
  tiendaBtn.title = 'Tienda';
  tiendaBtn.innerHTML = '\u{1F4B2}';
  document.querySelector('#game-screen .game-toolbar-right').appendChild(tiendaBtn);

  shopUI.init(socket);
  cardAlbumUI.init(socket);

  tiendaBtn.addEventListener('click', () => shopUI.open());

}
