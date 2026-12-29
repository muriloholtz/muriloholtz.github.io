// The simulator at the top of the home page: a real neural network, drawn while it learns.
// Top: its neurons and connections. Bottom: the map of answers it has learned so far.
import { Network } from './network.js';
import { datasets, random, reducedMotion, fitCanvas } from './data.js';

const SIZES = [2, 8, 8, 1]; // inputs, two hidden layers, one answer
const MAX_STEPS = 1600;
const REACH = 1.12; // how far the map's colour extends, in data units
const HALO = 0.6; // the same, around each point added by the visitor
const CELL = 8; // the map is evaluated every CELL pixels, then smoothed
const PROBE_TIME = 2400; // how long each example is shown, in milliseconds

const RED = [255, 45, 72];
const BLUE = [38, 150, 255];
const NAVY = [5, 14, 38];
const CYAN = [56, 196, 255];
const VIOLET = [150, 70, 255];

const $ = (selector) => document.querySelector(selector);
const netCanvas = $('#network');
const hero = $('.hero');
const mapCanvas = $('#field'); // covers the whole section, behind the text
const ground = $('#ground'); // where the examples start out
const lens = $('#lens');
const lossCanvas = $('#loss');
const spaceCanvas = $('#space');
const form = $('#field-controls');
const pauseButton = $('#pause');
const net = netCanvas.getContext('2d');
const map = mapCanvas.getContext('2d');

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgba = ([r, g, b], alpha = 1) => `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${alpha})`;

let points, added, network, sizes, nodes, history, result, probe, probeSince, frame;
let hovering = false;
let paused = false;
let frames = 0;
let visible = true;
let seed = 51; // a first example with a tidy boundary

// ---------- Drawing helpers ----------

/** Soft light, drawn once per colour and reused: far cheaper than canvas shadows. */
const glows = new Map();
function glow(context, x, y, radius, colour, alpha) {
  const key = colour.join();
  if (!glows.has(key)) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 128;
    const c = sprite.getContext('2d');
    const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, rgba(colour, 0.9));
    gradient.addColorStop(0.35, rgba(colour, 0.35));
    gradient.addColorStop(1, rgba(colour, 0));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 128, 128);
    glows.set(key, sprite);
  }
  context.globalAlpha = alpha;
  context.drawImage(glows.get(key), x - radius, y - radius, radius * 2, radius * 2);
  context.globalAlpha = 1;
}

function circle(context, x, y, radius, fill) {
  context.beginPath();
  context.arc(x, y, radius, 0, 7);
  context.fillStyle = fill;
  context.fill();
}

// ---------- The sky behind the whole section ----------

let stars = [];
function placeStars() {
  const { width, height } = sizes.space;
  const rand = random(21);
  stars = Array.from({ length: Math.round((width * height) / 5200) }, () => {
    const size = rand() ** 5; // mostly tiny, a few bright ones
    return {
      x: rand() * width,
      y: rand() * height,
      r: 0.5 + 1.5 * size,
      light: 0.25 + 0.6 * rand() * (0.4 + size),
      phase: 6.3 * rand(),
      colour: [[214, 232, 255], CYAN, [196, 170, 255]][Math.floor(rand() * 2.4)],
    };
  });
}

function drawSky(time) {
  const context = spaceCanvas.getContext('2d');
  context.clearRect(0, 0, sizes.space.width, sizes.space.height);
  for (const { x, y, r, light, phase, colour } of stars) {
    const alpha = light * (0.75 + 0.25 * Math.sin(time / 1100 + phase));
    if (r > 1.2) glow(context, x, y, r * 7, colour, alpha * 0.7);
    circle(context, x, y, r, rgba(colour, alpha));
  }
}

// ---------- The network ----------

function placeNodes() {
  const { width, height } = sizes.net;
  const side = Math.max(44, width * 0.1);
  nodes = SIZES.map((count, l) => {
    const x = side + (l / (SIZES.length - 1)) * (width - 2 * side);
    const gap = Math.min((height - 64) / 8, count < 4 ? 64 : 60);
    return Array.from({ length: count }, (_, i) => ({
      // A small stagger keeps the columns from looking like a table.
      x: x + (count > 2 ? (i % 2 ? 1 : -1) * width * 0.014 : 0),
      y: height / 2 + (i - (count - 1) / 2) * gap,
    }));
  });
}

/** Control points of the curve between two neurons; the bend varies per connection. */
function curve(a, b, i, j) {
  const reach = (b.x - a.x) * 0.45;
  const bend = (((i * 5 + j * 3) % 7) - 3) * sizes.net.height * 0.018;
  return [a.x + reach, a.y + bend, b.x - reach, b.y - bend];
}

