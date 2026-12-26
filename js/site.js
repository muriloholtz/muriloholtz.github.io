// Project filter on the home page.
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
