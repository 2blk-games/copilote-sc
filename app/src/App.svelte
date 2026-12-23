<script lang="ts">
  // Une seule app, trois sortes de fenêtres selon l'adresse :
  //   (rien)          fenêtre principale : menu + écrans
  //   #/ecran         2e écran : les écrans en onglets, sans menu
  //   #/panneau-<id>  un panneau détaché, seul dans sa fenêtre
  // Les fenêtres secondaires ne prennent pas le focus : cliquer dedans laisse le jeu au premier plan.
  import { onMount } from 'svelte';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { BarreModules, EtatConnexion } from '@copilote/ui';
  import { etat, suivreEtat } from './lib/etat.svelte';
  import { api } from './lib/api';
  import { PANNEAUX } from './lib/ecrans';
  import { ecouterAlertes } from './lib/voix.svelte';
  import TableauDeBord from './vues/TableauDeBord.svelte';
  import SecondEcran from './vues/SecondEcran.svelte';
  import Journal from './vues/Journal.svelte';
  import Trading from './vues/Trading.svelte';
  import CarteDiffere from './composants/CarteDiffere.svelte';
  import Traduction from './vues/Traduction.svelte';
  import Minage from './modules/Minage.svelte';
  import Plans from './vues/Plans.svelte';
  import Session from './vues/Session.svelte';
  import Hangar from './vues/Hangar.svelte';
  import Commandes from './vues/Commandes.svelte';
  import Parametres from './vues/Parametres.svelte';
  import MiseAJour from './composants/MiseAJour.svelte';
  import AnnoncesMinuteurs from './composants/AnnoncesMinuteurs.svelte';
  import { ecouterMinuteurs } from './lib/session.svelte';
  import { appliquerHud } from './lib/hud-fenetre';
  import { enregistrer as enregistrerReglages, reglages } from './lib/reglages.svelte';
  import VueHud from './vues/Hud.svelte';
  import Encyclopedie from './vues/Encyclopedie.svelte';
  import Palette from './composants/Palette.svelte';

  const route = location.hash.replace(/^#\//, '');
  const panneau = route.startsWith('panneau-') ? PANNEAUX[route.slice(8)] : null;
  const principale = !route;
  const hud = route === 'hud';

  const modules = [
    { id: 'tableau', nom: 'Tableau de bord', icone: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z' },
    { id: 'session', nom: 'Session', icone: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3.5 2' },
    { id: 'hangar', nom: 'Hangar', icone: 'M3 20V10l9-6 9 6v10M7 20v-7h10v7M9.5 16.5h5' },
    { id: 'journal', nom: 'Journal', icone: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5' },
    { id: 'trading', nom: 'Trading', icone: 'M4 17l5-5 4 4 7-8M15 8h5v5' },
    { id: 'carte', nom: 'Carte', icone: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 12a9 4.5 0 1 0 18 0 9 4.5 0 1 0-18 0M19 8.5a1 1 0 1 0 .1 0' },
    { id: 'plans', nom: 'Plans', icone: 'M5 3h10l4 4v14H5zM15 3v4h4M8 17v-5h8v5zM12 12V9' },
    { id: 'encyclopedie', nom: 'Encyclopédie', icone: 'M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6zM15 9h2' },
    { id: 'traduction', nom: 'Traduction', icone: 'M3 5h10M8 3v2M5 5c1 4 4 7 7 8M11 5c-1 4-4 7-7 8M12 21l4-10 4 10M13.5 17h5' },
    { id: 'minage', nom: 'Minage', icone: 'M4 20l7-7M13 11l3-3M14 4l6 6-4 4-6-6zM3 21h6' },
    { id: 'commandes', nom: 'Commandes', icone: 'M7 3v8M17 3v8M4 11h6v4H4zM14 11h6v4h-6zM7 15v6M17 15v6' },
    { id: 'parametres', nom: 'Paramètres', icone: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3' },
  ];
  let actif = $state('tableau');
  let assistant = $state(false);
  let palette: { basculer: () => void } | undefined = $state();

  onMount(() => {
    // Une fiche demandée d'ailleurs (palette, assistant) ouvre l'écran Encyclopédie.
    const versFiche = () => (actif = 'encyclopedie');
    window.addEventListener('copilote:fiche', versFiche);
    return () => window.removeEventListener('copilote:fiche', versFiche);
  });
  onMount(async () => {
    await suivreEtat();
    if (principale) {
      ecouterAlertes();
      ecouterMinuteurs();
      appliquerHud().catch((e) => {
        // Le réglage dit ce qui est à l'écran : pas de HUD, case décochée dans Paramètres.
        console.error('HUD', e);
        reglages.hud.actif = false;
        enregistrerReglages();
      });
      const { config } = await api.lireConfig();
      if (config.masquerCaptures) await getCurrentWindow().setContentProtected(true);
      if (!config.assistantFait) {
        assistant = true;
        actif = 'parametres';
      }
    }
  });

  const tele = $derived(etat.connexions.telemetrie);
  const libelleTele = $derived(
    etat.mode === 'demo' ? 'Démo, partie simulée' :
    { inactive: 'Télémétrie coupée', connexion: 'En attente du jeu', connectee: 'Relié au jeu',
      refusee: 'Mot de passe refusé', deconnectee: 'Jeu fermé' }[tele],
  );
</script>

{#if hud}
  <VueHud />
{:else if panneau}
  <main class="seul panneau"><panneau.composant /></main>
{:else if !principale}
  <main class="seul"><SecondEcran /></main>
{:else}
  <div class="cadre">
    <BarreModules {modules} {actif} onchoisir={(id: string) => (actif = id)} onrechercher={() => palette?.basculer()}>
      {#snippet pied()}
        <EtatConnexion libelle={etat.connexions.gamelog === 'lecture' ? 'Journal du jeu lu' : 'Journal du jeu introuvable'}
          etat={etat.connexions.gamelog === 'lecture' ? 'ok' : 'arret'} />
        <EtatConnexion libelle={libelleTele} etat={tele === 'connectee' ? 'ok' : tele === 'refusee' ? 'attention' : 'arret'} />
        {#if etat.versionJeu}<EtatConnexion libelle={'Jeu ' + etat.versionJeu} etat="ok" />{/if}
      {/snippet}
    </BarreModules>
    <main class={{ bord: actif === 'tableau' }}>
      {#if actif === 'tableau'}<TableauDeBord />
      {:else if actif === 'session'}<Session />
      {:else if actif === 'hangar'}<Hangar />
      {:else if actif === 'journal'}<Journal />
      {:else if actif === 'trading'}<Trading />
      {:else if actif === 'carte'}<div class="plein"><CarteDiffere /></div>
      {:else if actif === 'plans'}<Plans />
      {:else if actif === 'encyclopedie'}<Encyclopedie />
      {:else if actif === 'traduction'}<Traduction />
      {:else if actif === 'minage'}<div class="module"><Minage /></div>
      {:else if actif === 'commandes'}<Commandes />
      {:else}<Parametres {assistant} ontermine={() => { assistant = false; actif = 'tableau'; }} />
      {/if}
    </main>
  </div>
  <MiseAJour />
  <AnnoncesMinuteurs />
  <Palette bind:this={palette} onaller={(id) => (actif = id)} />
{/if}

<style>
  .cadre { display: grid; grid-template-columns: auto 1fr; height: calc(100 * var(--vh, 1vh)); }
  main { overflow: auto; padding: 18px 22px 22px; min-width: 0; }
  /* Le tableau de bord gère lui-même sa barre du haut, son défilement et son pied. */
  main.bord { padding: 0; overflow: hidden; }
  main.seul { height: calc(100 * var(--vh, 1vh)); padding: 0; overflow: hidden; }
  .plein { height: calc(100 * var(--vh, 1vh)); margin: -18px -22px -22px; }
  .module { height: 100%; }
  /* Un panneau détaché remplit sa fenêtre ; s'il est plus haut qu'elle, la fenêtre défile au lieu de le rogner. */
  main.panneau { padding: var(--e-3); display: grid; grid-template-rows: minmax(min-content, 1fr); overflow: auto; container-type: inline-size; }
</style>
