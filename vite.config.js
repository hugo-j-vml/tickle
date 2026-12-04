import { defineConfig } from 'vite';

// Relative base so the build works on any GitHub Pages path (user.github.io/<repo>/)
export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: false },
});
