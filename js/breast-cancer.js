// One square per test patient, colored by how the chosen model classified them.
// Counts come from the confusion matrices saved in Murilo_Holtz_IA.ipynb.
const models = {
  forest: { name: 'Random forest', missed: 2, alarms: 3 },
  logistic: { name: 'Logistic regression', missed: 3, alarms: 4 },
  knn: { name: 'K-nearest neighbors', missed: 6, alarms: 1 },
  tree: { name: 'Decision tree', missed: 2, alarms: 7 },
};
const MALIGNANT = 53;
const BENIGN = 90;

const malignant = document.querySelector('#malignant');
const benign = document.querySelector('#benign');
const summary = document.querySelector('#model-summary');
const fill = (box, count) => box.append(...Array.from({ length: count }, () => document.createElement('i')));
fill(malignant, MALIGNANT);
fill(benign, BENIGN);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function show(key) {
  const { name, missed, alarms } = models[key];
  [...malignant.children].forEach((square, i) => square.classList.toggle('wrong', i >= MALIGNANT - missed));
  [...benign.children].forEach((square, i) => square.classList.toggle('wrong', i >= BENIGN - alarms));
  const accuracy = (100 * (MALIGNANT + BENIGN - missed - alarms)) / (MALIGNANT + BENIGN);
  document.querySelector('#malignant-note').textContent = `${MALIGNANT - missed} found, ${missed} missed`;
  document.querySelector('#benign-note').textContent =
    `${BENIGN - alarms} cleared, ${plural(alarms, 'false alarm', 'false alarms')}`;
  summary.textContent =
    `${name}: ${accuracy.toFixed(1)}% accuracy, ${((100 * (MALIGNANT - missed)) / MALIGNANT).toFixed(1)}% of malignant cases found.`;
}
const form = document.querySelector('#models');
form.addEventListener('change', () => show(form.elements.model.value));
show(form.elements.model.value);
