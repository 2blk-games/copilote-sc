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
  import { demarrerVoix } from './lib/voix.svelte';
  import { demarrerCommandes } from './lib/voix-commandes.svelte';
  import TableauDeBord from './vues/TableauDeBord.svelte';
  import SecondEcran from './vues/SecondEcran.svelte';
  import Trading from './vues/Trading.svelte';
  import CarteDiffere from './composants/CarteDiffere.svelte';
  import EcranMinage from './vues/EcranMinage.svelte';
  import Plans from './vues/Plans.svelte';
  import Lancement from './vues/Lancement.svelte';
  import { preparerAOuverture } from './lancement/deroule.svelte';
  import Missions from './vues/Missions.svelte';
  import Session from './vues/Session.svelte';
  import Hangar from './vues/Hangar.svelte';
  import Commandes from './vues/Commandes.svelte';
  import PremierDemarrage from './vues/PremierDemarrage.svelte';
  import Graphismes from './vues/Graphismes.svelte';
  import Parametres from './vues/Parametres.svelte';
  import MiseAJour from './composants/MiseAJour.svelte';
  import BulleControle from './composants/BulleControle.svelte';
  import BulleSouci from './composants/BulleSouci.svelte';
  import AnnoncesMinuteurs from './composants/AnnoncesMinuteurs.svelte';
  import { ecouterMinuteurs, suivreDecollage } from './lib/session.svelte';
  import { suivreBugs } from './lib/bugs.svelte';
  import BulleBug from './composants/BulleBug.svelte';
  import { suivreHangars } from './lib/hangars.svelte';
  import { tenirGuidage } from './lib/guidage.svelte';
  import { tenirEntraide } from './lib/entraide.svelte';
  import { ecouterPertes } from './lib/pertes.svelte';
  import { releverClimats } from './lib/tenue.svelte';
  import { partagerAvecTelephone } from './lib/telephone.svelte';
  import { appliquerHud } from './lib/hud-fenetre';
  import { tenirCouleur } from './lib/couleurs.svelte';
  import { suivreBoutons } from './lib/boutons.svelte';
  import { suivreRaccourcis, type Recherche } from './lib/raccourcis.svelte';
  import { suivreSoucis } from './lib/souci.svelte';
  import { enregistrer as enregistrerReglages, reglages } from './lib/reglages.svelte';
  import VueHud from './vues/Hud.svelte';
  import Encyclopedie from './vues/Encyclopedie.svelte';
  import { choixFait } from './lib/outils';
  import Palette from './composants/Palette.svelte';
  import { auMenu } from './lib/modules';
  import { aller, disponible, nav } from './lib/navigation.svelte';
  import { resumer } from './lib/version';
  import { chargerVersion, version } from './lib/version.svelte';

  const route = location.hash.replace(/^#\//, '');
  const panneau = route.startsWith('panneau-') ? PANNEAUX[route.slice(8)] : null;
  const principale = !route;
  const hud = route === 'hud';

  const menu = $derived(auMenu(disponible, reglages.horsMenu));
  const actif = $derived(nav.module);
  /** La question du premier démarrage passe avant tout ; elle est posée une fois, aussi après une mise à jour. */
  let demander = $state(principale && !choixFait(reglages.outils));
  let assistant = $state(false);
  let palette: (Recherche & { basculer: () => void }) | undefined = $state();

  onMount(() => {
    // Une fiche demandée d'ailleurs (palette, assistant) ouvre l'écran Encyclopédie.
    const versFiche = () => aller('encyclopedie');
    window.addEventListener('copilote:fiche', versFiche);
    return () => window.removeEventListener('copilote:fiche', versFiche);
  });
  onMount(async () => {
    tenirCouleur();
    await suivreEtat();
    if (principale) {
      void chargerVersion();
      suivreSoucis().catch((e) => console.error('soucis', e));
      demarrerVoix().then(demarrerCommandes).catch((e) => console.error('voix', e));
      ecouterMinuteurs();
      suivreHangars();
      suivreBugs();
      suivreDecollage();
      tenirGuidage();
      tenirEntraide();
      ecouterPertes().catch((e) => console.error('pertes', e));
      releverClimats();
      partagerAvecTelephone();
      appliquerHud().catch((e) => {
        // Le réglage dit ce qui est à l'écran : pas de HUD, case décochée dans Paramètres.
        console.error('HUD', e);
        reglages.hud.actif = false;
        enregistrerReglages();
      });
      suivreRaccourcis(() => palette).catch((e) => console.error('raccourcis', e));
      suivreBoutons(() => palette).catch((e) => console.error('boutons', e));
      const { config } = await api.lireConfig();
      if (config.masquerCaptures) await getCurrentWindow().setContentProtected(true);
      assistant = !config.assistantFait;
      if (assistant) aller('parametres', 'reglages');
      else if (!demander) await preparerAOuverture();
    }
  });

  function apresChoix() {
    demander = false;
    if (!assistant) void preparerAOuverture();
  }

  /** Le numéro de version, toujours visible en bas du menu. */
  const versionVue = $derived(resumer(version.numero, version.construction, version.etat));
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
{:else if demander}
  <PremierDemarrage ontermine={apresChoix} />
{:else}
  <div class="cadre">
    <BarreModules modules={menu} {actif} onchoisir={(id: string) => aller(id)} onrechercher={() => palette?.basculer()}>
      {#snippet pied()}
        <EtatConnexion libelle={etat.connexions.gamelog === 'lecture' ? 'Journal lu' : 'Journal introuvable'}
          etat={etat.connexions.gamelog === 'lecture' ? 'ok' : 'arret'} />
        <EtatConnexion libelle={libelleTele} etat={tele === 'connectee' ? 'ok' : tele === 'refusee' ? 'attention' : 'arret'} />
        {#if etat.versionJeu}<EtatConnexion libelle={'Jeu ' + etat.versionJeu} etat="ok" />{/if}
        <button type="button" class="version" title="{versionVue.phrase} Clique pour le détail." onclick={() => aller('parametres', 'versions')}>
          <span>{versionVue.numero}</span>
          {#if versionVue.mot}<span class={['mot', versionVue.ton]}>{versionVue.mot}</span>{/if}
        </button>
      {/snippet}
    </BarreModules>
    <main class={{ bord: actif === 'tableau' }}>
      {#if actif === 'tableau'}<TableauDeBord />
      {:else if actif === 'lancement'}<Lancement />
      {:else if actif === 'missions'}<Missions />
      {:else if actif === 'session'}<Session />
      {:else if actif === 'hangar'}<Hangar />
      {:else if actif === 'trading'}<Trading />
      {:else if actif === 'carte'}<div class="plein"><CarteDiffere /></div>
      {:else if actif === 'plans'}<Plans />
      {:else if actif === 'encyclopedie'}<Encyclopedie />
      {:else if actif === 'minage'}<EcranMinage />
      {:else if actif === 'commandes'}<Commandes />
      {:else if actif === 'graphismes'}<Graphismes />
      {:else}<Parametres {assistant} ontermine={() => { assistant = false; aller('tableau'); }} />
      {/if}
    </main>
  </div>
  <MiseAJour />
  <BulleSouci />
  <BulleControle />
  <BulleBug />
  <AnnoncesMinuteurs />
  <Palette bind:this={palette} onaller={(id) => aller(id)} />
{/if}

<style>
  /* Le numéro de version, en bas du menu : discret, mais toujours là. */
  .version { display: flex; flex-direction: column; align-items: center; gap: 1px; width: 100%; min-height: 0; padding: 6px 2px 0; border-radius: 0; border-top: 1px solid var(--c-trait); background: none; box-shadow: none; font-size: 0.75rem; font-weight: 500; line-height: 1.2; color: var(--c-texte-doux); font-variant-numeric: tabular-nums; }
  .version:hover { background: var(--c-voile); box-shadow: none; color: var(--c-texte-fort); }
  .version .mot { font-size: 0.6875rem; white-space: nowrap; }
  .mot.ok { color: var(--c-ok); }
  .mot.accent { color: var(--c-accent); }
  .mot.attention { color: var(--c-attention); }
  .mot.neutre { color: var(--c-texte-discret); }
  .cadre { display: grid; grid-template-columns: auto 1fr; height: calc(100 * var(--vh, 1vh)); }
  /* Changer d'écran ou de vue : un fondu bref, pour que le contenu n'apparaisse pas d'un bloc. */
  main:not(.seul) > :global(*) { animation: ecran-entree 0.16s ease-out; }
  @keyframes -global-ecran-entree { from { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { main > :global(*) { animation: none; } }
  main { overflow: auto; padding: var(--page-haut) var(--page-cote) var(--page-bas); min-width: 0; }
  /* Dans une page, les tuiles respirent ; le tableau de bord et les panneaux gardent leur gabarit serré. */
  main:not(.bord, .seul, .panneau) { --tuile-marge: 18px 22px 20px; --tuile-tete: 18px 22px 0; --tuile-ecart: var(--e-3); --tuile-bord: 22px; line-height: 1.45; }
  /* Le tableau de bord gère lui-même sa barre du haut, son défilement et son pied. */
  main.bord { padding: 0; overflow: hidden; }
  main.seul { height: calc(100 * var(--vh, 1vh)); padding: 0; overflow: hidden; }
  .plein { height: calc(100 * var(--vh, 1vh)); margin: calc(-1 * var(--page-haut)) calc(-1 * var(--page-cote)) calc(-1 * var(--page-bas)); }
  /* Un panneau détaché remplit sa fenêtre ; s'il est plus haut qu'elle, la fenêtre défile au lieu de le rogner. */
  main.panneau { padding: var(--e-3); display: grid; grid-template-rows: minmax(min-content, 1fr); overflow: auto; container-type: inline-size; }
</style>
