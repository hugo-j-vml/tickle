# The Bitter Lesson: scrollytelling

A scroll-driven WebGL telling of Rich Sutton's essay [The Bitter Lesson](http://www.incompleteideas.net/IncIdeas/BitterLesson.html).

- `content/source.md`: the essay, verbatim. The page is generated from this file.
- `src/shaders.js`: the nine particle scenes (one per section), computed entirely on the GPU.
- `src/gl.js`: Three.js renderer setup, one `Points` draw call, adaptive quality.
- `src/main.js`: builds the page from the source text and maps scroll position to scenes.

```bash
npm install
npm run dev      # local dev server
npm run build    # production build into dist/
```

Pushes to `main` deploy to GitHub Pages via `.github/workflows/deploy.yml`.
Each deploy run is named after the commit subject, so keep subjects short and meaningful.
