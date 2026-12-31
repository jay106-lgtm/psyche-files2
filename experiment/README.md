# THE PSYCHE FILES

Cinematic interactive psychological thriller archive built with **HTML5, CSS3, Vanilla ES6+ JavaScript, GSAP (+ ScrollTrigger), LocalStorage, Google Fonts, and Lucide icons**.

Contains two complete playable case files:
- **CASE 001 — The Last Guest** (Murder Mystery)
- **CASE 002 — The Zero-Day Heist** (Psychological Heist Thriller)

## Running Locally

Because ES modules and JSON narrative files are loaded via `fetch()`, serve the directory over a local HTTP server:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Deploying to GitHub Pages

1. Push or upload the **contents** of this folder so `index.html`, `.nojekyll`, `css/`, `js/`, `data/`, and `assets/` all sit at the **root** of your GitHub repository (keeping the exact lowercase folder names).
   - If uploading via the GitHub web UI, **do not flatten folders** — drag the `css`, `js`, `data`, and `assets` folders together with `index.html` and `.nojekyll` into the repository, or push using Git / GitHub Desktop.
   - Tip: GitHub's web uploader hides dotfiles like `.nojekyll` in some file pickers; pushing via Git or GitHub Desktop keeps it automatically.
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **Deploy from a branch**, pick **`main`** and **`/ (root)`**, then click **Save**.
4. Open the published URL shown by GitHub Pages (`https://<username>.github.io/<repo>/`). Do **not** open `index.html` using GitHub's raw file viewer or a single-file previewer.

## Project Structure

- `index.html` — Semantic shell (uses clean `./` relative paths compatible with GitHub Pages subpaths)
- `.nojekyll` — Tells GitHub Pages to serve all folders and assets statically
- `css/` — `base.css`, `components.css`, `animations.css`, `responsive.css`
- `js/` — Modular ES6+ application (`app.js`, `state-manager.js`, `storage-manager.js`, `data-loader.js`, `data-validator.js`, `audio-manager.js`, `animation-manager.js`, `scene-manager.js`, `navigation.js`, `investigation-engine.js`, `evidence-manager.js`, `evidence-board.js`, `tutorial-engine.js`, `report-engine.js`, `ui-renderer.js`)
- `data/` — `manifest.json`, `cases/`, `characters/`, `evidence/`, `tutorial/`
- `assets/images/` — Case artwork, environments, and unique character portraits
