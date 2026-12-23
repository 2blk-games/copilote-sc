import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// Réglages recommandés par Tauri : port fixe, pas d'écran effacé, cible du WebView2 de Windows.
// Ce que l'app saura dire d'elle-même (ADR 0021) : version publiée ou installeur d'essai, son numéro, son commit.
// La CI pose COPILOTE_CANAL ; une compilation faite à la main reste « local ».
const env = process.env;
const construction = {
  canal: env.COPILOTE_CANAL ?? 'local',
  numero: env.COPILOTE_CANAL === 'essai' ? Number(env.GITHUB_RUN_NUMBER) || null : null,
  commit: env.GITHUB_SHA?.slice(0, 7) ?? null,
  date: new Date().toISOString(),
};

export default defineConfig({
  plugins: [svelte()],
  define: { __CONSTRUCTION__: JSON.stringify(construction) },
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ['**/src-tauri/**'] } },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: 'chrome120', sourcemap: false, chunkSizeWarningLimit: 800,
    // Deux pages : l'app du PC, et le panneau que le PC sert au téléphone (ADR 0020).
    rollupOptions: { input: ['index.html', 'telephone.html'] } },
});
