<script lang="ts">
  // Le cadre du panneau : une ligne d'état, la page, et quatre gros onglets avec le verrou des actions.
  // La page suit la situation (pages.svelte.ts). Le premier onglet porte la page du moment ; le
  // toucher quand elle est déjà affichée ouvre le menu des pages.
  import { onMount } from 'svelte';
  import { Icone, Logo } from '@copilote/ui';
  import { phraseEtat, situation as situer, type EtatDirect } from '@copilote/domaine';
  import { ecouter } from '../lib/pont';
  import { etat, horloge, remplacer } from '../lib/etat.svelte';
  import { commande } from '../lib/commande.svelte';
  import { carnet, liaison, relier } from './liaison.svelte';
  import { ouvrirPage, pageDe, pages, PAGES, suivrePages } from './pages.svelte';
  import { auRepos, direRefus, garderAllume, veille } from './veille.svelte';
  import CaseVerrou from './CaseVerrou.svelte';
  import MenuPages from './MenuPages.svelte';
  import Repos from './Repos.svelte';
  import Trajet from './Trajet.svelte';
  import Attente from './vues/Attente.svelte';
  import Cargaison from './vues/Cargaison.svelte';
  import Combat from './vues/Combat.svelte';
  import Commandes from './vues/Commandes.svelte';
  import Minage from './vues/Minage.svelte';
  import Mission from './vues/Mission.svelte';
  import Minuteurs from './vues/Minuteurs.svelte';
  import Pied from './vues/Pied.svelte';
  import Vol from './vues/Vol.svelte';

  const FIXES = PAGES.filter((p) => !p.direct);
  const direct = $derived(pageDe(pages.direct));
  /** Premier onglet : ramène à la page du moment, ou ouvre le menu si elle est déjà là. */
  function toucherDirect() {
    if (pages.menu) pages.menu = false;
    else if (pages.page === pages.direct) pages.menu = true;
    else ouvrirPage(pages.direct);
  }

  /** Le joueur a touché l'écran d'accueil : le navigateur autorise alors le plein écran et la vibration.
      Ouvert par son icône, le panneau est déjà en plein écran : rien à toucher. */
  let pose = $state(matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);
  let pleinEcran = $state(false);
  const peutPleinEcran = !!document.documentElement.requestFullscreen;

  /** Ajouter l'icône à l'écran d'accueil, quand le navigateur le propose (site/telephone/accueil.js). */
  interface Installation { prompt(): Promise<{ outcome: string }> }
  const lireInstallation = () => (window as { __copiloteInstaller?: Installation }).__copiloteInstaller ?? null;
  let installation = $state.raw<Installation | null>(lireInstallation());
  async function installer() {
    const r = await installation?.prompt().catch(() => null);
    // La proposition du navigateur ne sert qu'une fois.
    if (r) { installation = null; delete (window as { __copiloteInstaller?: Installation }).__copiloteInstaller; }
  }

  onMount(() => {
    const proposer = () => (installation = lireInstallation());
    window.addEventListener('copilote:installer', proposer);
    ecouter<EtatDirect>('etat-direct', remplacer);
    relier();
    garderAllume();
    const arreterPages = suivrePages();
    const suivre = () => (pleinEcran = !!document.fullscreenElement);
    document.addEventListener('fullscreenchange', suivre);
    // Un appui long ne doit pas ouvrir le menu du navigateur.
    const taire = (e: Event) => e.preventDefault();
    document.addEventListener('contextmenu', taire);
    return () => { arreterPages(); window.removeEventListener('copilote:installer', proposer); document.removeEventListener('fullscreenchange', suivre); document.removeEventListener('contextmenu', taire); };
  });

  function poser() {
    pose = true;
    passerPleinEcran();
  }
  function passerPleinEcran() {
    if (peutPleinEcran && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }

  const phrase = $derived(phraseEtat(etat, carnet.tenue?.alerte ?? null));
  const perdu = $derived(liaison.phase !== 'relie');
  const lieu = $derived(etat.lieu?.chemin.at(-1) ?? null);
  const heure = $derived(new Date(horloge.maintenant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }));
  const repos = $derived(auRepos());
  /** Jeu fermé ou chargement : les pages du vaisseau et du personnage n'ont rien à montrer. */
  const attente = $derived(pageDe(pages.page).direct && situer(etat, 0) === 'attente');

  // Un danger immédiat fait vibrer le téléphone une fois ; l'affichage n'envoie jamais rien au jeu.
  $effect(() => { if (pose && !perdu && phrase.urgent) navigator.vibrate?.([180, 90, 180]); });
