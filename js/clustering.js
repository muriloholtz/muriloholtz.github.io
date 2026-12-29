// K-means and single linkage, both from scratch, running on the same points.
import { datasets, random, reducedMotion, token, fitCanvas } from './data.js';

const form = document.querySelector('#cluster-controls');
const views = {
  kmeans: { canvas: document.querySelector('#kmeans'), score: document.querySelector('#kmeans-score') },
  linkage: { canvas: document.querySelector('#linkage'), score: document.querySelector('#linkage-score') },
};
const NOISE = { moons: 0.03, rings: 0.03, blobs: 0.17 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Every iteration of K-means, as {labels, centres}, until nothing changes. */
function kmeans(points, k, rand) {
  // k-means++ start: spread the first centres out.
  const centres = [points[Math.floor(rand() * points.length)]];
  while (centres.length < k) {
    const weights = points.map((p) => Math.min(...centres.map((c) => distance(p, c))) ** 2);
    let target = rand() * weights.reduce((a, b) => a + b);
    centres.push(points[Math.max(0, weights.findIndex((w) => (target -= w) <= 0))]);
  }
  let current = centres.map(({ x, y }) => ({ x, y }));
  let previous = '';
  const frames = [];
  for (let i = 0; i < 60; i++) {
    const labels = points.map((p) => {
      const d = current.map((c) => distance(p, c));
      return d.indexOf(Math.min(...d));
    });
    frames.push({ labels, centres: current });
    if (labels.join() === previous) break;
    previous = labels.join();
    current = current.map((c, j) => {
      const own = points.filter((_, n) => labels[n] === j);
      if (!own.length) return c;
      return {
        x: own.reduce((s, p) => s + p.x, 0) / own.length,
        y: own.reduce((s, p) => s + p.y, 0) / own.length,
      };
    });
  }
  return frames;
}

/** Single linkage: join the two closest groups until k are left. */
function singleLinkage(points, k) {
  const pairs = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) pairs.push([distance(points[i], points[j]), i, j]);
  }
  pairs.sort((a, b) => a[0] - b[0]);

  const parent = points.map((_, i) => i);
  const root = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const links = [];
  for (const [, i, j] of pairs) {
    if (links.length >= points.length - k) break;
    if (root(i) === root(j)) continue;
    parent[root(i)] = root(j);
    links.push([i, j]);
  }
  // Number the groups by size so the largest always gets the first colour.
  const count = {};
  points.forEach((_, i) => (count[root(i)] = (count[root(i)] || 0) + 1));
  const order = Object.keys(count).sort((a, b) => count[b] - count[a]);
  return { links, labels: points.map((_, i) => order.indexOf(String(root(i)))) };
}

/** Rand index: the share of point pairs that both groupings treat the same way. */
function agreement(points, labels) {
  let same = 0;
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      same += (points[i].c === points[j].c) === (labels[i] === labels[j]);
      total++;
    }
  }
  return same / total;
}

let points, steps, tree, sizes, timer;
let seed = 11;
let progress = 1; // 0 to 1 through the animation

function canvasSetup(view) {
  const context = views[view].canvas.getContext('2d');
  const { width, height } = sizes[view];
  context.clearRect(0, 0, width, height);
  const unit = Math.min(width, height) * 0.46;
  return { context, at: (p) => [width / 2 + p.x * unit, height / 2 - p.y * unit] };
}

function dots(context, at, colours, labels) {
  points.forEach((p, i) => {
    context.beginPath();
    context.arc(...at(p), 4.5, 0, 7);
    context.fillStyle = labels ? colours[labels[i]] : token('--muted');
    context.fill();
  });
}

function draw() {
  const colours = [1, 2, 3, 4, 5, 6].map((i) => token(`--cluster-${i}`));
  const done = progress >= 1;

  const step = steps[Math.min(steps.length - 1, Math.floor(progress * steps.length))];
  const left = canvasSetup('kmeans');
  dots(left.context, left.at, colours, step.labels);
  step.centres.forEach((c, i) => {
    const [x, y] = left.at(c);
    left.context.beginPath();
    left.context.arc(x, y, 10, 0, 7);
    left.context.fillStyle = colours[i];
    left.context.strokeStyle = token('--panel');
    left.context.lineWidth = 4;
    left.context.stroke();
    left.context.fill();
  });

  const right = canvasSetup('linkage');
  right.context.lineWidth = 2;
  for (const [i, j] of tree.links.slice(0, Math.ceil(progress * tree.links.length))) {
    right.context.beginPath();
    right.context.moveTo(...right.at(points[i]));
    right.context.lineTo(...right.at(points[j]));
    right.context.strokeStyle = done ? colours[tree.labels[i]] : token('--muted');
    right.context.stroke();
  }
  dots(right.context, right.at, colours, done && tree.labels);

  const show = (view, labels) => {
    views[view].score.textContent = done ? `${Math.round(agreement(points, labels) * 100)}%` : '…';
  };
  show('kmeans', steps.at(-1).labels);
  show('linkage', tree.labels);
}

function play() {
  cancelAnimationFrame(timer);
  if (reducedMotion.matches) {
    progress = 1;
    return draw();
  }
  const start = performance.now();
  const step = (now) => {
    progress = Math.min(1, Math.max(0, now - start) / 1800);
    draw();
    if (progress < 1) timer = requestAnimationFrame(step);
  };
  timer = requestAnimationFrame(step);
}

function compute(newPoints) {
  const k = Number(form.elements.k.value);
  form.elements.shown.value = k;
  if (newPoints) {
    const shape = form.elements.data.value;
    points = datasets[shape](random(seed), 210, NOISE[shape]);
  }
  steps = kmeans(points, k, random(seed + k));
  tree = singleLinkage(points, k);
}

form.addEventListener('input', (event) => {
  // Start each dataset at its true number of groups.
  if (event.target.name === 'data') form.elements.k.value = event.target.value === 'blobs' ? 3 : 2;
  compute(event.target.name === 'data');
  play();
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  seed++;
  compute(true);
  play();
});

const measure = () => {
  sizes = { kmeans: fitCanvas(views.kmeans.canvas), linkage: fitCanvas(views.linkage.canvas) };
};
measure();
compute(true);
draw();
new ResizeObserver(() => {
  measure();
  draw();
}).observe(views.kmeans.canvas);
document.addEventListener('themechange', draw);
// Play once, the first time the section is properly on screen.
new IntersectionObserver((entries, observer) => {
  if (!entries[0].isIntersecting) return;
  observer.disconnect();
  play();
}, { threshold: 0.6 }).observe(views.kmeans.canvas);