function pointOnCurve(a, b, [x1, y1, x2, y2], t) {
  const u = 1 - t;
  const [p, q, r, s] = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
  return [p * a.x + q * x1 + r * x2 + s * b.x, p * a.y + q * y1 + r * y2 + s * b.y];
}

/** Follow the largest contributions backwards, from the answer to an input. */
function strongestPath(values) {
  const path = [0];
  for (let l = network.layers.length - 1; l >= 0; l--) {
    const { inp, w } = network.layers[l];
    const row = path[0] * (inp + 1);
    let best = 0;
    for (let i = 1; i < inp; i++) {
      if (Math.abs(w[row + i] * values[l][i]) > Math.abs(w[row + best] * values[l][best])) best = i;
    }
    path.unshift(best);
  }
  return path;
}

function drawNetwork(time) {
  const { width, height } = sizes.net;
  net.clearRect(0, 0, width, height);

  const answer = network.predict(probe.x, probe.y);
  const values = [[probe.x, probe.y], ...network.layers.map((layer) => Array.from(layer.a))];
  const path = strongestPath(values);
  const answerColour = answer > 0.5 ? BLUE : RED;

  // Connections: thickness is the learned weight. The strongest route is violet.
  net.lineCap = 'round';
  const active = [];
  network.layers.forEach(({ inp, out, w }, l) => {
    let largest = 0;
    for (let j = 0; j < out; j++) for (let i = 0; i < inp; i++) largest = Math.max(largest, Math.abs(w[j * (inp + 1) + i]));
    for (let j = 0; j < out; j++) {
      for (let i = 0; i < inp; i++) {
        const strength = Math.abs(w[j * (inp + 1) + i]) / largest;
        const [a, b] = [nodes[l][i], nodes[l + 1][j]];
        const c = curve(a, b, i, j);
        const edge = { a, b, c, l };
        if (path[l] === i && path[l + 1] === j) {
          active.push(edge);
          continue;
        }
        net.beginPath();
        net.moveTo(a.x, a.y);
        net.bezierCurveTo(...c, b.x, b.y);
        net.lineWidth = 0.6 + 2.2 * strength;
        net.strokeStyle = rgba(mix(BLUE, CYAN, strength), 0.12 + 0.5 * strength);
        net.stroke();
        if (strength > 0.4) {
          const t = (time / 2600 + ((i * 7 + j * 3) % 10) / 10) % 1;
          circle(net, ...pointOnCurve(a, b, c, t), 1.7, rgba([190, 235, 255], 0.8 * strength));
        }
      }
    }
  });
  for (const { a, b, c } of active) {
    net.beginPath();
    net.moveTo(a.x, a.y);
    net.bezierCurveTo(...c, b.x, b.y);
    net.strokeStyle = rgba(VIOLET, 0.28);
    net.lineWidth = 11;
    net.stroke();
    net.strokeStyle = rgba([176, 108, 255]);
    net.lineWidth = 3.5;
    net.stroke();
  }
  // One bright signal travelling from the inputs to the answer.
  if (!reducedMotion.matches) {
    const progress = ((time / 1200) % 1) * active.length;
    const { a, b, c } = active[Math.floor(progress)];
    const [x, y] = pointOnCurve(a, b, c, progress % 1);
    glow(net, x, y, 18, [244, 248, 255], 0.8);
    circle(net, x, y, 3.2, '#f4f8ff');
  }

  // Neurons: the glow is how strongly each one reacts to the current point.
  const base = Math.max(8, Math.min(13, height / 28));
  nodes.forEach((layer, l) =>
    layer.forEach(({ x, y }, i) => {
      const last = l === nodes.length - 1;
      const chosen = path[l] === i;
      const level = last ? 1 : Math.min(1, Math.abs(values[l][i]));
      const colour = last ? answerColour : chosen ? VIOLET : CYAN;
      const radius = last ? base * 1.7 : base;
      glow(net, x, y, radius * (last ? 3 : chosen ? 4 : 2.8), colour, chosen ? 0.85 : 0.15 + 0.5 * level);
      circle(net, x, y, radius, rgba(colour));
      circle(net, x, y, radius * 0.74, rgba(NAVY));
      circle(net, x, y, radius * (0.18 + 0.4 * level), rgba(mix(colour, [244, 248, 255], 0.35)));
    }));

  net.font = '600 14px Archivo, sans-serif';
  net.fillStyle = '#dcecff';
  net.textAlign = 'center';
  const output = nodes.at(-1)[0];
  const sure = Math.round(100 * Math.max(answer, 1 - answer));
  net.fillText(answer > 0.5 ? 'Group B' : 'Group A', output.x, output.y + base * 1.7 + 26);
  net.fillText(`${sure}%`, output.x, output.y + base * 1.7 + 44);
  net.fillText('x', nodes[0][0].x, nodes[0][0].y - base - 10);
  net.fillText('y', nodes[0][1].x, nodes[0][1].y + base + 20);
}

