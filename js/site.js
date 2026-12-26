// Shared by every page: the light/dark switch and the project filter.
const root = document.documentElement;
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const toggle = document.querySelector('#theme');

const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);
const describe = () => toggle.setAttribute('aria-label', isDark() ? 'Use light theme' : 'Use dark theme');

toggle.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try {
    localStorage.setItem('theme', root.dataset.theme);
  } catch {
    // Storage can be blocked; the theme then lasts for this page only.
  }
  describe();
});
systemDark.addEventListener('change', describe);
describe();

const filter = document.querySelector('#filter');
if (filter) {
  const cards = [...document.querySelectorAll('[data-topics]')];
  const count = document.querySelector('#filter-count');
  const apply = () => {
    const topic = filter.elements.topic.value;
    const shown = cards.filter((card) => {
      card.hidden = topic !== 'all' && !card.dataset.topics.split(' ').includes(topic);
      return !card.hidden;
    });
    count.textContent = `${shown.length} ${shown.length === 1 ? 'project' : 'projects'} shown`;
  };
  filter.addEventListener('change', () =>
    document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? document.startViewTransition(apply)
      : apply());
}
