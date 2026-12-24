// The opening sequence and the page around the scene.
import { buildScene, T } from './scene.js';
import { Engine } from './engine.js';

const canvas = document.getElementById('scene');
const message = document.getElementById('message');
const replay = document.getElementById('replay');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let engine, t0 = 0, run = 1, frameMs = 16, frames = 0, fpsT = performance.now(), fps = 0;

function size() {
  engine.resize(window.innerWidth, window.innerHeight);
}

function start() {
  t0 = performance.now();
  engine.setSeed(run++);
  message.classList.remove('on');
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
  if (frameMs > 22 && engine.stride < 3) { engine.stride++; frameMs = 14; }
  else if (frameMs < 8 && engine.stride > 1) { engine.stride--; frameMs = 14; }
  message.classList.toggle('on', t >= T.message);
  replay.classList.toggle('on', t >= T.message + 1.2);
  frames++;
  if (now - fpsT > 1000) { fps = frames * 1000 / (now - fpsT); frames = 0; fpsT = now; }
  requestAnimationFrame(loop);
}

async function main() {
  try { await document.fonts.load('700 16px "JetBrains Mono"'); } catch (e) {}
  const scene = buildScene({ density: window.innerWidth < 700 ? 1500 : 2300 });
  engine = new Engine(canvas, scene);
  size();
  window.addEventListener('resize', size);
  replay.addEventListener('click', start);
  window.__xmas = { engine, get t() { return (performance.now() - t0) / 1000; }, get fps() { return fps; }, get frameMs() { return frameMs; } };
  if (reduced) {
    // One still frame of the finished scene, no motion.
    const still = () => engine.render(T.message + 2);
    still();
    window.addEventListener('resize', still);
    message.classList.add('on');
    return;
  }
  start();
  requestAnimationFrame(loop);
}

main();
