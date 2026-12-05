const fs = require('fs');
const path = require('path');
const { log, warn } = require('./utils');
const SEEDS = require('./mcseeds.json').flatMap(entry => entry.songs.map(song => ({ game: entry.game, song, aliases: entry.aliases })));

const AUDIO_DIR = path.join(__dirname, '..', 'public', 'audio');
const TRIED_FILE = path.join(__dirname, '..', 'mc-tried.json');
const EVERY = 45000;
const REST = 900000;
const SHORTEST = 30, LONGEST = 480;
const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,';
const COVER = / note ?blocks? /;
const SKIP = / (tutorial|tutoriel|how to|build|reaction|review|mashup|medley|compilation|hour|hours|slowed|nightcore|earrape|cursed|boosted) /;
const IGNORE = new Set(['the', 'and', 'ost', 'mp3', 'main', 'song', 'music', 'original', 'soundtrack', 'bgm']);
const GENERIC = new Set(['theme', 'menu', 'title', 'screen', 'boss', 'battle', 'final', 'level', 'world', 'stage', 'overworld', 'underground', 'underwater', 'castle', 'athletic',
  'intro', 'opening', 'ending', 'credits', 'shop', 'select', 'file', 'game', 'over', 'part', 'track', 'mix', 'version', 'zone', 'town', 'city', 'village']);
const OWN_WORDS = 2, OWN_LETTERS = 8;
const NUMBER = '(\\d+|ii|iii|iv|v|vi|vii|viii|ix|x)';

const norm = text => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const seconds = text => String(text || '').split(':').reduce((total, part) => total * 60 + Number(part), 0);
const key = want => `${norm(want.game)}|${norm(want.song)}`;
const named = (title, name) => !!norm(name) && new RegExp(` ${norm(name)} (?!${NUMBER} )`).test(title);

let pool = null;
let tried = new Set();
let rest = 0;
try { tried = new Set(JSON.parse(fs.readFileSync(TRIED_FILE, 'utf8'))); } catch (e) {}

function fits(want, video) {
  const title = ` ${norm(video.title)} `;
  const length = seconds(video.duration);
  if (!COVER.test(title) || SKIP.test(title) || length < SHORTEST || length > LONGEST) return false;
  const tokens = norm(String(want.song).replace(/^\s*\d+[\s.)-]+/, '')).split(' ').filter(word => (word.length > 2 || /\d/.test(word)) && !IGNORE.has(word));
  if (!tokens.every(word => title.includes(` ${word} `))) return false;
  const own = tokens.filter(word => !GENERIC.has(word));
  if (own.length >= OWN_WORDS || (own[0] || '').length >= OWN_LETTERS) return true;
  const game = ` ${norm(want.game)} `;
  return [want.game, ...(want.aliases || []).filter(alias => !game.includes(` ${norm(alias)} `))].some(name => named(title, name));
}

function sameGame(song, want) {
  const a = norm(song.game), b = norm(want.game);
  return a === b || (want.aliases || []).some(alias => norm(alias) === a) || (song.aliases || []).some(alias => norm(alias) === b);
}

async function step() {
  const { songs, addSong } = pool;
  const left = [...SEEDS, ...songs.filter(song => !song.minecraft)].filter(want => !tried.has(key(want)));
  const want = left[Math.floor(Math.random() * Math.min(5, left.length))];
  if (!want) return;
  try {
    const tl = require('./handlers/tierlist');
    const videos = await tl.ytSearchAll(`${want.game} ${want.song} minecraft note block`);
    if (!videos.length) throw new Error('empty search');
    const video = videos.find(v => v.kind === 'video' && fits(want, v) && !songs.some(song => song.src === v.id));
    if (video) {
      const file = `mc-${video.id}.m4a`, out = path.join(AUDIO_DIR, file);
      await require('./handlers/vgmadd').ffmpegClip(await tl.resolveMp3({ source: 'yt', ytId: video.id }), 0, out, TRIM);
      if (fs.statSync(out).size < 20000) { fs.unlinkSync(out); throw new Error('clip too small'); }
      const known = songs.find(song => !song.minecraft && sameGame(song, want));
      const twin = songs.find(song => !song.minecraft && sameGame(song, want) && norm(song.song) === norm(want.song));
      const game = known ? known.game : want.game;
      const aliases = [...new Set([...(known ? known.aliases || [] : []), ...(want.aliases || [])])].filter(alias => norm(alias) !== norm(game));
      addSong({ id: songs.reduce((top, song) => Math.max(top, song.id || 0), 0) + 1, file, game, song: want.song, aliases, addedBy: 'SQRRR', src: video.id, start: 0,
        cover: twin ? twin.cover || '' : '', minecraft: true, mcTitle: video.title });
      log('MCCOVER', `"${want.song}" (${game}) <- ${video.title} [${video.id}], ${left.length - 1} left`);
    }
    tried.add(key(want));
    fs.writeFileSync(TRIED_FILE, JSON.stringify([...tried]));
  } catch (e) {
    if (/not a bot/.test(e.message)) rest = Date.now() + REST;
    warn('MCCOVER', `"${want.song}" (${want.game}) failed`, e.message);
  }
}

