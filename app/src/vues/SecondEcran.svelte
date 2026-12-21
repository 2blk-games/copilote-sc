<script lang="ts">
  // Fenêtre du 2e écran. Elle ne prend pas le focus (le jeu reste au premier plan) ;
  // « Clavier » l'autorise le temps de taper quelque chose.
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { api } from '../lib/api';
  import Ecrans from '../composants/Ecrans.svelte';

  let pleinEcran = $state(false);
  let devant = $state(false);
  let clavier = $state(false);
  const fenetre = getCurrentWindow();
</script>

<Ecrans>
  {#snippet outils()}
    <button type="button" class={{ actif: devant }} onclick={async () => { devant = !devant; await fenetre.setAlwaysOnTop(devant); }}>Toujours devant</button>
    <button type="button" class={{ actif: clavier }} title="Laisse la fenêtre prendre le clavier (sinon le jeu garde le focus)"
      onclick={async () => { clavier = !clavier; await api.fenetreFocusable(clavier); }}>Clavier</button>
    <button type="button" onclick={async () => { pleinEcran = !pleinEcran; await fenetre.setFullscreen(pleinEcran); }}>{pleinEcran ? 'Fenêtré' : 'Plein écran'}</button>
  {/snippet}
</Ecrans>

<style>
  button { min-height: var(--cible, 44px); padding: 0 var(--e-4); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); cursor: pointer; font: inherit; }
  button:hover, button.actif { border-color: var(--c-accent); }
</style>
