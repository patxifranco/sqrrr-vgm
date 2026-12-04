const root = document.getElementById('wm9');
const title = document.getElementById('wm9-title');
const clock = document.getElementById('wm9-time');
const record = document.getElementById('wm9-record');
const volume = document.getElementById('volume-slider');

const IDLE = 'SQRRR VGM';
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
