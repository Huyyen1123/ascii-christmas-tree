// The opening sequence and the page around the scene.
import { buildScene, T } from './scene.js';
import { Engine } from './engine.js';

const canvas = document.getElementById('scene');
const replay = document.getElementById('replay');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Music: plays audio/song.mp3 if it is there (it is kept out of the public
// repo). Browsers may hold sound back until the first tap, click or key, so
// it also starts then. It loops, and Replay starts it from the beginning.
const song = new Audio();
let songReady = false, songPlaying = false;
const TAPS = ['pointerdown', 'touchend', 'keydown'];
function tryPlay() {
  if (!songReady || songPlaying) return;
  song.play().then(() => {
    songPlaying = true;
    TAPS.forEach(e => window.removeEventListener(e, tryPlay, true));
  }).catch(() => {});
}
fetch('audio/song.mp3', { method: 'HEAD' }).then(r => {
  if (!r.ok) return;
  song.src = 'audio/song.mp3';
  song.loop = true;
  song.volume = 0.85;
  songReady = true;
  document.body.dataset.music = 'ready';
  song.addEventListener('playing', () => { songPlaying = true; document.body.dataset.music = 'playing'; });
  song.addEventListener('pause', () => { songPlaying = false; document.body.dataset.music = 'paused'; });
  TAPS.forEach(e => window.addEventListener(e, tryPlay, true));
  tryPlay();
}).catch(() => {});

let engine, t0 = 0, run = 1, frameMs = 16, frames = 0, fpsT = performance.now(), fps = 0;

function size() {
  engine.resize(window.innerWidth, window.innerHeight);
}

function start() {
  t0 = performance.now();
  if (songReady) { song.currentTime = 0; tryPlay(); }
  engine.setSeed(run++);
  replay.classList.remove('on');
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
  replay.classList.toggle('on', t >= T.heading + 3);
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
  replay.addEventListener('click', start);
  window.__xmas = { engine, get t() { return (performance.now() - t0) / 1000; }, get fps() { return fps; }, get frameMs() { return frameMs; },
    seek(t) { t0 = performance.now() - t * 1000; } };   // for testing
  if (reduced) {
    // One still frame of the finished scene, no motion.
    const still = () => engine.render(T.heading + 4);
    still();
    window.addEventListener('resize', still);
    replay.classList.add('on');
    return;
  }
  start();
  requestAnimationFrame(loop);
}

main();
