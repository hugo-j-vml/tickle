# The Bitter Lesson: scrollytelling

A scroll-driven 3D journey (Three.js) telling of Rich Sutton's essay [The Bitter Lesson](http://www.incompleteideas.net/IncIdeas/BitterLesson.html).

- `content/source.md`: the essay, verbatim. The page is generated from this file.
- `src/world/`: the 3D world. `world.js` chains nine environments (one per section) along a single camera path, `envsA.js` / `envsB.js` build them, `kit.js` has shared materials and helpers.
- `src/main.js`: builds the page from the source text and maps scroll position to the camera journey.

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
```

Pushes to `main` deploy to GitHub Pages via `.github/workflows/deploy.yml`.
Each deploy run is named after the commit subject, so keep subjects short and meaningful.