// ---------- The map ----------

const small = document.createElement('canvas');
let boundary = [];
let stale = true;

const toScreen = (p) => [sizes.centre.x + p.x * sizes.scale, sizes.centre.y - p.y * sizes.scale];
const toData = (x, y) => [(x - sizes.centre.x) / sizes.scale, (sizes.centre.y - y) / sizes.scale];

/**
 * 1 around the examples, easing to 0 so the map dissolves into the sky.
 * Points added far away light up their own surroundings.
 */
function fade(px, py) {
  const [x, y] = toData(px, py);
  let t = (REACH - Math.hypot(x, y)) / 0.42;
  for (const p of added) t = Math.max(t, (HALO - Math.hypot(x - p.x, y - p.y)) / 0.42);
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

/** Ask the network about a grid of positions, then trace where it is undecided. */
function evaluateMap() {
  const cols = Math.ceil(sizes.map.width / CELL) + 1;
  const rows = Math.ceil(sizes.map.height / CELL) + 1;
  small.width = cols;
  small.height = rows;
  const context = small.getContext('2d');
  const image = context.createImageData(cols, rows);
  const grid = new Float32Array(cols * rows);
  for (let r = 0, n = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++, n++) {
      const near = fade(c * CELL, r * CELL);
      if (!near) {
        grid[n] = NaN; // dark sky: no need to ask
        continue;
      }
      grid[n] = network.predict(...toData(c * CELL, r * CELL));
      const lean = grid[n] * 2 - 1;
      const alpha = 0.5 * Math.abs(lean) ** 1.4 * near;
      image.data.set([...(lean > 0 ? BLUE : RED), 255 * alpha], n * 4);
    }
  }
  context.putImageData(image, 0, 0);

  stale = true;
  boundary = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const n = r * cols + c;
      if (Number.isNaN(grid[n] + grid[n + 1] + grid[n + cols] + grid[n + cols + 1])) continue;
      const corners = [[c, r, grid[n]], [c + 1, r, grid[n + 1]], [c + 1, r + 1, grid[n + cols + 1]], [c, r + 1, grid[n + cols]]];
      const crossings = [];
      corners.forEach(([x, y, v], k) => {
        const [x2, y2, v2] = corners[(k + 1) % 4];
        if (v > 0.5 === v2 > 0.5) return;
        const t = (0.5 - v) / (v2 - v);
        crossings.push([(x + (x2 - x) * t) * CELL, (y + (y2 - y) * t) * CELL]);
      });
      for (let k = 0; k + 1 < crossings.length; k += 2) boundary.push([crossings[k], crossings[k + 1], fade(...crossings[k])]);
    }
  }
}

/** The map only changes while the network learns, so a trained one costs nothing to keep on screen. */
function drawMap() {
  if (!stale) return;
  stale = false;
  const { width, height } = sizes.map;
  map.clearRect(0, 0, width, height);
  // Grid values sit on cell corners, so sample from the centre of each small pixel.
  map.drawImage(small, 0.5, 0.5, width / CELL, height / CELL, 0, 0, width, height);

  map.lineCap = 'round';
  // The line fades with the map, so its pieces are drawn in ten groups of equal strength.
  for (let level = 1; level <= 10; level++) {
    map.beginPath();
    for (const [from, to, strength] of boundary) {
      if (Math.ceil(strength * 10) !== level) continue;
      map.moveTo(...from);
      map.lineTo(...to);
    }
    for (const [lineWidth, alpha] of [[12, 0.1], [6, 0.2], [2, 0.95]]) {
      map.lineWidth = lineWidth;
      map.strokeStyle = `rgba(214, 238, 255, ${(alpha * level) / 10})`;
      map.stroke();
    }
  }

  for (const p of points) {
    const [x, y] = toScreen(p);
    const colour = p.c ? BLUE : RED;
    glow(map, x, y, 15, colour, 0.75);
    circle(map, x, y, 4.6, rgba(mix(colour, [244, 248, 255], 0.25)));
    circle(map, x, y, 1.8, '#f4f8ff');
  }

}

/** The glass lens is pulled to the current position, stretching a little as it goes. */
let drop;
function moveLens() {
  const [x, y] = toScreen(probe);
  if (!drop || reducedMotion.matches) drop = { x, y, vx: 0, vy: 0 };
  drop.vx = (drop.vx + (x - drop.x) * 0.045) * 0.72;
  drop.vy = (drop.vy + (y - drop.y) * 0.045) * 0.72;
  drop.x += drop.vx;
  drop.y += drop.vy;
  const stretch = Math.max(-0.16, Math.min(0.16, (Math.abs(drop.vx) - Math.abs(drop.vy)) * 0.016));
  lens.style.transform = `translate(${drop.x.toFixed(1)}px, ${drop.y.toFixed(1)}px) scale(${(1 + stretch).toFixed(3)}, ${(1 - stretch).toFixed(3)})`;
}

