<script lang="ts">
  // Fenêtre du 2e écran. Elle ne prend pas le focus (le jeu reste au premier plan) ;
  // « Clavier » l'autorise le temps de taper quelque chose.
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { api } from '../lib/api';
  import { ecouter } from '../lib/pont';
  import Ecrans from '../composants/Ecrans.svelte';

  let pleinEcran = $state(false);
  let devant = $state(false);
  let clavier = $state(false);
  const fenetre = getCurrentWindow();

  /** Un bouton de stick peut demander un écran (boutons.svelte.ts). */
  let actif = $state('general');
  $effect(() => {
    const fini = ecouter<string>('ecran-demande', (id) => { actif = id; });
    return () => void fini.then((f) => f());
  });
</script>

<Ecrans marque bind:actif>
  {#snippet outils()}
    <button type="button" class={{ actif: devant }} title="Garde cette fenêtre au-dessus des autres" onclick={async () => { devant = !devant; await fenetre.setAlwaysOnTop(devant); }}>Devant</button>
    <button type="button" class={{ actif: clavier }} title="Laisse la fenêtre prendre le clavier (sinon le jeu garde le focus)"
      onclick={async () => { clavier = !clavier; await api.fenetreFocusable(clavier); }}>Clavier</button>
    <button type="button" onclick={async () => { pleinEcran = !pleinEcran; await fenetre.setFullscreen(pleinEcran); }}>{pleinEcran ? 'Fenêtré' : 'Plein écran'}</button>
  {/snippet}
</Ecrans>

