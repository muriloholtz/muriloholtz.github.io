// Interactive results for the brain tumour study.
// Every number comes from the outputs saved in brain_tumor_classification.ipynb.

// ---------- Scan comparison ----------
const compare = document.querySelector('#compare');
const slider = document.querySelector('#compare-slider');
slider.addEventListener('input', () => compare.style.setProperty('--cut', `${slider.value}%`));
document.querySelector('#scan-choice').addEventListener('change', (event) => {
  const view = event.target.value;
  const [scan, cam] = compare.querySelectorAll('img');
  scan.src = `assets/img/mri-${view}.webp`;
  scan.alt = `${view === 'axial' ? 'Axial' : 'Coronal'} MRI scan with a visible tumor`;
  cam.src = `assets/img/cam-${view}.webp`;
});

// ---------- Confusion matrix ----------
const classes = ['glioma', 'no tumor', 'meningioma', 'pituitary'];
const matrix = [ // rows: true class, columns: predicted class
  [173, 0, 0, 0],
  [0, 190, 0, 0],
  [0, 1, 160, 4],
  [0, 0, 0, 171],
];
const table = document.querySelector('#matrix');
const note = document.querySelector('#matrix-note');
const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)}%`;
const scans = (n) => `${n} ${n === 1 ? 'scan' : 'scans'}`;

table.querySelectorAll('tbody td').forEach((cell) => {
  const row = cell.parentElement.sectionRowIndex;
  const column = cell.cellIndex - 1;
  const button = cell.querySelector('button');
  const describe = () => {
    const value = matrix[row][column];
    const actual = matrix[row].reduce((a, b) => a + b);
    const predicted = matrix.reduce((sum, r) => sum + r[column], 0);
    table.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === button));
    note.textContent = row === column
      ? `${classes[row]}: ${value} of ${actual} scans recognized (recall ${percent(value, actual)}). When the model answers “${classes[row]}”, it is right ${percent(value, predicted)} of the time (precision).`
      : value
        ? `${scans(value)} of ${classes[row]} mistaken for ${classes[column]}, out of ${actual}.`
        : `No ${classes[row]} scan was mistaken for ${classes[column]}.`;
  };
  button.addEventListener('click', describe);
  button.addEventListener('pointerenter', describe);
  button.addEventListener('focus', describe);
});

// ---------- Validation accuracy, per epoch, for each of the 5 folds ----------
const folds = [
  [94.83, 97.53, 97.77, 97.53, 97.53, 99.2, 99.12, 99.6, 99.36, 99.28, 99.05, 99.36, 99.28, 99.28, 99.28, 99.28, 99.28, 99.28, 99.2, 99.28, 99.2, 99.28, 99.2, 99.2, 99.28, 99.28, 99.2, 99.2, 99.2, 99.2],
  [92.28, 82.18, 89.98, 98.17, 98.09, 98.41, 97.93, 98.73, 98.73, 98.65, 98.49, 98.33, 98.49, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57],
  [78.76, 91.01, 95.94, 90.14, 94.91, 97.93, 98.57, 98.97, 98.65, 98.65, 98.49, 98.65, 98.73, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57, 98.57],
  [88.78, 67.86, 96.02, 95.62, 96.1, 97.69, 98.65, 98.73, 98.81, 98.57, 98.65, 98.89, 98.81, 98.97, 98.89, 98.97, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05, 99.05],
  [93.39, 90.45, 95.46, 96.74, 98.33, 98.41, 98.65, 95.06, 97.05, 98.49, 98.81, 99.28, 98.81, 99.12, 98.89, 98.96, 98.96, 98.96, 98.96, 98.96, 98.96, 98.96, 99.28, 98.96, 98.96, 98.96, 98.96, 98.96, 98.96, 98.96],
];
const mean = folds[0].map((_, i) => folds.reduce((sum, f) => sum + f[i], 0) / folds.length);

const svg = document.querySelector('#curves');
const curveNote = document.querySelector('#curves-note');
const NS = 'http://www.w3.org/2000/svg';
const LOW = 65;
let active = 29;

function add(name, attributes, text) {
  const node = document.createElementNS(NS, name);
  for (const key in attributes) node.setAttribute(key, attributes[key]);
  if (text) node.textContent = text;
  svg.append(node);
  return node;
}

function drawCurves() {
  const width = svg.clientWidth;
  const height = svg.clientHeight;
  const pad = { left: 46, right: 12, top: 14, bottom: 34 };
  const x = (i) => pad.left + (i / 29) * (width - pad.left - pad.right);
  const y = (v) => pad.top + ((100 - v) / (100 - LOW)) * (height - pad.top - pad.bottom);
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

  for (const v of [70, 80, 90, 100]) {
    add('line', { x1: pad.left, x2: width - pad.right, y1: y(v), y2: y(v), class: 'grid' });
    add('text', { x: pad.left - 8, y: y(v) + 5, 'text-anchor': 'end' }, `${v}%`);
  }
  for (const e of [1, 10, 20, 30]) {
    add('text', { x: x(e - 1), y: height - 8, 'text-anchor': e === 30 ? 'end' : 'middle' }, e === 1 ? '1' : e === 30 ? 'epoch 30' : `${e}`);
  }
  const path = (values) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  folds.forEach((fold) => add('path', { d: path(fold), class: 'fold' }));
  add('path', { d: path(mean), class: 'mean' });
  add('line', { x1: x(active), x2: x(active), y1: pad.top, y2: height - pad.bottom, class: 'cursor' });
  folds.forEach((fold) => add('circle', { cx: x(active), cy: y(fold[active]), r: 3.5, class: 'fold-dot' }));
  add('circle', { cx: x(active), cy: y(mean[active]), r: 6, class: 'mean-dot' });

  const now = folds.map((f) => f[active]);
  curveNote.textContent =
    `Epoch ${active + 1}: average ${mean[active].toFixed(1)}%, folds from ${Math.min(...now).toFixed(1)}% to ${Math.max(...now).toFixed(1)}%.`;
  svg.inverse = (px) => Math.round(((px - pad.left) / (width - pad.left - pad.right)) * 29);
}
function select(epoch) {
  active = Math.max(0, Math.min(29, epoch));
  drawCurves();
}
svg.addEventListener('pointermove', (e) => select(svg.inverse(e.clientX - svg.getBoundingClientRect().left)));
svg.addEventListener('pointerdown', (e) => select(svg.inverse(e.clientX - svg.getBoundingClientRect().left)));
svg.addEventListener('keydown', (e) => {
  const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!move) return;
  e.preventDefault();
  select(active + move);
});
new ResizeObserver(drawCurves).observe(svg);
