// The opening sequence and the page around the scene.
import { buildScene, T } from './scene.js';
import { Engine } from './engine.js';

const canvas = document.getElementById('scene');
const night = document.getElementById('night');
const replay = document.getElementById('replay');
const gate = document.getElementById('gate');
const openBtn = document.getElementById('open');
const stage = document.getElementById('stage');
openBtn.disabled = true;                       // until the scene is built
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Music: "Jingle Bells (Calm)" by Kevin MacLeod (incompetech.com), licensed
// under Creative Commons Attribution 4.0 and hosted with the site. Pressing
// Open counts as the tap browsers need before they allow sound, so it starts
// with the animation. It loops, and Replay starts it from the beginning.
const song = new Audio('music/jingle-bells-calm.mp3');
song.loop = true;
song.preload = 'auto';
song.volume = 0.9;
song.addEventListener('playing', () => { document.body.dataset.music = 'playing'; });
song.addEventListener('pause', () => { document.body.dataset.music = 'paused'; });
function playSong() {
  song.currentTime = 0;
  song.play().catch(() => {});                // called straight from the click
}

let engine, t0 = 0, run = 1, frameMs = 16, frames = 0, fpsT = performance.now(), fps = 0, running = false;

function size() {
  engine.resize(night.clientWidth, night.clientHeight);
  if (!running) engine.render(0);
}

function start() {
  t0 = performance.now();
  playSong();
  engine.setSeed(run++);
  replay.classList.add('gone');
}

function loop(now) {
  const t = (now - t0) / 1000;
  const a = performance.now();
  engine.render(t);
  const ms = performance.now() - a;
  // Keep it smooth on slower devices: draw every second or third needle
  // when a frame takes too long, and go back up when there is headroom.
  frameMs = frameMs * 0.92 + ms * 0.08;
  if (frameMs > 26 && engine.stride < 3) { engine.stride++; frameMs = 16; }
  else if (frameMs < 11 && engine.stride > 1) { engine.stride--; frameMs = 16; }
  replay.classList.toggle('gone', t < T.heading + 3);
  frames++;
  if (now - fpsT > 1000) { fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now; }
  requestAnimationFrame(loop);
}

async function main() {
  try { await document.fonts.load('700 16px "JetBrains Mono"'); } catch (e) {}
  const scene = buildScene({ density: window.innerWidth < 700 ? 520 : 680 });
  engine = new Engine(canvas, scene);
  size();
  window.addEventListener('resize', size);
  replay.classList.add('gone');
  replay.addEventListener('click', start);
  window.__xmas = { engine, get t() { return (performance.now() - t0) / 1000; }, get fps() { return fps; }, get frameMs() { return frameMs; },
    seek(t) { t0 = performance.now() - t * 1000; } };   // for testing
  document.body.dataset.ready = '1';
  openBtn.disabled = false;
}

// Open: the music starts from the click itself, the window fades in, and
// the tree begins to grow.
openBtn.addEventListener('click', () => {
  if (!engine) return;
  playSong();
  gate.classList.add('leaving');
  setTimeout(() => { gate.hidden = true; }, 900);
  stage.classList.add('open');
  size();
  if (reduced) {
    engine.render(T.heading + 4);
    replay.classList.remove('gone');
    return;
  }
  running = true;
  t0 = performance.now();
  engine.setSeed(run++);
  requestAnimationFrame(loop);
});

main();
