import { defineConfig } from 'vite';

// Raiz do Vite = web/. O motor de cálculo fica em ../engine e é compartilhado com os testes.
export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
  },
  server: {
    fs: { allow: ['..'] },
  },
});
