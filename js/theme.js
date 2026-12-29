// The light/dark switch, and the dance that carries the page from one to the other.
//
// The neurons leave the simulator, weave themselves into a braid and sweep across the
// screen, painting the new theme behind them. Then they fly home. On pages without the
// simulator (or when it is scrolled away) the network comes out of the switch itself.
import { fitCanvas, random, reducedMotion } from './data.js';
import { BLUE, CYAN, NAVY, PALE, RED, VIOLET, circle, glow, mix, rgba } from './draw.js';

// Milliseconds since the click
const LEAVE = 750; // time each neuron takes to join the braid
const SWEEP = [420, 2050]; // when the braid crosses the screen
const RETURN = [1640, 800]; // when neurons start flying home, and for how long
const LANDED = 2720;
const FADE = 260; // the dance fades into the resting simulator
const SPREAD = 260; // neurons leave and return slightly out of step

const root = document.documentElement;
const button = document.querySelector('#theme');
const isDark = () => root.dataset.theme === 'dark';

function apply(dark) {
  root.dataset.theme = dark ? 'dark' : 'light';
  button.setAttribute('aria-checked', dark);
  try {
    localStorage.setItem('theme', root.dataset.theme);
  } catch {
    // Storage can be blocked; the choice then lasts for this page only.
  }
  document.dispatchEvent(new Event('themechange')); // charts drawn on canvas repaint
}

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => ((v = clamp(v)), v * v * v * (v * (6 * v - 15) + 10));

/** A small network folded inside the switch, for pages without the simulator. */
function pocketNetwork() {
  const sizes = [2, 8, 8, 1];
  const rand = random(7);
  const nodes = sizes.flatMap((count, l) =>
    Array.from({ length: count }, () => ({ r: l === 3 ? 18 : 10, colour: l === 3 ? RED : CYAN })));
  const edges = [];
  let first = 0;
  sizes.slice(1).forEach((count, l) => {
    for (let i = 0; i < sizes[l]; i++) {
      for (let j = 0; j < count; j++) edges.push({ a: first + i, b: first + sizes[l] + j, strength: rand(), bend: (rand() - 0.5) * 60 });
    }
    first += sizes[l];
  });
  return {
    pocket: true,
    nodes,
    edges,
    dots: Array.from({ length: 70 }, (_, i) => ({ colour: i % 3 ? BLUE : RED })),
    places() {
      const box = button.getBoundingClientRect();
      const home = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      return { nodes: nodes.map(() => home), dots: this.dots.map(() => home) };
    },
    land() {},
  };
}

/** The simulator answers this event by handing over its neurons, if it is on screen. */
function borrowNetwork() {
  const event = new CustomEvent('network:borrow', { detail: {} });
  document.dispatchEvent(event);
  return event.detail.network ?? pocketNetwork();
}