function drop(song) {
  pool.removeSong(song);
  fs.unlink(path.join(AUDIO_DIR, song.file), () => {});
}

function start(refs) {
  pool = refs;
  if (process.env.MC_COVER_SCAN !== 'on') return;
  let busy = false;
  setInterval(() => {
    if (busy || Date.now() < rest) return;
    busy = true;
    step().finally(() => { busy = false; });
  }, EVERY);
}

module.exports = { start, drop, fits };

if (require.main === module) {
  const assert = require('assert');
  const want = (game, song, aliases = []) => ({ game, song, aliases });
  const video = (title, duration = '2:00') => ({ title, duration });
  assert.ok(SEEDS.length > 300 && SEEDS.every(seed => seed.game && seed.song && Array.isArray(seed.aliases)));
  assert.ok(fits(want('Undertale', 'Fallen Down'), video('Fallen Down - Undertale OST - Minecraft Note Block Cover', '0:59')));
  assert.ok(fits(want('Undertale', 'Megalovania'), video('MEGALOVANIA [NoteBlock]')));
  assert.ok(fits(want('Plants vs. Zombies', 'Roof'), video('Graze The Roof - Plants Vs Zombies (Minecraft Note Block Cover)')));
  assert.ok(fits(want('Battlefield 3', 'Main Theme'), video('Minecraft Note Blocks: Battlefield 3 Theme (Original Speed)')));
  assert.ok(fits(want('WarioWare D.I.Y', '03 Main Menu.mp3', ['Wario Ware DIY']), video('Wario Ware DIY main menu [Noteblock]')));
  assert.ok(fits(want('Banjo-Kazooie', 'Spiral Mountain'), video('Spiral Mountain - Minecraft Note Block Cover')));
  assert.ok(fits(want('Wind Waker', 'Outset Island'), video('Outset Island In Minecraft Noteblocks')));
  assert.ok(fits(want('Street Fighter II', "Guile's Theme", ['Street Fighter']), video("Guile's Theme (Street Fighter II) Note Block Cover")));
  assert.ok(fits(want('Grand Theft Auto: San Andreas', 'Main Theme', ['GTA San Andreas', 'GTA']), video('GTA San Andreas Theme - Minecraft Note Block')));
  assert.ok(!fits(want('Grand Theft Auto: San Andreas', 'Main Theme', ['GTA San Andreas', 'GTA']), video('GTA V Theme - Minecraft Note Block')));
  assert.ok(!fits(want('Super Mario Bros.', 'Overworld Theme', ['Super Mario Bros']), video('Super Mario Bros 3 Overworld Theme - Note Block Cover')));
  assert.ok(!fits(want('The Legend of Zelda', 'Main Theme', ['Zelda']), video('Zelda Ocarina of Time - Gerudo Valley Note Block Theme')));
  assert.ok(!fits(want('Plants vs. Zombies', 'Roof'), video('Loonboon - Plants vs. Zombies OST - Minecraft Note Block Cover')));
  assert.ok(!fits(want('Plants vs. Zombies', 'Roof'), video('Up on the roof - note block cover')));
  assert.ok(!fits(want('Undertale', 'Fallen Down'), video('Fallen Down - Undertale OST - Minecraft Note Block Tutoriel')));
  assert.ok(!fits(want('Undertale', 'Fallen Down'), video('Fallen Down - Undertale OST - Minecraft Note Block Cover', '1:02:00')));
  assert.ok(!fits(want('Minecraft', 'Rubedo'), video('C418 - Rubedo (Minecraft Volume Beta)')));
  assert.ok(!fits(want('Skyrim', 'Secunda'), video('Skyrim main theme, but in Minecraft Noteblocks!')));
  assert.ok(!fits(want('Battlefield 3', 'Main Theme'), video('Minecraft Note Blocks: Battlefield 4 Theme')));
  assert.ok(!fits(want('Kirby Super Star', 'Final Boss'), video('Final Boss - Sonic Mania (Note Block Cover)')));
  assert.ok(sameGame({ game: 'Animal Crossing', aliases: [] }, want('Animal Crossing: New Leaf', 'Main Theme', ['Animal Crossing'])));
  assert.ok(!sameGame({ game: 'Wind Waker', aliases: ['Zelda'] }, want('The Legend of Zelda', 'Main Theme', ['Zelda'])));
  console.log('ok', SEEDS.length, 'seeds');
}
