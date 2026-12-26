// Shared helpers: seeded randomness, synthetic 2D datasets and colours.

/** Small seeded generator (mulberry32), so every visit starts from the same data. */
export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normally distributed number (Box-Muller). */
export const gaussian = (rand) =>
  Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

/** Each generator returns points {x, y, c}, roughly inside [-1, 1]. */
export const datasets = {
  moons(rand, n, noise = 0.07) {
    return Array.from({ length: n }, (_, i) => {
      const c = i % 2;
      const a = Math.PI * rand();
      const x = c ? 0.32 - 0.62 * Math.cos(a) : -0.32 + 0.62 * Math.cos(a);
      const y = c ? 0.2 - 0.66 * Math.sin(a) : -0.2 + 0.66 * Math.sin(a);
      return { x: x + noise * gaussian(rand), y: y + noise * gaussian(rand), c };
    });
  },

  rings(rand, n, noise = 0.05) {
    return Array.from({ length: n }, (_, i) => {
      const c = i % 3 ? 1 : 0;
      const a = 2 * Math.PI * rand();
      const r = (c ? 0.78 : 0.28) + noise * gaussian(rand);
      return { x: r * Math.cos(a), y: r * Math.sin(a), c };
    });
  },

  spiral(rand, n, noise = 0.025) {
    return Array.from({ length: n }, (_, i) => {
      const c = i % 2;
      const t = Math.sqrt(rand());
      const a = t * 1.45 * Math.PI * 1.4 + c * Math.PI;
      const r = 0.1 + 0.78 * t;
      return {
        x: r * Math.cos(a) + noise * gaussian(rand),
        y: r * Math.sin(a) + noise * gaussian(rand),
        c,
      };
    });
  },

  blobs(rand, n, noise = 0.17) {
    const centres = [[-0.5, 0.42], [0.5, 0.38], [0, -0.45]];
    return Array.from({ length: n }, (_, i) => {
      const c = i % 3;
      return {
        x: centres[c][0] + noise * gaussian(rand),
        y: centres[c][1] + noise * gaussian(rand),
        c,
      };
    });
  },
};

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Resolve a CSS custom property to its current value. */
export const token = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** Run `callback` whenever the page changes between light and dark. */
export function onThemeChange(callback) {
  new MutationObserver(callback).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', callback);
}

/** Size a canvas for the screen's pixel density. Returns its CSS size. */
export function fitCanvas(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
  return { width, height };
}