function dance(dark) {
  const cast = borrowNetwork();
  const canvas = document.createElement('canvas');
  canvas.id = 'dance';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const { width, height } = fitCanvas(canvas);
  const context = canvas.getContext('2d');
  context.lineCap = context.lineJoin = 'round';

  const forward = dark ? 1 : -1; // dark arrives from the left, light from the right
  const twist = Math.min(38, 18 + width * 0.016); // half the width of the braid
  const pitch = Math.min(300, height / 2.4); // length of one full turn
  const margin = twist * 2 + 60;
  const rand = random(3);

  const home = cast.places();
  // Neurons take their places in the braid from top to bottom, so few paths cross at first.
  const order = home.nodes.map((_, i) => i).sort((a, b) => home.nodes[a].y - home.nodes[b].y);
  const dancers = cast.nodes.map((node, i) => {
    const rank = order.indexOf(i);
    return { ...node, rank, strand: rank % 3, y: ((rank + 0.5) / order.length) * height, late: rand() * SPREAD, lean: rand() < 0.5 ? -1 : 1 };
  });
  const dust = cast.dots.map((dot) => ({
    ...dot, y: rand() * height, trail: 10 + 190 * rand() ** 2, late: rand() * SPREAD, phase: rand() * 6.3, lean: rand() < 0.5 ? -1 : 1,
  }));

  // ---------- Shape of the braid ----------
  let time = 0;
  const front = () => {
    const t = clamp((time - SWEEP[0]) / (SWEEP[1] - SWEEP[0]));
    const eased = t * t * (3 - 2 * t);
    return forward > 0 ? -margin + eased * (width + 2 * margin) : width + margin - eased * (width + 2 * margin);
  };
  const edge = (y) => front() + twist * 0.9 * Math.sin((y / height) * 5.2 + time / 420);
  const strandAt = (strand, y) => {
    const angle = (y / pitch) * 6.283 + (strand * 6.283) / 3 + (forward * time) / 260;
    // Going over and under twice per turn is what makes three lines a braid.
    return { x: edge(y) + twist * Math.sin(angle), depth: Math.sin(2 * angle) };
  };

  /** How much a dancer belongs to the braid: 0 at home, 1 in formation. */
  const belonging = ({ late }) =>
    smooth((time - late) / LEAVE) * (1 - smooth((time - RETURN[0] - late) / RETURN[1]));

  /** Between home and the braid, dancers travel along an arc. */
  function travel(from, to, w, lean) {
    const arc = Math.sin(Math.PI * w) * 0.22 * lean;
    return { x: from.x + (to.x - from.x) * w - (to.y - from.y) * arc, y: from.y + (to.y - from.y) * w + (to.x - from.x) * arc };
  }

  // ---------- Drawing ----------
  const strandColours = [CYAN, VIOLET, RED];

  function drawBraid(presence) {
    if (presence <= 0) return;
    const step = 7;
    // The braid grows from the middle of the screen outwards.
    const reach = (height / 2 + step) * Math.min(1, presence * 1.3);
    // Split each strand where it passes from under the others to over them.
    const runs = [];
    for (let strand = 0; strand < 3; strand++) {
      let run;
      let last;
      for (let y = height / 2 - reach; y <= height / 2 + reach; y += step) {
        const { x, depth } = strandAt(strand, y);
        const over = depth >= 0;
        if (!run || run.over !== over) {
          run = { strand, over, line: last ? [last] : [] };
          runs.push(run);
        }
        last = [x, y];
        run.line.push(last);
      }
    }
    runs.sort((p, q) => p.over - q.over);
    context.globalAlpha = Math.min(1, presence * 1.4);
    for (const { strand, over, line } of runs) {
      const colour = strandColours[strand];
      context.beginPath();
      line.forEach((point) => context.lineTo(...point));
      // The dark rim separates crossing strands. Flat ends keep the joins invisible.
      for (const [lineWidth, style, cap] of [
        [16, rgba(colour, 0.14), 'butt'],
        [9, rgba(NAVY, 0.6), 'butt'],
        [5, rgba(mix(colour, PALE, over ? 0.24 : 0.06)), 'round'],
      ]) {
        context.lineCap = cap;
        context.lineWidth = lineWidth;
        context.strokeStyle = style;
        context.stroke();
      }
    }
    context.lineCap = 'round';
    context.globalAlpha = 1;
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    const now = cast.places();
    const presence = smooth((time - 250) / 650) * (1 - smooth((time - RETURN[0] - 180) / 420));

    dust.forEach((dot, i) => {
      const w = belonging(dot);
      const y = dot.y + 16 * Math.sin(time / 300 + dot.phase);
      const target = { x: edge(y) - forward * dot.trail + 12 * Math.cos(time / 240 + dot.phase), y };
      const { x, y: at } = travel(now.dots[i], target, w, dot.lean);
      const size = cast.pocket ? Math.min(1, w * 3) : 1;
      if (!size) return;
      glow(context, x, at, 15 * size, dot.colour, 0.75);
      circle(context, x, at, 4.6 * size, rgba(mix(dot.colour, PALE, 0.25)));
    });

    const spots = dancers.map((dancer, i) => {
      const w = belonging(dancer);
      const y = dancer.y + 10 * Math.sin(time / 350 + dancer.rank);
      const { x, depth } = strandAt(dancer.strand, y);
      return { ...travel(now.nodes[i], { x, y }, w, dancer.lean), w, depth };
    });

    for (const { a, b, strength, bend, active } of cast.edges) {
      const [p, q] = [spots[a], spots[b]];
      const w = Math.max(p.w, q.w);
      const alpha = (0.12 + 0.5 * strength) * (1 - 0.72 * w) * (cast.pocket ? Math.min(1, w * 2) : 1);
      const reach = (q.x - p.x) * 0.45;
      const sway = bend * (1 + 2.5 * Math.sin(Math.PI * w)); // connections whip as they let go
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.bezierCurveTo(p.x + reach, p.y + sway, q.x - reach, q.y - sway, q.x, q.y);
      context.lineWidth = active ? 3.5 : 0.6 + 2.2 * strength;
      context.strokeStyle = active ? rgba([176, 108, 255], 1 - 0.6 * w) : rgba(mix(BLUE, CYAN, strength), alpha);
      context.stroke();
    }

    drawBraid(presence);

    dancers.forEach(({ r, colour }, i) => {
      const { x, y, w, depth } = spots[i];
      const size = r * (1 + 0.22 * depth * w) * (cast.pocket ? Math.min(1, w * 2) : 1);
      if (size < 0.5) return;
      glow(context, x, y, size * 3, colour, 0.65);
      circle(context, x, y, size, rgba(colour));
      circle(context, x, y, size * 0.74, rgba(NAVY));
      circle(context, x, y, size * 0.5, rgba(mix(colour, PALE, 0.35)));
    });
  }

  /** Cut the new page along the wavy middle of the braid. */
  function cut() {
    const points = [];
    for (let i = 0; i <= 28; i++) points.push(`${edge((i / 28) * height).toFixed(1)}px ${((i / 28) * 100).toFixed(2)}%`);
    const side = forward > 0 ? '0' : '100%';
    root.style.setProperty('--cut-path', `polygon(${side} 0, ${points.join(', ')}, ${side} 100%)`);
  }

  // ---------- Running ----------
  draw();
  cut();
  root.classList.add('dancing');

  let transition;
  let revealed = false;
  function reveal() {
    revealed = true;
    if (transition) transition.skipTransition(); // gives the page back while neurons fly home
    else apply(dark);
  }

  return new Promise((resolve) => {
    let previous;
    function step(stamp) {
      // Never jump ahead after a slow frame, such as the browser taking its snapshot.
      time += previous === undefined ? 0 : Math.min(40, stamp - previous);
      previous = stamp;
      draw();
      if (!revealed) {
        cut();
        const middle = (SWEEP[0] + SWEEP[1]) / 2;
        if (time >= (transition ? SWEEP[1] : middle)) reveal();
      }
      if (time >= LANDED && !canvas.dataset.landed) {
        canvas.dataset.landed = 'yes';
        cast.land();
      }
      canvas.style.opacity = 1 - clamp((time - LANDED) / FADE);
      if (time < LANDED + FADE) return requestAnimationFrame(step);
      canvas.remove();
      root.classList.remove('dancing');
      root.style.removeProperty('--cut-path');
      resolve();
    }
    const start = () => requestAnimationFrame(step);

    if (!document.startViewTransition) return start();
    transition = document.startViewTransition(() => apply(dark));
    transition.finished.catch(() => {});
    // If the browser refuses the snapshot, the theme has still changed: just dance.
    transition.ready.then(start, start);
  });
}

let busy = false;
button.addEventListener('click', async () => {
  if (busy) return;
  if (reducedMotion.matches) return apply(!isDark());
  busy = true;
  try {
    await dance(!isDark());
  } finally {
    busy = false;
  }
});

button.setAttribute('aria-checked', isDark());
// Keep other open tabs in step.
addEventListener('storage', (event) => {
  if (event.key === 'theme' && !busy && event.newValue && event.newValue !== root.dataset.theme) apply(event.newValue === 'dark');
});
