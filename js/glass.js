// Liquid glass, without a library. The ideas come from github.com/rdev/liquid-glass-react:
// a filter bends what is behind each piece near its rim and splits the colours slightly,
// the highlight follows the pointer, and selections move like a drop.
import { reducedMotion } from './data.js';

// ---------- Refraction ----------

// Only Chromium can run an SVG filter on a backdrop. Elsewhere the CSS blur stays.
const canRefract = navigator.userAgentData?.brands.some(({ brand }) => brand === 'Chromium') ?? false;
const SVG = 'http://www.w3.org/2000/svg';

/**
 * Draw where each pixel of a rounded shape should look: red holds the horizontal shift
 * and green the vertical one. `bend` is the shift at the rim, `zoom` magnifies the whole piece.
 */
function shiftMap(width, height, { bezel, bend, zoom }) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const radius = Math.min(width, height) / 2;
  const most = bend + (zoom * Math.max(width, height)) / 2;
  for (let y = 0, n = 0; y < height; y++) {
    for (let x = 0; x < width; x++, n += 4) {
      const [cx, cy] = [x + 0.5 - width / 2, y + 0.5 - height / 2];
      // Vector from the closest point of the shape's spine, and the depth inside the rim
      const dx = cx - Math.sign(cx) * Math.min(Math.abs(cx), width / 2 - radius);
      const dy = cy - Math.sign(cy) * Math.min(Math.abs(cy), height / 2 - radius);
      const distance = Math.hypot(dx, dy) || 1;
      const t = Math.min(1, Math.max(0, 1 - (radius - distance) / bezel));
      const shift = bend * (1 - Math.sqrt(1 - t * t)); // the profile of a rounded glass edge
      image.data[n] = 127.5 + 127.5 * ((-dx / distance) * shift - cx * zoom) / most;
      image.data[n + 1] = 127.5 + 127.5 * ((-dy / distance) * shift - cy * zoom) / most;
      image.data[n + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return { href: canvas.toDataURL(), scale: most * 2 };
}

let filters;
function refract(element, { blur = 0, spread = 0.08, ...shape }) {
  if (!canRefract) return;
  if (!filters) {
    filters = document.createElementNS(SVG, 'svg');
    filters.setAttribute('class', 'filters');
    filters.setAttribute('aria-hidden', 'true');
    document.body.append(filters);
  }
  const id = `glass-${filters.children.length}`;
  const filter = document.createElementNS(SVG, 'filter');
  filter.id = id;
  filters.append(filter);

  let size = '';
  new ResizeObserver(() => {
    const [width, height] = [element.offsetWidth, element.offsetHeight];
    if (!width || size === `${width} ${height}`) return;
    size = `${width} ${height}`;
    const { href, scale } = shiftMap(width, height, shape);
    // Each colour bends a little differently, like light through real glass.
    const channel = (name, k, row) => `
      <feDisplacementMap in="soft" in2="map" scale="${scale * k}" xChannelSelector="R" yChannelSelector="G"/>
      <feColorMatrix values="${[0, 1, 2].map((r) => (r === row ? [0, 1, 2, 3, 4].map((c) => +(c === row)).join(' ') : '0 0 0 0 0')).join(' ')} 0 0 0 1 0" result="${name}"/>`;
    for (const [key, value] of Object.entries({ x: 0, y: 0, width, height, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) filter.setAttribute(key, value);
    filter.innerHTML = `
      <feImage href="${href}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" result="map"/>
      ${blur ? `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="soft"/>` : '<feOffset in="SourceGraphic" result="soft"/>'}
      ${channel('r', 1 + spread, 0)}${channel('g', 1, 1)}${channel('b', 1 - spread, 2)}
      <feBlend in="r" in2="g" mode="screen"/>
      <feBlend in2="b" mode="screen"/>`;
    element.style.setProperty('--refraction', `url(#${id})`);
  }).observe(element);
}

const bar = document.querySelector('.top');
refract(bar, { blur: 5, bezel: 24, bend: 34, zoom: 0 });
const lens = document.querySelector('#lens');
if (lens) refract(lens, { bezel: 24, bend: 18, zoom: 0.3, spread: 0.06 });

// ---------- The bar adapts to what is behind it ----------

const nights = document.querySelectorAll('.hero, footer.band');
function adapt() {
  const middle = bar.getBoundingClientRect().top + bar.offsetHeight / 2;
  bar.classList.toggle('night', [...nights].some((section) => {
    const { top, bottom } = section.getBoundingClientRect();
    return top < middle && bottom > middle;
  }));
}
addEventListener('scroll', adapt, { passive: true });
addEventListener('resize', adapt);
adapt();

// ---------- Highlights turn towards the pointer ----------

const pieces = document.querySelectorAll('.top, .choices, #theme, #lens');
let pointer;
addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
  if (!pointer) {
    requestAnimationFrame(() => {
      const boxes = [...pieces].map((piece) => piece.getBoundingClientRect());
      boxes.forEach(({ left, top, width, height, bottom }, i) => {
        if (bottom < 0 || top > innerHeight) return;
        const angle = Math.atan2(pointer.y - top - height / 2, pointer.x - left - width / 2);
        pieces[i].style.setProperty('--light', `${(angle * 180) / Math.PI - 90}deg`);
      });
      pointer = undefined;
    });
  }
  pointer = { x: event.clientX, y: event.clientY };
}, { passive: true });

// ---------- A drop marks the chosen option ----------

for (const group of document.querySelectorAll('.choices')) {
  const drop = document.createElement('b');
  drop.className = 'drop';
  drop.setAttribute('aria-hidden', 'true');
  group.prepend(drop);
  let left = 0;
  const place = () => {
    const label = group.querySelector('input:checked')?.parentElement;
    if (!label) return;
    // The leading side moves first and the trailing side catches up, so the drop stretches.
    drop.classList.toggle('backwards', label.offsetLeft < left);
    left = label.offsetLeft;
    drop.style.left = `${left}px`;
    drop.style.right = `${group.clientWidth - left - label.offsetWidth}px`;
    drop.style.top = `${label.offsetTop}px`;
    drop.style.height = `${label.offsetHeight}px`;
  };
  group.addEventListener('change', () => {
    drop.classList.add('moving');
    place();
  });
  new ResizeObserver(() => {
    drop.classList.remove('moving');
    place();
  }).observe(group);
}
