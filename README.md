# THE PSYCHE FILES — Milestone 1 Prototype

Cinematic noir interactive psychological investigation prototype built with **HTML5, CSS3, Vanilla ES6+ JavaScript, GSAP (+ ScrollTrigger), LocalStorage, Google Fonts, and Lucide icons**.

> **Prototype Notice:** All narrative entries inside `CASE-001 — The Last Guest` beyond the core premise (Adrian Voss, missing painting, six guests, three central questions) are **clearly labelled interface demonstration content**. No canonical murder solution, character history, or final continuity has been invented.

## Running Locally

Because ES modules and JSON narrative files are loaded via `fetch()`, serve the directory over a local HTTP server:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080` in your browser.

## Architecture

- `index.html` — Semantic shell (Preloader, Opening Title, Archive/Case Selection, Case 001 Intro, Investigation Workspace, Modal & Toast layers)
- `css/` — `base.css`, `components.css`, `animations.css`, `responsive.css`
- `js/`
  - `app.js` — Orchestrator & bootstrap
  - `storage-manager.js` — Versioned LocalStorage persistence (`the_psyche_files_store`, schema v1)
  - `data-loader.js` — External JSON narrative loader
  - `data-validator.js` — Validates missing scene references, invalid branch destinations, missing evidence dependencies, duplicate IDs, and invalid character references
  - `state-manager.js` — Reactive central application state
  - `audio-manager.js` — Optional synthesized Web Audio API soundscape (**OFF by default**, persistent toggle)
  - `animation-manager.js` — GSAP choreography with `prefers-reduced-motion` support
  - `scene-manager.js` — Asset preloader & curtain scene transitions
  - `navigation.js` — Screen & workspace module routing
  - `investigation-engine.js` — Branching engine (conditional unlocking, hidden paths, decision-dependent dialogue, reconvergence, immutable decision recording, multi-ending completion)
  - `evidence-manager.js` — Discovery, inspection flags, inaccessible branch state
  - `evidence-board.js` — Interactive SVG+DOM draggable graph board persisted as structured data
  - `report-engine.js` — Psychological Observation Report across 5 analytical dimensions
  - `ui-renderer.js` — Safe escaped DOM renderer for all screens and modules
- `data/`
  - `manifest.json`
  - `cases/case-catalog.json`, `cases/case-001.json`
  - `characters/case-001-characters.json`
  - `evidence/case-001-evidence.json`
- `assets/images/` — Cohesive noir visual plates & evidence photography

## Replacing With Canonical Narrative Content

Drop canonical JSON files into `data/cases/`, `data/characters/`, and `data/evidence/` matching the existing schema. On load, `data-validator.js` checks every cross-reference and reports any missing dependency or duplicate identifier.