// ---------- Figures ----------

function drawFigures() {
  $('#stat-step').textContent = network.steps;
  $('#stat-loss').textContent = result.loss.toFixed(3);
  $('#stat-accuracy').textContent = `${Math.round(result.accuracy * 100)}%`;

  const context = lossCanvas.getContext('2d');
  const { width, height } = sizes.loss;
  context.clearRect(0, 0, width, height);
  if (history.length < 2) return;
  const top = Math.max(...history);
  context.beginPath();
  history.forEach((v, i) => context.lineTo(2 + (i / (history.length - 1)) * (width - 4), height - 3 - (v / top) * (height - 6)));
  context.strokeStyle = rgba(CYAN);
  context.lineWidth = 2;
  context.lineJoin = 'round';
  context.stroke();
}

// ---------- Running ----------

const learning = () => network.steps < MAX_STEPS && result.loss > 0.01;

function train(steps) {
  let changed = false;
  while (steps-- > 0 && learning()) {
    result = network.train(points);
    history.push(result.loss);
    changed = true;
  }
  if (changed) {
    evaluateMap();
    drawFigures();
  }
}

function nextExample(time) {
  if (hovering || time - probeSince < PROBE_TIME) return;
  probe = points[Math.floor(Math.random() * points.length)];
  probeSince = time;
}

function draw(time = performance.now()) {
  if (frames++ % 5 === 0) drawSky(time); // slow twinkling needs few redraws
  drawNetwork(time);
  drawMap();
  moveLens();
}

function tick(time) {
  frame = 0;
  if (!paused) {
    train(1);
    nextExample(time);
  }
  draw(time);
  run();
}

/** Keep animating while on screen. With reduced motion, show the finished result instead. */
function run() {
  if (reducedMotion.matches) {
    if (!paused) train(MAX_STEPS);
    draw();
  } else if (visible && !frame) {
    frame = requestAnimationFrame(tick);
  }
}

function setPaused(value) {
  paused = value;
  const label = paused ? 'Resume' : 'Pause';
  pauseButton.classList.toggle('paused', paused); // swaps the icon
  pauseButton.setAttribute('aria-label', label);
  pauseButton.title = label;
}

function restart() {
  const rand = random(seed);
  points = datasets[form.elements.shape.value](rand, 120);
  added = [];
  network = new Network(SIZES, rand, 0.03);
  history = [];
  result = { loss: 1, accuracy: 0.5 };
  probe = points[0];
  probeSince = performance.now();
  setPaused(false);
  train(3);
  run();
}

function measure() {
  const [area, box] = [hero.getBoundingClientRect(), ground.getBoundingClientRect()];
  sizes = {
    space: fitCanvas(spaceCanvas),
    net: fitCanvas(netCanvas),
    map: fitCanvas(mapCanvas),
    loss: fitCanvas(lossCanvas),
    centre: { x: box.left - area.left + box.width / 2, y: box.top - area.top + box.height / 2 },
    scale: Math.min(box.width, box.height) * 0.445,
  };
  frames = 0;
  placeStars();
  placeNodes();
}

form.addEventListener('change', (event) => {
  if (event.target.name === 'shape') restart();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  seed++;
  restart();
});
pauseButton.addEventListener('click', () => {
  setPaused(!paused);
  run();
});

// The whole section is the map: links and controls keep working, everything else is sky.
const busy = (event) => event.target.closest('a, button, .choices');
const position = (event) => {
  const box = mapCanvas.getBoundingClientRect();
  const [x, y] = toData(event.clientX - box.left, event.clientY - box.top);
  return { x, y };
};
hero.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  hovering = !busy(event);
  if (!hovering) return;
  probe = position(event);
  if (reducedMotion.matches) draw();
});
hero.addEventListener('pointerleave', () => (hovering = false));
// Quick clicks behind the text should not select words. Dragging still does.
hero.addEventListener('mousedown', (event) => {
  if (event.detail > 1 && !busy(event)) event.preventDefault();
});
hero.addEventListener('click', (event) => {
  if (busy(event) || !getSelection().isCollapsed) return;
  const point = { ...position(event), c: Number(form.elements.group.value) };
  points.push(point);
  added.push(point);
  probe = point;
  probeSince = performance.now();
  // Give a trained network room to adapt to the new point.
  network.steps = Math.min(network.steps, MAX_STEPS - 500);
  result.loss = 1;
  evaluateMap(); // show the point at once, even while paused
  run();
});

measure();
restart();
new ResizeObserver(() => {
  measure();
  evaluateMap();
  drawFigures();
  draw();
}).observe(hero);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible) run();
  else {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}).observe(hero);
