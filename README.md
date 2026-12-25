# Comeback Tracker

A phone-first, read-only training dashboard: nutrition, gym, swimming, running and body progress.

The app contains **no data**. On first open it asks for a GitHub repo (`owner/repo`) and a
fine-grained, read-only token. It reads JSON files from that repo's `data/` folder straight from the
GitHub API. The token stays in the browser's local storage on that device.

Expected files: `data/targets.json`, `schedule.json`, `body.json`, `gym.json`, `swim.json`, `run.json`
and `data/food/YYYY-MM-DD.json` (one per day). See `src/lib/types.ts` for their shapes.

## Develop

```sh
npm install
npm run dev
```

On Windows machines where Smart App Control blocks native Node add-ons, set `NAPI_RS_FORCE_WASI=1`
before `npm run dev` / `npm run build` to use the WebAssembly builds.

## Check it

`tools/` drives the app in Edge at iPhone 15 size, with data served from a local clone of the data repo.

```sh
node tools/shoot.cjs http://localhost:4173/ <data repo> <output dir> [ISO time]     # screenshots of every screen
node tools/gestures.cjs http://localhost:4173/ <data repo> <output dir>             # swipes, sheets, back, layout
node tools/icons.cjs public                                                         # redraw the app icon
```

Photos are from Unsplash (Unsplash License). The font is Archivo (SIL Open Font License), bundled in `src/assets`.

Pushing to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).
