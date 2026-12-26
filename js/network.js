// A multilayer perceptron written from scratch: 2 inputs, tanh hidden layers,
// one sigmoid output, trained with backpropagation and the Adam optimiser.
import { gaussian } from './data.js';

export class Network {
  constructor(sizes, rand, learningRate = 0.02) {
    this.learningRate = learningRate;
    this.steps = 0;
    this.layers = sizes.slice(1).map((out, i) => {
      const inp = sizes[i];
      const count = (inp + 1) * out; // weights plus one bias per neuron
      const w = new Float64Array(count);
      for (let k = 0; k < count; k++) w[k] = gaussian(rand) * Math.sqrt(1.6 / inp);
      return {
        inp, out, w,
        grad: new Float64Array(count),
        m: new Float64Array(count),
        v: new Float64Array(count),
        a: new Float64Array(out),
        delta: new Float64Array(out),
      };
    });
  }

  /** Probability that (x, y) belongs to class 1. */
  predict(x, y) {
    let input = [x, y];
    const last = this.layers.length - 1;
    for (let l = 0; l <= last; l++) {
      const { inp, out, w, a } = this.layers[l];
      for (let j = 0; j < out; j++) {
        const row = j * (inp + 1);
        let z = w[row + inp];
        for (let i = 0; i < inp; i++) z += w[row + i] * input[i];
        a[j] = l === last ? 1 / (1 + Math.exp(-z)) : Math.tanh(z);
      }
      input = a;
    }
    return input[0];
  }

  /** One full-batch step. Returns the loss and accuracy measured before the update. */
  train(points) {
    const { layers } = this;
    const last = layers.length - 1;
    let loss = 0;
    let correct = 0;
    for (const layer of layers) layer.grad.fill(0);

    for (const p of points) {
      const guess = this.predict(p.x, p.y);
      loss -= Math.log(Math.max(1e-9, p.c ? guess : 1 - guess));
      correct += guess > 0.5 === Boolean(p.c);

      layers[last].delta[0] = guess - p.c;
      for (let l = last; l >= 0; l--) {
        const { inp, out, w, grad, delta } = layers[l];
        const input = l ? layers[l - 1].a : [p.x, p.y];
        for (let j = 0; j < out; j++) {
          const row = j * (inp + 1);
          for (let i = 0; i < inp; i++) grad[row + i] += delta[j] * input[i];
          grad[row + inp] += delta[j];
        }
        if (!l) continue;
        const below = layers[l - 1];
        for (let i = 0; i < inp; i++) {
          let sum = 0;
          for (let j = 0; j < out; j++) sum += delta[j] * w[j * (inp + 1) + i];
          below.delta[i] = sum * (1 - below.a[i] ** 2);
        }
      }
    }

    this.steps++;
    const fix1 = 1 - 0.9 ** this.steps;
    const fix2 = 1 - 0.999 ** this.steps;
    for (const { w, grad, m, v } of layers) {
      for (let k = 0; k < w.length; k++) {
        const g = grad[k] / points.length + 0.0004 * w[k]; // small L2 penalty
        m[k] = 0.9 * m[k] + 0.1 * g;
        v[k] = 0.999 * v[k] + 0.001 * g * g;
        w[k] -= (this.learningRate * (m[k] / fix1)) / (Math.sqrt(v[k] / fix2) + 1e-8);
      }
    }
    return { loss: loss / points.length, accuracy: correct / points.length };
  }
}
