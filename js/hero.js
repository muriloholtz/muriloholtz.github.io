// The picture at the top of the home page: a neural network learning, live,
// where to draw the line between two groups of points.
import { Network } from './network.js';
import { datasets, random, reducedMotion, token, onThemeChange, fitCanvas } from './data.js';

const LEVELS = 9; // contour bands
const MAX_STEPS = 1600;
const CELL = 9; // the network is evaluated every CELL pixels, then interpolated

const canvas = document.querySelector('#field');
const readout = document.querySelector('#field-readout');
const form = document.querySelector('#field-controls');
const context = canvas.getContext('2d');
const bands = document.createElement('canvas');

let points, network, size, palette, frame;
let visible = true;
let seed = 4;
let result = { loss: 1, accuracy: 0.5 };

const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function readPalette() {
  const [a, middle, b] = ['--class-a', '--field-mid', '--class-b'].map((n) => parse(token(n)));
  palette = Array.from({ length: LEVELS }, (_, i) => {
    const t = (i / (LEVELS - 1)) * 2 - 1;
    return t < 0 ? mix(middle, a, (-t) ** 1.3) : mix(middle, b, t ** 1.3);
  });
}

// Data space is centred; one unit is just under half of the shorter side.
const scale = () => Math.min(size.width, size.height) * 0.47;
const toScreen = (p) => [size.width / 2 + p.x * scale(), size.height / 2 - p.y * scale()];
const toData = (x, y) => [(x - size.width / 2) / scale(), (size.height / 2 - y) / scale()];

function draw() {
  const { width, height } = size;
  const cols = Math.ceil(width / CELL) + 1;
  const rows = Math.ceil(height / CELL) + 1;
  const grid = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) grid[r * cols + c] = network.predict(...toData(c * CELL, r * CELL));
  }

  // Interpolate first and split into bands afterwards, which keeps contours crisp.
  const w = (bands.width = Math.ceil(width));
  const h = (bands.height = Math.ceil(height));
  const bandContext = bands.getContext('2d');
  const image = bandContext.createImageData(w, h);
  for (let y = 0, k = 0; y < h; y++) {
    const r = Math.floor(y / CELL);
    const fy = y / CELL - r;
    for (let x = 0; x < w; x++, k += 4) {
      const c = Math.floor(x / CELL);
      const fx = x / CELL - c;
      const i = r * cols + c;
      const top = grid[i] + (grid[i + 1] - grid[i]) * fx;
      const bottom = grid[i + cols] + (grid[i + cols + 1] - grid[i + cols]) * fx;
      const colour = palette[Math.min(LEVELS - 1, Math.floor((top + (bottom - top) * fy) * LEVELS))];
      image.data[k] = colour[0];
      image.data[k + 1] = colour[1];
      image.data[k + 2] = colour[2];
      image.data[k + 3] = 255;
    }
  }
  bandContext.putImageData(image, 0, 0);
  context.drawImage(bands, 0, 0, width, height);

  const fills = [token('--class-a'), token('--class-b')];
  context.lineWidth = 2;
  context.strokeStyle = token('--field-mid');
  for (const p of points) {
    context.beginPath();
    context.arc(...toScreen(p), 5.5, 0, 7);
    context.fillStyle = fills[p.c];
    context.fill();
    context.stroke();
  }

  readout.textContent =
    `Step ${network.steps}. ${Math.round(result.accuracy * 100)}% of ${points.length} points on the right side.`;
}

const learning = () => network.steps < MAX_STEPS && result.loss > 0.01;

function train(steps) {
  while (steps-- > 0 && learning()) result = network.train(points);
}

function tick() {
  frame = 0;
  train(1);
  draw();
  if (visible && learning()) frame = requestAnimationFrame(tick);
}

function run() {
  if (frame) return;
  if (reducedMotion.matches) {
    train(MAX_STEPS);
    draw();
  } else if (visible) {
    frame = requestAnimationFrame(tick);
  }
}

function restart(newPoints) {
  const rand = random(seed);
  if (newPoints) points = datasets[form.elements.shape.value](rand, 120);
  network = new Network([2, 14, 14, 1], rand);
  result = { loss: 1, accuracy: 0.5 };
  train(8); // start with a visible first guess rather than a flat colour
  draw();
  run();
}

form.addEventListener('change', (event) => {
  if (event.target.name === 'shape') restart(true);
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  seed++;
  restart(true);
});

canvas.addEventListener('click', (event) => {
  const box = canvas.getBoundingClientRect();
  const [x, y] = toData(event.clientX - box.left, event.clientY - box.top);
  points.push({ x, y, c: Number(form.elements.group.value) });
  // Allow the trained network to keep adapting to the new point.
  network.steps = Math.min(network.steps, MAX_STEPS - 500);
  result.loss = 1;
  run();
});

readPalette();
size = fitCanvas(canvas);
restart(true);

new ResizeObserver(() => {
  size = fitCanvas(canvas);
  draw();
}).observe(canvas);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible && learning()) run();
}).observe(canvas);
onThemeChange(() => {
  readPalette();
  draw();
});
