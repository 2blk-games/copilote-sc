<script lang="ts">
  // Fenêtre principale (menu + écrans) ou fenêtre « tableau » du second écran (#/tableau).
  import { onMount } from 'svelte';
  import { BarreModules, EtatConnexion } from '@copilote/ui';
  import { etat, suivreEtat } from './lib/etat.svelte';
  import { api } from './lib/api';
  import TableauDeBord from './vues/TableauDeBord.svelte';
  import Journal from './vues/Journal.svelte';
  import Trading from './vues/Trading.svelte';
  import Parametres from './vues/Parametres.svelte';

  const seulTableau = location.hash === '#/tableau';
  const modules = [
    { id: 'tableau', nom: 'Tableau de bord', icone: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z' },
    { id: 'journal', nom: 'Journal', icone: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
    { id: 'trading', nom: 'Trading', icone: 'M4 17l5-5 4 4 7-8M15 8h5v5' },
    { id: 'parametres', nom: 'Paramètres', icone: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3' },
  ];
  let actif = $state('tableau');
  let assistant = $state(false);

  onMount(async () => {
    await suivreEtat();
    if (!seulTableau) {
      const { config } = await api.lireConfig();
      if (!config.assistantFait) {
        assistant = true;
        actif = 'parametres';
      }
    }
  });

  const tele = $derived(etat.connexions.telemetrie);
  const libelleTele = $derived(
    { inactive: 'Télémétrie coupée', connexion: 'Télémétrie : en attente du jeu', connectee: 'Télémétrie connectée',
      refusee: 'Télémétrie : mot de passe refusé', deconnectee: 'Télémétrie : jeu fermé' }[tele],
  );
</script>

{#if seulTableau}
  <main class="seul"><TableauDeBord plein /></main>
{:else}
  <div class="cadre">
    <BarreModules {modules} {actif} onchoisir={(id: string) => (actif = id)}>
      {#snippet pied()}
        <EtatConnexion libelle={etat.connexions.gamelog === 'lecture' ? 'Game.log lu' : 'Game.log introuvable'}
          etat={etat.connexions.gamelog === 'lecture' ? 'ok' : 'arret'} />
        <EtatConnexion libelle={libelleTele} etat={tele === 'connectee' ? 'ok' : tele === 'refusee' ? 'attention' : 'arret'} />
        {#if etat.versionJeu}<EtatConnexion libelle={'Jeu ' + etat.versionJeu} etat="ok" />{/if}
      {/snippet}
    </BarreModules>
    <main>
      {#if actif === 'tableau'}<TableauDeBord />
      {:else if actif === 'journal'}<Journal />
      {:else if actif === 'trading'}<Trading />
      {:else}<Parametres {assistant} ontermine={() => { assistant = false; actif = 'tableau'; }} />
      {/if}
    </main>
  </div>
{/if}

<style>
  .cadre { display: grid; grid-template-columns: auto 1fr; height: 100vh; }
  main { overflow: auto; padding: var(--e-5, 24px); min-width: 0; }
  main.seul { height: 100vh; box-sizing: border-box; }
</style>