</script>

{#if liaison.phase === 'inconnu'}
  <main class="accueil">
    <Logo taille={52} />
    <h1>Relier ce téléphone au Copilote</h1>
    {#if liaison.raison}<p class="raison" role="alert">{liaison.raison}</p>{/if}
    <p>Sur le PC, ouvre <b>Paramètres › Téléphone</b>, puis scanne le QR code avec l'appareil photo.</p>
  </main>
{:else if !pose}
  <main class="accueil">
    <Logo taille={52} />
    <h1>{liaison.phase === 'relie' ? 'Relié à ton PC' : liaison.phase === 'perdu' ? 'Le PC ne répond pas encore' : 'Connexion au PC…'}</h1>
    <p>Pose le téléphone sur le bureau, à plat ou sur un support, et branche-le si tu joues longtemps.</p>
    <button type="button" class="principal" onclick={poser}>Afficher le panneau</button>
    {#if installation}<button type="button" onclick={installer}>Ajouter l'icône à l'écran d'accueil</button>{/if}
    <p class="petit">L'écran restera allumé tant que le Copilote tourne sur le PC.</p>
  </main>
{:else if repos}
  <Repos />
{:else}
  <div class="panneau">
    <header class={[perdu ? 'attention' : phrase.ton, { urgent: phrase.urgent && !perdu }]} role="status">
      <i class={{ point: true, 'c-pouls': phrase.urgent || perdu }} aria-hidden="true"></i>
      {#if perdu}
        <b>PC injoignable</b><span class="texte">je réessaie, ces valeurs ne sont plus à jour</span>
      {:else}
        <b>{phrase.mot}</b><span class="texte">{phrase.texte}</span>
      {/if}
      <span class="lieu">{#if etat.lieu?.crimeStat}<em class="recherche">CrimeStat {etat.lieu.crimeStat}</em>{/if}{#if etat.lieu?.armistice}<em>Armistice</em>{/if}{lieu ?? ''}</span>
      {#if veille.refus && !veille.tenu}<button type="button" class="eteint" aria-label="L'écran peut s'éteindre : pourquoi ?" onclick={direRefus}><Icone nom="alerte" taille={18} />L'écran peut s'éteindre</button>{/if}
      {#if peutPleinEcran && !pleinEcran}<button type="button" class="plein" aria-label="Plein écran" onclick={passerPleinEcran}><Icone trace="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" taille={18} /></button>{/if}
      <time>{heure}</time>
    </header>

    <main class={{ perime: perdu }} inert={perdu}>
      {#if pages.menu}<MenuPages />
      {:else if attente}<Attente />
      {:else if pages.page === 'vol'}<div class="avec-trajet"><Trajet /><Vol /></div>
      {:else if pages.page === 'combat'}<Combat />
      {:else if pages.page === 'minage'}<Minage />
      {:else if pages.page === 'cargaison'}<Cargaison />
      {:else if pages.page === 'pied'}<Pied />
      {:else if pages.page === 'commandes'}<Commandes />
      {:else if pages.page === 'mission'}<Mission />
      {:else}<Minuteurs />{/if}
    </main>

    <nav aria-label="Vues">
      <button type="button" class={{ direct: true, actif: pages.menu || pages.page === pages.direct }} aria-pressed={pages.page === pages.direct} aria-expanded={pages.menu} aria-label="{direct.nom}, page du moment" onclick={toucherDirect}>
        <Icone nom={pages.menu ? 'fermer' : direct.icone} taille={24} /><span>{pages.menu ? 'Fermer' : direct.nom}</span>
        <i class={{ auto: pages.auto }} aria-hidden="true"></i>
      </button>
      {#each FIXES as o (o.id)}
        {const actif = $derived(!pages.menu && o.id === pages.page)}
        <button type="button" class={{ actif }} aria-pressed={actif} onclick={() => ouvrirPage(o.id)}>
          <Icone nom={o.icone} taille={24} /><span>{o.nom}</span>
        </button>
      {/each}
      <CaseVerrou />
    </nav>
    {#if commande.rappel}<p class="rappel" role="alert">Garde le doigt 1 seconde sur « Verrouillé » pour autoriser les boutons.</p>
    {:else if veille.direRefus && veille.refus && !veille.tenu}<p class="rappel discret">{veille.refus}</p>
    {:else if pages.raison}<p class="rappel info" role="status">{pages.raison}</p>{/if}
  </div>
{/if}

<style>
  .panneau { position: fixed; inset: 0; display: grid; grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr); gap: 8px;
    padding: max(8px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }
  main { min-width: 0; min-height: 0; }
  /* Avec un trajet en cours, une ligne au-dessus de la page Vol ; sans, la page garde tout. */
  .avec-trajet { display: flex; flex-direction: column; height: 100%; min-height: 0; }
  .avec-trajet > :global(.t-vue) { flex: 1; height: auto; }
  @media (orientation: landscape) and (max-height: 420px) {
    .avec-trajet > :global(.trajet + .t-vue .marche) { gap: 0.15rem; padding-block: 0.35rem; }
    .avec-trajet > :global(.trajet + .t-vue .marche .t-geant) { margin-top: 0; font-size: 2.6rem; }
    .avec-trajet > :global(.trajet + .t-vue .marche .reserves) { gap: 0.25rem; }
    .avec-trajet > :global(.trajet + .t-vue .marche .reserve) { row-gap: 0.1rem; }
  }
  main.perime { opacity: 0.4; filter: grayscale(1); }
  /* La page change parfois seule, selon la situation : un fondu court montre que ça vient de changer. */
  main > :global(*) { animation: t-entree 0.2s ease-out; }
  @keyframes -global-t-entree { from { opacity: 0; transform: translateY(4px); } }
  @media (prefers-reduced-motion: reduce) { main > :global(*) { animation: none; } }

  header { display: flex; align-items: center; gap: 0.6rem; min-width: 0; height: 2.3rem; padding: 0 0.8rem; border-radius: var(--r-moyen); font-size: var(--t-legende); white-space: nowrap; background: var(--c-voile); --ton: var(--c-texte-doux); }
  header.ok { --ton: var(--c-ok); }
  header.info { --ton: var(--c-accent); }
  header.attention { --ton: var(--c-attention); background: var(--c-attention-fond); }
  header.danger { --ton: var(--c-danger); background: var(--c-danger-fond); }
  header.urgent { background: var(--c-danger); color: var(--c-sur-danger); --ton: var(--c-sur-danger); font-size: 1.3rem; }
  header b { color: var(--ton); font-weight: 650; }
  .point { flex: none; width: 10px; height: 10px; border-radius: 50%; background: var(--ton); }
  .texte { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .urgent .texte { font-weight: 650; text-transform: uppercase; }
  .lieu { margin-left: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--c-texte); }
  .urgent .lieu { display: none; }
  .urgent .texte { margin-right: auto; }
  em { margin-right: 0.6rem; font-style: normal; color: var(--c-accent-texte); }
  em.recherche { color: var(--c-danger-texte); font-weight: 600; }
  time { flex: none; font-variant-numeric: tabular-nums; font-weight: 600; }
  .eteint { flex: none; display: flex; align-items: center; gap: 0.4rem; min-height: 0; height: 1.9rem; padding: 0 0.7rem; background: var(--c-attention); color: var(--c-sur-attention); box-shadow: none; font-weight: 600; }
  .plein { flex: none; min-width: 48px; display: grid; place-items: center; width: 3.2rem; margin-inline: -0.3rem; min-height: 0; height: 100%; padding: 0; background: none; box-shadow: none; color: inherit; }

  nav { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 6px; }
  nav > :global(button) { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 3.6rem; padding: 0 2px; font-size: 0.92rem; font-weight: 550; line-height: 1.1; color: var(--c-texte-doux); }
  /* La page ouverte : une teinte et un voyant glacier, comme l'écran actif dans le menu de l'app. */
  nav > :global(button) { position: relative; }
  nav > button.actif { background: var(--c-accent-fond); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.3); color: var(--c-accent-texte); }
  nav > button.actif::before { content: ''; position: absolute; left: 22%; right: 22%; top: 0; height: 3px; border-radius: 0 0 2px 2px; background: var(--c-accent); box-shadow: 0 0 10px var(--c-accent); }

  /* Le point du premier onglet : plein quand la page suit la situation, creux quand elle est figée. */
  nav .direct { position: relative; }
  .direct i { position: absolute; top: 7px; right: 7px; width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px var(--c-texte-doux); }
  .direct i.auto { background: var(--c-accent); box-shadow: none; }

  .rappel { position: fixed; left: 50%; bottom: calc(max(8px, env(safe-area-inset-bottom)) + 4.6rem); transform: translateX(-50%); width: max-content; max-width: 88vw; margin: 0; padding: 0.6rem 1rem; border-radius: var(--r-moyen); background: var(--c-attention); color: var(--c-sur-attention); font-weight: 600; text-align: center; pointer-events: none; }
  .rappel.discret { background: var(--c-opaque); color: var(--c-attention-texte); box-shadow: inset 0 0 0 1px var(--c-attention); font-weight: 500; font-size: var(--t-mini); }

  .rappel.info { background: var(--c-accent); color: var(--c-sur-accent, #06121f); }

  .accueil { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.9rem; padding: 1.5rem; text-align: center; text-wrap: balance; }
  .accueil h1 { margin: 0; font-size: 1.7rem; }
  .accueil p { margin: 0; max-width: 34rem; font-size: 1.1rem; }
  .accueil .petit { font-size: 1rem; color: var(--c-texte-doux); }
  .accueil .raison { color: var(--c-attention-texte); }
  .accueil button { min-height: 3.6rem; padding: 0 2rem; font-size: 1.25rem; }

  /* Debout, la ligne d'état prend deux rangées : la phrase, puis le lieu. */
  @media (orientation: portrait) {
    header { height: auto; min-height: 3.6rem; flex-wrap: wrap; gap: 0.1rem 0.5rem; padding: 0.35rem 0.8rem; }
    header .texte { flex: 1 0 60%; }
    header .lieu { order: 1; flex: 1 0 50%; margin: 0; color: var(--c-texte-doux); }
    header .eteint { order: 1; }
    header .plein { order: 2; height: 1.8rem; }
    header time { order: 3; }
    /* Alerte : le rouge dit déjà le mot, la place va à la phrase. */
    header.urgent b, header.urgent .plein, header.urgent time { display: none; }
  }

  /* Couché : les onglets passent à gauche, sous le pouce, et la vue prend toute la hauteur. */
  @media (orientation: landscape) {
    .panneau { grid-template: auto minmax(0, 1fr) / 5.4rem minmax(0, 1fr); }
    header { grid-column: 1 / -1; }
    nav { grid-row: 2; grid-column: 1; grid-auto-flow: row; grid-auto-rows: minmax(0, 1fr); grid-auto-columns: auto; }
    nav > :global(button) { min-height: 0; }
    nav > button.actif::before { left: 0; right: auto; top: 22%; bottom: 22%; width: 3px; height: auto; border-radius: 0 2px 2px 0; }
    main { grid-row: 2; grid-column: 2; }
    .rappel { bottom: max(12px, env(safe-area-inset-bottom)); left: calc(50% + 2.7rem); }
  }
</style>
