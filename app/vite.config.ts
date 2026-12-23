import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Réglages recommandés par Tauri : port fixe, pas d'écran effacé, cible du WebView2 de Windows.
export default defineConfig({
  plugins: [svelte()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: 'chrome120', sourcemap: false, chunkSizeWarningLimit: 800,
    // Deux pages : l'app du PC, et le panneau que le PC sert au téléphone (ADR 0020).
    rollupOptions: { input: ['index.html', 'telephone.html'] } },
});
