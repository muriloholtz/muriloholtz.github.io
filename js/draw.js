// Colours and small canvas helpers shared by the simulator and the theme transition.
export const RED = [255, 45, 72];
export const BLUE = [38, 150, 255];
export const NAVY = [5, 14, 38];
export const CYAN = [56, 196, 255];
export const VIOLET = [150, 70, 255];
export const PALE = [244, 248, 255];

export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const rgba = ([r, g, b], alpha = 1) => `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${alpha})`;

/** Soft light, drawn once per colour and reused: far cheaper than canvas shadows. */
const glows = new Map();
export function glow(context, x, y, radius, colour, alpha) {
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

export function circle(context, x, y, radius, fill) {
  context.beginPath();
  context.arc(x, y, radius, 0, 7);
  context.fillStyle = fill;
  context.fill();
}
