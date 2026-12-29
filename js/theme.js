// The light/dark switch: a short crossfade while the knob slides across.
import { reducedMotion } from './data.js';

const root = document.documentElement;
const button = document.querySelector('#theme');
const isDark = () => root.dataset.theme === 'dark';

function apply(dark) {
  root.dataset.theme = dark ? 'dark' : 'light';
  button.setAttribute('aria-checked', dark);
  document.dispatchEvent(new Event('themechange')); // charts drawn on canvas repaint
}

function change() {
  const dark = !isDark();
  apply(dark);
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  } catch {
    // Storage can be blocked; the choice then lasts for this page only.
  }
}

button.addEventListener('click', () => {
  if (reducedMotion.matches || !document.startViewTransition) change();
  else document.startViewTransition(change);
});

button.setAttribute('aria-checked', isDark());
// Keep other open tabs in step.
addEventListener('storage', (event) => {
  if (event.key === 'theme' && event.newValue) apply(event.newValue === 'dark');
});
