import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Le panneau du téléphone en deux fichiers, polices comprises : le PC les envoie d'un bloc par la
// liaison directe (ADR 0020). À lancer après la construction de l'app, dans le même dossier.
export default defineConfig({
  plugins: [svelte()],
  publicDir: false,
  build: { target: 'chrome120', outDir: 'dist/panneau', emptyOutDir: true, cssCodeSplit: false, assetsInlineLimit: () => true, modulePreload: false,
    rollupOptions: { input: 'src/telephone/main.ts', output: { format: 'es', inlineDynamicImports: true, entryFileNames: 'panneau.js', assetFileNames: 'panneau.[ext]' } } },
});
