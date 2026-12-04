const fs = require('fs');
const path = require('path');
const { log, warn } = require('./utils');

const AUDIO_DIR = path.join(__dirname, '..', 'public', 'audio');
const EVERY = 60000;
const SHORTEST = 30, LONGEST = 480;
const COVER = / note ?blocks? /;
const SKIP = / (tutorial|tutoriel|how to|build|reaction|review) /;
const FILLER = new Set(['the', 'and', 'ost', 'mp3', 'main', 'theme', 'menu', 'title', 'song', 'music', 'original', 'soundtrack', 'screen', 'bgm',
  'boss', 'battle', 'final', 'level', 'world', 'stage', 'overworld', 'intro', 'opening', 'ending', 'credits', 'shop', 'select', 'file', 'game', 'over', 'part', 'track', 'mix', 'version']);
const OWN_NAME = 2;

const norm = text => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const words = text => norm(String(text || '').replace(/^\s*\d+[\s.)-]+/, '')).split(' ').filter(w => (w.length > 2 || /\d/.test(w)) && !FILLER.has(w));
const seconds = text => String(text || '').split(':').reduce((total, part) => total * 60 + Number(part), 0);
const coverFile = song => `${song.file.replace(/\.[^.]+$/, '')}.mc.m4a`;

function fits(song, video) {
  const title = ` ${norm(video.title)} `;
  const has = text => words(text).every(word => title.includes(` ${word} `));
  const length = seconds(video.duration);
  return COVER.test(title) && !SKIP.test(title) && length >= SHORTEST && length <= LONGEST
    && has(song.song) && (words(song.song).length >= OWN_NAME || [song.game, ...(song.aliases || [])].some(name => norm(name) && title.includes(` ${norm(name)} `)));
}

async function find(song) {
  const videos = await require('./handlers/tierlist').ytSearchAll(`${song.game} ${song.song} minecraft note block`);
  if (!videos.length) throw new Error('empty search');
  return videos.find(video => video.kind === 'video' && fits(song, video)) || null;
}

async function step(songs, save) {
  const left = songs.filter(song => song.mc === undefined);
  const song = left[Math.floor(Math.random() * left.length)];
  if (!song) return;
  try {
    const video = await find(song);
    if (video) {
      const file = coverFile(song), out = path.join(AUDIO_DIR, file);
      const url = await require('./handlers/tierlist').resolveMp3({ source: 'yt', ytId: video.id });
      await require('./handlers/vgmadd').ffmpegClip(url, 0, out);
      if (fs.statSync(out).size < 20000) { fs.unlinkSync(out); throw new Error('clip too small'); }
      song.mc = { file, id: video.id, title: video.title };
      log('MCCOVER', `"${song.song}" (${song.game}) <- ${video.title} [${video.id}], ${left.length - 1} left`);
    } else {
      song.mc = false;
    }
    save();
  } catch (e) {
    warn('MCCOVER', `"${song.song}" (${song.game}) failed`, e.message);
  }
}

function drop(song, save) {
  if (song.mc) fs.unlink(path.join(AUDIO_DIR, song.mc.file), () => {});
  song.mc = false;
  if (save) save();
}

function start(songs, save) {
  if (process.env.MC_COVER_SCAN !== 'on') return;
  let busy = false;
  setInterval(() => {
    if (busy) return;
    busy = true;
    step(songs, save).finally(() => { busy = false; });
  }, EVERY);
}

module.exports = { start, drop, fits };

if (require.main === module) {
  const assert = require('assert');
  const song = (game, name, aliases = []) => ({ game, song: name, aliases });
  const video = (title, duration = '2:00') => ({ title, duration });
  assert.ok(fits(song('Undertale', 'Fallen Down'), video('Fallen Down - Undertale OST - Minecraft Note Block Cover', '0:59')));
  assert.ok(fits(song('Plants vs. Zombies', 'Roof'), video('Graze The Roof - Plants Vs Zombies (Minecraft Note Block Cover)')));
  assert.ok(fits(song('Battlefield 3', 'Main Theme'), video('Minecraft Note Blocks: Battlefield 3 Theme (Original Speed)')));
  assert.ok(fits(song('WarioWare D.I.Y', '03 Main Menu.mp3', ['Wario Ware DIY']), video('Wario Ware DIY main menu [Noteblock]')));
  assert.ok(!fits(song('Plants vs. Zombies', 'Roof'), video('Loonboon - Plants vs. Zombies OST - Minecraft Note Block Cover')));
  assert.ok(!fits(song('Undertale', 'Fallen Down'), video('Fallen Down - Undertale OST - Minecraft Note Block Tutoriel')));
  assert.ok(!fits(song('Undertale', 'Fallen Down'), video('Fallen Down - Undertale OST - Minecraft Note Block Cover', '1:02:00')));
  assert.ok(!fits(song('Minecraft', 'Rubedo'), video('C418 - Rubedo (Minecraft Volume Beta)')));
  assert.ok(!fits(song('Skyrim', 'Secunda'), video('Skyrim main theme, but in Minecraft Noteblocks!')));
  assert.ok(!fits(song('Battlefield 3', 'Main Theme'), video('Minecraft Note Blocks: Battlefield 4 Theme')));
  assert.ok(!fits(song('Half-Life 2', 'Main Theme'), video('Half Minute Hero 2 theme - note block cover')));
  assert.ok(fits(song('Banjo-Kazooie', 'Spiral Mountain'), video('Spiral Mountain - Minecraft Note Block Cover')));
  assert.ok(fits(song('Wind Waker', 'Outset Island'), video('Outset Island In Minecraft Noteblocks')));
  assert.ok(!fits(song('Plants vs. Zombies', 'Roof'), video('Up on the roof - note block cover')));
  assert.ok(!fits(song('Kirby Super Star', 'Final Boss'), video('Final Boss - Sonic Mania (Note Block Cover)')));
  console.log('ok');
}
