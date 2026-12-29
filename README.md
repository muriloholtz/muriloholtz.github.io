# muriloholtz.github.io

My data science and machine learning portfolio: <https://muriloholtz.github.io>

Plain HTML, CSS and JavaScript modules, with no framework, dependencies or build step. GitHub Pages serves the files as they are.

## What is where

| Path | Contents |
| --- | --- |
| `index.html` | Home: projects, live neural network and clustering comparison |
| `about.html` | About me |
| `p1dsml.html`, `p2dsml.html` | Case studies: brain tumors and breast cancer |
| `404.html` | Page shown for unknown addresses |
| `styles.css` | All styles. Colors for both themes are variables at the top |
| `js/network.js` | Neural network with backpropagation and Adam, written from scratch |
| `js/hero.js` | Draws and trains that network at the top of the home page |
| `js/clustering.js` | K-means and single linkage, written from scratch |
| `js/brain-tumor.js`, `js/breast-cancer.js` | Interactive results, with numbers taken from the project notebooks |
| `js/theme.js` | Light/dark switch |
| `js/glass.js` | Liquid glass: refraction, highlights and the sliding selection. Idea from [liquid-glass-react](https://github.com/rdev/liquid-glass-react) |
| `js/data.js` | Helpers shared by the other scripts |
| `js/site.js` | Project filter |
| `design/` | Design portfolio (separate styles) |

## Run it locally

JavaScript modules need a server, so opening the file directly is not enough:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Change styles or scripts

Browsers keep old files for a while. After editing `styles.css` or a script, raise the number after `?v=` wherever a page loads it, so returning visitors do not get the new page with old files.

## Add a project

Copy an `<article class="card">` in `index.html`, change its image, text and links, and set `data-topics` to any of `ml`, `data` and `web` so the filter finds it.

The Archivo typeface is distributed under the SIL Open Font License (`assets/fonts/OFL.txt`).
