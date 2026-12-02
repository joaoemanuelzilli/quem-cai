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
    // só o que o site importa de fora de web/: o motor e as dependências
    fs: { allow: ['.', '../engine', '../node_modules'] },
  },
});
