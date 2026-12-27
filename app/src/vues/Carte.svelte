<script lang="ts">
  // Écran Carte : les trois systèmes à leur vraie échelle, la recherche, la fiche d'un lieu et le trajet.
  // Le dessin est dans carte/moteur.ts, les calculs dans @copilote/carte.
  import { onMount, untrack } from 'svelte';
  import {
    astresAvec, Atlas, BESOINS, chercherNom, detourEtoile, lieuDansTexte, lieuxPour, parDistance, SORTIR_VEHICULE, sortirVaisseau, stationDuPortail,
    portailVers, TAILLES, titre, trajet, trajetRestant, traverseEtoile, trouverDestination, trouverLieu, type Besoin, type Genre, type Objet, type PaquetCarte,
  } from '@copilote/carte';
  import paquet from '../../../donnees/patchs/5.0.0/carte.json';
  import paquetCeintures from '../../../donnees/patchs/5.0.0/ceintures.json';
  import { GLYPHES, Moteur, type Ceinture } from '../carte/moteur';
  import { distanceEtoile, FILTRES, GENRES, graduation, ICONE_BESOIN, ICONES, km, MODES, ressource, service } from '../carte/libelles';
  import SuiteTrajet from '../composants/SuiteTrajet.svelte';
  import { prendreFiche } from '../lib/demande.svelte';
  import { etat } from '../lib/etat.svelte';
  import { titreRepere } from '@copilote/entraide';
  import { listeBugs, reglagesBugs } from '../lib/bugs.svelte';
  import { actifs, chargerMonde, dangersPres, entraide } from '../lib/entraide.svelte';
  import { astreEntier } from '../lib/monde';
  import { aller } from '../lib/navigation.svelte';
  import { effacerTrajet, guidage, poserTrajet } from '../lib/guidage.svelte';
  import { appliquerNoms } from '../lib/noms-jeu';

  type Filtre = { type: 'besoin'; besoin: Besoin } | { type: 'ressource'; nom: string } | { type: 'texte' } | null;

  const atlas = new Atlas(paquet as unknown as PaquetCarte);
  const genresPresents = new Set(paquet.lieux.map((l) => l.genre));
  const ressources = MODES.map(([mode, nom]) => {
    const n = new Map<string, number>();
    for (const a of atlas.objets.values()) for (const r of a.ressources?.[mode] ?? []) n.set(r, (n.get(r) ?? 0) + 1);
    return { nom, liste: [...n].sort((a, b) => ressource(a[0]).localeCompare(ressource(b[0]), 'fr')) };
  });

  let racine: HTMLElement, fond: HTMLCanvasElement, globes: HTMLCanvasElement, traits: HTMLCanvasElement, balise: HTMLElement;
  let champ: HTMLInputElement;
  let gauche: HTMLElement;
  let fiche: HTMLElement | undefined = $state();
  let moteur = $state.raw<Moteur | null>(null);

  let choisi = $state.raw<Objet | null>(null);
  /** Trajet au départ d'un lieu choisi alors que le jeu donne la position : pour voir, sans guidage. */
  let essai = $state.raw<{ de: Objet; vers: Objet } | null>(null);
  let filtre = $state.raw<Filtre>(null);
  let texte = $state('');
  let ressourcesOuvertes = $state(false);
  let panneauOuvert = $state(false); // fenêtre étroite : la recherche se déplie
  let suite = $state(false);
  let masques: Genre[] = $state([]);
  let fil: Objet[] = $state.raw([]);
  let verse = $state(false);
  let echelle = $state({ texte: '', px: 0 });
  let largeur = $state(0), hauteur = $state(0);
  /** Avance quand la traduction installée a donné ses noms aux lieux. */
  let noms = $state(0);

  // ---- ce que le jeu annonce
  /** Départ choisi à la main, utile tant que le jeu ne donne pas de position. */
  let departChoisi = $state.raw<Objet | null>(null);
  const cleLieu = $derived(etat.lieu?.chemin.join('\n') ?? '');
  const ici = $derived((void noms, cleLieu) ? trouverLieu(atlas, cleLieu.split('\n')) : null);
  const depart = $derived(departChoisi ?? ici);
  const nomDestination = $derived(etat.quantum?.destination ?? '');
  const destination = $derived((void noms, nomDestination) ? trouverDestination(atlas, nomDestination, (ici ?? depart)?.systeme) : null);
  const texteMission = $derived(etat.mission ? `${etat.mission.objectif ?? ''} ${etat.mission.titre}` : '');
  const lieuMission = $derived((void noms, texteMission) ? lieuDansTexte(atlas, texteMission) : null);
  const enVoyage = $derived(etat.quantum?.etat === 'alignement' || etat.quantum?.etat === 'voyage');
  /** Le trajet en cours, tenu par lib/guidage : il survit à un changement d'écran. Il repart de la position du joueur. */
  const route = $derived.by(() => {
    const de = essai?.de ?? atlas.objets.get(guidage.plan?.de ?? ''), vers = essai?.vers ?? atlas.objets.get(guidage.plan?.vers ?? '');
    if (!de || !vers || (!essai && ici === vers)) return null;
    const t = trajetRestant(atlas, de, vers, essai ? null : ici);
    return t && { t, vers };
  });

  $effect(() => { if (moteur) { moteur.ici = ici; moteur.redessiner(); } });
  $effect(() => moteur?.tracer(route?.t ?? null));
  // Les repères du joueur, et les dangers signalés près du trajet montré.
  const reperes = $derived(actifs());
  $effect(() => { if (entraide.reperes.length) chargerMonde().catch(() => {}); });
  $effect(() => {
    if (!moteur) return;
    moteur.reperes = reperes.filter((r) => !astreEntier(r.ancre)).map((r) => ({
      systeme: r.ancre.systeme, astre: atlas.objets.get(r.ancre.corps ?? '') ?? null, nom: titreRepere(r),
      local: [r.ancre.pos[0] / 1000, r.ancre.pos[1] / 1000, r.ancre.pos[2] / 1000], ton: r.type === 'danger' || r.type === 'secours' ? r.type : 'repere',
    }));
    moteur.redessiner();
  });
  const dangers = $derived(route ? dangersPres(route.t) : []);
  // Une traduction peut arriver entre deux lancements du jeu : on relit ses noms à chaque liaison.
  $effect(() => { void etat.connexions.telemetrie; appliquerNoms(atlas).then((change) => { if (change) noms++; }); });

  // ---- recherche
  const trouves = $derived(
    !filtre ? [] : filtre.type === 'besoin' ? lieuxPour(atlas, filtre.besoin) : filtre.type === 'ressource' ? astresAvec(atlas, filtre.nom) : chercherNom(atlas, texte),
  );
  const resultats = $derived.by(() => {
    if (!depart) return trouves.map((o) => ({ o, km: null as number | null }));
    const l: { o: Objet; km: number | null }[] = parDistance(atlas, depart, trouves);
    return filtre?.type === 'texte' ? trouves.map((o) => l.find((x) => x.o === o)!) : l;
  });
  const titreResultats = $derived(
    !filtre ? '' : filtre.type === 'besoin' ? filtre.besoin.titre : filtre.type === 'ressource' ? `Où trouver : ${ressource(filtre.nom)}` : trouves.length ? 'Résultats' : 'Rien à ce nom',
  );
  $effect(() => { if (moteur) { moteur.mis = new Set(trouves.map((o) => o.id)); moteur.redessiner(); } });

  function effacer() { filtre = null; texte = ''; }
  function basculer(b: Besoin) {
    if (filtre?.type === 'besoin' && filtre.besoin.id === b.id) return effacer();
    texte = '';
    filtre = { type: 'besoin', besoin: b };
    montrerResultats();
  }
  function basculerRessource(nom: string) {
    ressourcesOuvertes = false;
    if (filtre?.type === 'ressource' && filtre.nom === nom) return effacer();
    texte = '';
    filtre = { type: 'ressource', nom };
    montrerResultats();
  }
  /** Cadre le système du résultat le plus proche, ou les trois s'il faut changer de système. */
  function montrerResultats() {
    choisi = null;
    if (!moteur) return;
    moteur.choisi = null;
    const systeme = depart?.systeme ?? moteur.systeme;
    if (trouves.some((o) => o.systeme === systeme)) moteur.aller(atlas.etoile(systeme));
    else moteur.allerVerse();
  }
  function saisir() { filtre = texte.trim() ? { type: 'texte' } : null; }

  // ---- choix et trajet
  function choisir(o: Objet | null, options?: { vite?: boolean }) {
    choisi = o;
    suite = false;
    panneauOuvert = false;
    if (!moteur) return;
    moteur.choisi = o;
    if (o) moteur.aller(o, options);
    else moteur.redessiner();
    if (fiche) fiche.scrollTop = 0;
  }
  function effacerRoute() { essai = null; effacerTrajet(); }
  function tracer(o: Objet) {
    if (!depart) return;
    const t = trajet(atlas, depart, o);
    if (!t) return;
    if (choisi !== o) choisir(o);
    if (departChoisi && ici && departChoisi !== ici) essai = { de: departChoisi, vers: o };
    else { essai = null; poserTrajet(atlas, depart, o); }
    if (t.sauts) moteur?.allerVerse();
    else if (t.km > 1e6) moteur?.aller(atlas.etoile(o.systeme));
  }

  // Bug connu du jeu : en 5.0, le saut n'est pas toujours refusé quand l'étoile est sur la ligne.
  const parEtoile = $derived.by(() => {
    if (!route || enVoyage || !reglagesBugs.actif || reglagesBugs.masques.includes('route-etoile') || !listeBugs().bugs.some((b) => b.id === 'route-etoile' && !b.corrige_le)) return null;
    for (const e of route.t.etapes) if (e.type === 'vol' && traverseEtoile(atlas, e.a, e.b)) return { e, detour: detourEtoile(atlas, e.a, e.b) };
    return null;
  });

  // ---- la voix du copilote : ce qui se passe dans le jeu d'abord, la recherche ensuite
  const voix = $derived.by((): { texte: string; action?: string; fait?: () => void } | null => {
    if (enVoyage && destination) return { texte: `Voyage quantum vers ${titre(destination)}${etat.quantum?.distanceM ? `, encore ${km(etat.quantum.distanceM / 1000)}` : ''}.`, action: 'Voir l’arrivée', fait: () => choisir(destination) };
    if (parEtoile) {
      const { e, detour: d } = parEtoile, seul = d && e.a === depart;
      return { texte: `Attention : de ${titre(e.a)} à ${titre(e.b)}, la ligne passe par l'étoile, et le jeu peut te laisser y sauter.${d ? ` Passe par ${titre(d.par)}, ${km(d.enPlusKm)} de plus.` : ' Fais une étape ailleurs.'}`, ...(d ? { action: seul ? 'Tracer vers cette étape' : 'Voir cette étape', fait: () => (seul ? tracer(d.par) : choisir(d.par)) } : {}) };
    }
    if (route && dangers.length) return { texte: `Attention : ${titreRepere(dangers[0])} signalé près de ce trajet${dangers.length > 1 ? `, et ${dangers.length - 1} autre${dangers.length > 2 ? 's' : ''}` : ''}.`, action: 'Voir le signalement', fait: () => aller('session', 'entraide') };
    if (route) return { texte: `${titre(route.vers)} est à ${km(route.t.km)} de vol${route.t.sauts ? `, avec ${route.t.sauts > 1 ? 'deux sauts' : 'un saut'}` : ''}.`, action: 'Voir le trajet', fait: () => choisir(route!.vers) };
    if (filtre && filtre.type !== 'texte' && resultats.length) {
      const { o, km: d } = resultats[0];
      if (d === 0) return { texte: `C'est possible là où tu es, à ${titre(o)}.` };
      if (d !== null) return { texte: `Le plus proche est ${titre(o)}, à ${km(d)}.`, action: 'Tracer le trajet', fait: () => tracer(o) };
    }
    if (lieuMission && lieuMission !== depart) return { texte: `Ton contrat suivi parle de ${titre(lieuMission)}.`, action: depart ? 'Tracer le trajet' : 'Voir sur la carte', fait: () => (depart ? tracer(lieuMission) : choisir(lieuMission)) };
    if (!depart) return { texte: 'Je ne connais pas ta position. Lance le jeu, ou choisis un lieu et « Partir d’ici ».' };
    return null;
  });

  // ---- fiche
  const surPlace = $derived([...new Map((choisi?.services ?? []).map(service).map((s) => [s.nom, s])).values()]);
  const autour = $derived(
    !choisi || choisi.genre === 'etoile' ? [] :
    [...atlas.objets.values()].filter((o) => o.parent === choisi && ['ville', 'station', 'lune'].includes(o.genre)).sort((a, b) => 'vsl'.indexOf(a.genre[0]) - 'vsl'.indexOf(b.genre[0])),
  );
  const versChoisi = $derived(choisi && depart && choisi !== depart ? trajet(atlas, depart, choisi) : null);
  const description = $derived((choisi?.description_fr ?? choisi?.description ?? '').replaceAll('\\n', ' '));
  const memeNom = (a: string, b: string) => a.replace(/\s/g, ' ') === b.replace(/\s/g, ' ');
  const lieuDe = (o: Objet) => (!o.parent ? 'Étoile' : o.parent.genre === 'etoile' ? `Système ${o.parent.nom}` : `${titre(o.parent)}, ${atlas.etoile(o.systeme).nom}`);

  // ---- moteur
  function majVue() {
    if (!moteur) return;
    verse = moteur.vue === 'verse';
    const l: Objet[] = [];
    let o = moteur.choisi && (moteur.choisi === moteur.foyer || moteur.choisi.surAstre === moteur.foyer) ? moteur.choisi : moteur.foyer;
    for (; o; o = o.parent) l.unshift(o);
    fil = verse ? [] : l;
  }
  $effect(() => {
    if (!moteur || !largeur || !hauteur) return;
    const f = choisi && fiche ? fiche.offsetWidth + 24 : 24;
    moteur.poserMarges(largeur <= 900 ? { g: 0, d: 0, h: 110, b: choisi ? hauteur * 0.47 : 150 } : { g: gauche.offsetWidth + 24, d: f, h: 50, b: 30 });
  });

  onMount(() => {
    const m = new Moteur({
      fond, globes, traits, balise, atlas, ceintures: paquetCeintures.ceintures as Ceinture[],
      surChoix: (o) => { choisir(o); panneauOuvert = false; },
      surVue: majVue,
      surEchelle: (k) => (echelle = graduation(k)),
    });
    m.ici = ici;
    masques = [...m.masques];
    moteur = m;
    m.aller(atlas.etoile((depart ?? m.foyer!).systeme), { vite: true });
    return () => m.detruire();
  });

  // Un lieu demandé par la recherche rapide s'ouvre sur sa fiche.
  $effect(() => {
    if (!moteur) return;
    const o = atlas.objets.get((prendreFiche('carte') ?? '').replace(/^lieu:/, ''));
    if (o) untrack(() => choisir(o));
  });

  function remonter() { choisi = null; if (moteur) { moteur.choisi = null; moteur.remonter(); } }
  function clavier(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (ressourcesOuvertes) ressourcesOuvertes = false;
    else if (e.target === champ) { effacer(); champ.blur(); panneauOuvert = false; }
    else remonter();
  }
  function raccourci(e: KeyboardEvent) {
    if (e.key === '/' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); champ.focus(); }
  }
</script>

<svelte:window onkeydown={raccourci} />

{#snippet icone(d: string)}<svg viewBox="0 0 16 16" aria-hidden="true"><path {d} /></svg>{/snippet}
{#snippet chevron()}<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 7l5 5 5-5" /></svg>{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="carte" bind:this={racine} bind:clientWidth={largeur} bind:clientHeight={hauteur} onkeydown={clavier}>
  <canvas bind:this={fond} aria-hidden="true"></canvas>
  <canvas class="globes" bind:this={globes} aria-hidden="true"></canvas>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_interactive_element_to_noninteractive_role -->
  <canvas class="traits" bind:this={traits} tabindex="0" role="application"
    aria-label="Carte des systèmes. Flèches pour tourner, plus et moins pour zoomer, Échap pour remonter."></canvas>
  <div class="balise" bind:this={balise} hidden><i></i><b></b></div>

  <section class={{ plaque: true, gauche: true, ouvert: panneauOuvert }} bind:this={gauche} aria-label="Chercher">
    <div class="champ">
      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.7 12.7L17.5 17.5" /></svg>
      <input type="search" placeholder="Chercher un lieu" aria-label="Chercher un lieu" autocomplete="off" spellcheck="false" bind:this={champ} bind:value={texte}
        oninput={saisir} onfocus={() => (panneauOuvert = true)} onkeydown={(e) => { if (e.key === 'Enter' && resultats[0]) choisir(resultats[0].o); }} />
      <kbd>/</kbd>
    </div>

    <div class="besoins" role="group" aria-label="Trouver un service">
      {#each BESOINS as b (b.id)}
        <button type="button" aria-pressed={filtre?.type === 'besoin' && filtre.besoin.id === b.id} onclick={() => basculer(b)}>
          {@render icone(ICONES[ICONE_BESOIN[b.id]])}{b.nom}
        </button>
      {/each}
    </div>

    <div class="sortir" role="group" aria-label="Sortir un vaisseau ou un véhicule">
      <span>Sortir un vaisseau</span>
      <div>
        {#each [...TAILLES.map(sortirVaisseau), SORTIR_VEHICULE] as b (b.id)}
          <button type="button" title={b.titre} aria-label={b.titre} aria-pressed={filtre?.type === 'besoin' && filtre.besoin.id === b.id} onclick={() => basculer(b)}>
            {#if b === SORTIR_VEHICULE}{@render icone(ICONES.rover)}{/if}{b.nom}
          </button>
        {/each}
      </div>
    </div>

    <div class="liste">
      <button type="button" class="choix" aria-expanded={ressourcesOuvertes} onclick={() => (ressourcesOuvertes = !ressourcesOuvertes)}>
        <small>Trouver une ressource</small><b>{filtre?.type === 'ressource' ? ressource(filtre.nom) : 'Minerai, gemme, récolte'}</b>{@render chevron()}
      </button>
      {#if ressourcesOuvertes}
        <div class="ressources">
          {#each ressources as r (r.nom)}
            <p>{r.nom}</p>
            {#each r.liste as [nom, n] (nom)}
              <button type="button" aria-pressed={filtre?.type === 'ressource' && filtre.nom === nom} onclick={() => basculerRessource(nom)}>{ressource(nom)}<span>{n} astre{n > 1 ? 's' : ''}</span></button>
            {/each}
          {/each}
        </div>
      {/if}
    </div>

    {#if reperes.length}<button type="button" class="lien" onclick={() => aller('session', 'entraide')}>Mes repères ({reperes.length})</button>{/if}

    {#if filtre}
      <div class="resultats">
        <div class="tete-resultats"><h2>{titreResultats}</h2><button type="button" class="lien" onclick={effacer}>Effacer</button></div>
        {#if filtre.type === 'besoin' && filtre.besoin.note}<p class="note">{filtre.besoin.note}</p>{/if}
        <ul>
          {#each resultats.slice(0, 60) as r (r.o.id)}
            <li>
              <button type="button" aria-current={r.o === choisi} onclick={() => choisir(r.o)}>
                {@render icone(GLYPHES[r.o.genre])}
                <span><b>{titre(r.o)}</b><small>{lieuDe(r.o)}</small></span>
                {#if r.km !== null}<em>{r.km ? km(r.km) : 'Ici'}</em>{/if}
              </button>
            </li>
          {:else}
            <li class="note">Vérifie l'orthographe, ou cherche la planète la plus proche.</li>
          {/each}
        </ul>
      </div>
    {:else}
      <details>
        <summary>Lieux affichés{@render chevron()}</summary>
        <div class="genres">
          {#each FILTRES.filter(([g]) => genresPresents.has(g)) as [g, nom] (g)}
            <button type="button" aria-pressed={!masques.includes(g)}
              onclick={() => { masques = masques.includes(g) ? masques.filter((x) => x !== g) : [...masques, g]; if (moteur) { moteur.masques = new Set(masques); moteur.redessiner(); } }}>
              {@render icone(GLYPHES[g])}{nom}
            </button>
          {/each}
        </div>
      </details>
    {/if}
  </section>

  <nav class="fil" aria-label="Où se trouve la vue">
    <button type="button" aria-current={verse ? 'location' : undefined} onclick={() => { choisir(null); moteur?.allerVerse(); }}>Les trois systèmes</button>
    {#each fil as o, i (o.id)}
      <i></i>
      <button type="button" aria-current={i === fil.length - 1 ? 'location' : undefined}
        onclick={() => { if (o.genre === 'etoile') { choisir(null); moteur?.aller(o); } else choisir(o); }}>{titre(o)}</button>
    {/each}
  </nav>

  {#snippet ficheLieu(o: Objet)}
    <section class="plaque fiche" bind:this={fiche} aria-label={titre(o)}>
      <div class="tete">
        <h1>{titre(o)}</h1>
        <button type="button" class="fermer" aria-label="Fermer la fiche" onclick={() => choisir(null)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg></button>
        <p>{GENRES[o.genre]}{o.parent ? `, ${o.parent.genre === 'etoile' ? 'système ' : ''}${titre(o.parent)}` : ''}{#if o.nom_fr && !memeNom(o.nom_fr, titre(o))}. En français : {o.nom_fr}{/if}</p>
      </div>
      <dl>
        {#if versChoisi}<div><dt>{departChoisi ? `Depuis ${titre(departChoisi)}` : 'Depuis toi'}</dt><dd>{km(versChoisi.km)}</dd></div>{/if}
        {#if o.astre && o.rayon_km}<div><dt>Rayon</dt><dd>{km(o.rayon_km)}</dd></div>{/if}
        {#if o.genre === 'planete'}<div><dt>De l'étoile</dt><dd>{distanceEtoile(o)}</dd></div>{/if}
      </dl>
      {#if o === ici}<p class="ici">Tu es ici.</p>{/if}

      {#if route?.vers === o}
        <button type="button" class="aller on" onclick={effacerRoute}>Effacer le trajet</button>
        <ul class="etapes">
          <li>{titre(route.t.etapes[0].type === 'vol' ? route.t.etapes[0].a : depart!)}<small>Départ</small></li>
          {#each route.t.etapes as e, i (i)}
            {#if e.type === 'vol'}
              <li class={{ saut: route.t.etapes[i + 1]?.type === 'saut' }}>{titre(e.b)}<small>{km(e.km)}{#if route.t.etapes[i + 1]?.type === 'saut'}, puis saut{/if}</small></li>
            {:else}
              <li>{titre(stationDuPortail(atlas, portailVers(atlas, e.vers, e.systeme)!))}<small>Arrivée dans {atlas.etoile(e.vers).nom}</small></li>
            {/if}
          {/each}
        </ul>
        {#if essai}<p class="note">Trajet pour voir : il part de {titre(essai.de)}, pas de ta position.</p>
        {:else}<div class="jeu"><SuiteTrajet /></div>{/if}
      {:else if versChoisi}
        <button type="button" class="aller" onclick={() => tracer(o)}>Tracer le trajet</button>
      {/if}
      {#if o === departChoisi}
        <button type="button" class="lien" onclick={() => { departChoisi = null; essai = null; }}>{ici ? 'Repartir de ma position' : 'Oublier ce départ'}</button>
      {:else if o !== ici && o.genre !== 'etoile'}
        <button type="button" class="lien" onclick={() => (departChoisi = o)}>Partir d'ici</button>
      {/if}

      {#if o.genre === 'portail' && !o.vers}<p class="texte">Ce système n'est pas encore ouvert dans le jeu.</p>{/if}
      {#if description}
        <p class={{ texte: true, court: !suite && description.length > 210 }} lang={o.description_fr ? 'fr' : 'en'}>{description}</p>
        {#if description.length > 210}<button type="button" class="lien" onclick={() => (suite = !suite)}>{suite ? 'Réduire' : 'Lire la suite'}</button>{/if}
      {/if}
      {#if surPlace.length}
        <h3>Sur place</h3>
        <ul class="services">{#each surPlace as s (s.nom)}<li>{@render icone(ICONES[s.icone])}<span>{s.nom}</span></li>{/each}</ul>
      {/if}
      {#each MODES as [mode, , nom] (mode)}
        {#if o.ressources?.[mode]?.length}
          <h3>{nom}</h3>
          <div class="minerais">
            {#each o.ressources[mode] as m (m)}<button type="button" aria-pressed={filtre?.type === 'ressource' && filtre.nom === m} onclick={() => basculerRessource(m)}>{ressource(m)}</button>{/each}
          </div>
        {/if}
      {/each}
      {#if autour.length}
        <h3>À voir autour</h3>
        <div class="autour">{#each autour as x (x.id)}<button type="button" onclick={() => choisir(x)}>{@render icone(GLYPHES[x.genre])}{titre(x)}</button>{/each}</div>
      {/if}
    </section>
  {/snippet}
  {#if choisi}{@render ficheLieu(choisi)}{/if}

  {#if voix}
    <section class="voix" aria-live="polite">
      <div class="onde" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
      <p>{voix.texte}</p>
      {#if voix.action}<button type="button" onclick={voix.fait}>{voix.action}</button>{/if}
    </section>
  {/if}

  <div class="bas">
    {#if !verse}<div class="regle"><span>{echelle.texte}</span><i style:width="{echelle.px}px"></i></div>{/if}
    <div class="zoom">
      <button type="button" aria-label="Dézoomer" onclick={() => moteur?.zoomer(1.6)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg></button>
      {#if ici}<button type="button" class="moi" onclick={() => choisir(ici)}>Ma position</button>{/if}
      <button type="button" aria-label="Zoomer" onclick={() => moteur?.zoomer(0.62)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M10 4v12" /></svg></button>
    </div>
  </div>
</div>

<style>
  /* Les couleurs de la carte, reprises de l'identité « Verrière » (les noms des variables datent de l'ancienne). */
  .carte { --ivoire: #eaf2ff; --sourdine: #93a4bf; --laiton: var(--c-accent); --vdg: var(--c-accent); --lichen: #6fe3b0; --doux: cubic-bezier(0.2, 0.8, 0.2, 1);
    container-type: size; position: relative; width: 100%; height: 100%; overflow: hidden; color-scheme: dark; color: var(--ivoire);
    background: radial-gradient(900px 620px at 12% -8%, rgba(var(--rvb-accent), 0.1), transparent 70%), #060a15;
    font: 400 16px/1.45 'Archivo Variable', system-ui, sans-serif; }
  .carte :global(*) { box-sizing: border-box; }
  .carte [hidden] { display: none; }
  button, input { font: inherit; color: inherit; }
  button { cursor: pointer; }
  :focus-visible { outline: 2px solid var(--laiton); outline-offset: 3px; }
  h1, h2, h3, p, ul, dl, dd { margin: 0; padding: 0; }
  ul { list-style: none; }
  svg { fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; flex: none; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .globes { pointer-events: none; }
  .traits { touch-action: none; cursor: grab; }
  .traits:focus-visible { outline-offset: -4px; }
  .plaque { position: absolute; overflow: auto; scrollbar-width: thin; scrollbar-color: #2b3f63 transparent; border-radius: 8px; background: linear-gradient(180deg, #16243ef2, #0c1526f2); box-shadow: inset 0 1px 0 rgba(160, 200, 255, 0.07), 0 18px 40px rgba(0, 0, 0, 0.38); }

  .gauche { left: 24px; top: 24px; width: 336px; max-height: calc(100% - 190px); display: flex; flex-direction: column; gap: 14px; padding: 16px; }
  .gauche > * { flex: none; }
  .champ { position: relative; }
  .champ svg { position: absolute; left: 16px; top: 13px; width: 20px; height: 20px; color: var(--laiton); pointer-events: none; }
  .champ input { width: 100%; height: 46px; padding: 0 44px 0 46px; border: 0; border-radius: 8px; background: rgba(140, 185, 255, 0.08); font-size: 17px; }
  .champ input::placeholder { color: var(--sourdine); }
  .champ input::-webkit-search-cancel-button { display: none; }
  .champ kbd { position: absolute; right: 12px; top: 10px; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 4px; background: rgba(140, 185, 255, 0.09); color: var(--sourdine); font: inherit; font-size: 14px; }
  .besoins { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
  .besoins button { display: flex; flex-direction: column; align-items: center; gap: 5px; min-height: 72px; padding: 9px 2px 5px; border: 0; border-radius: 6px; background: transparent; color: var(--sourdine); font-stretch: 84%; font-weight: 500; font-size: 14.5px; line-height: 1.05; transition: background-color 0.2s, color 0.2s; }
  .besoins svg { width: 22px; height: 22px; stroke-width: 1.1; }
  .besoins button:hover { color: var(--ivoire); background: rgba(140, 185, 255, 0.06); }
  .carte .gauche button[aria-pressed='true'] { color: #04180f; background: var(--lichen); }
  .sortir > span { display: block; padding: 0 6px 6px; font-size: 14px; color: var(--sourdine); }
  .sortir div { display: flex; gap: 4px; padding: 4px; border-radius: 8px; background: rgba(140, 185, 255, 0.07); }
  .sortir button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; border: 0; border-radius: 6px; background: none; font-stretch: 84%; font-weight: 600; font-size: 18px; white-space: nowrap; transition: background-color 0.2s, color 0.2s; }
  .sortir button:last-child { flex: 1.8; }
  .sortir button:hover { background: rgba(140, 185, 255, 0.08); }
  .sortir svg { width: 18px; height: 18px; stroke-width: 1.2; }
  .choix { width: 100%; min-height: 62px; display: grid; grid-template-columns: minmax(0, 1fr) 18px; align-items: center; column-gap: 12px; padding: 8px 18px; border: 0; border-radius: 6px; background: rgba(140, 185, 255, 0.07); text-align: left; }
  .choix small { font-size: 14px; line-height: 1.2; color: var(--sourdine); }
  .choix b { grid-column: 1; font-stretch: 84%; font-weight: 600; font-size: 20px; line-height: 1.2; }
  .choix svg { grid-column: 2; grid-row: 1 / 3; }
  .choix svg, summary svg { width: 18px; height: 18px; transition: transform 0.25s var(--doux); }
  .choix[aria-expanded='true'] svg, details[open] summary svg { transform: rotate(180deg); }
  .ressources { max-height: 300px; overflow: auto; margin-top: 8px; padding: 6px; border-radius: 6px; background: #15233f; scrollbar-width: thin; scrollbar-color: #34496f transparent; animation: deplie 0.22s var(--doux); }
  .ressources p { padding: 10px 12px 4px; font-size: 14px; color: var(--sourdine); }
  .ressources button { display: flex; align-items: baseline; width: 100%; min-height: 44px; padding: 9px 12px; border: 0; border-radius: 6px; background: none; text-align: left; }
  .ressources span { margin-left: auto; font-size: 14px; opacity: 0.75; }
  .ressources button:hover { background: rgba(111, 227, 176, 0.14); }
  @keyframes deplie { from { opacity: 0; transform: translateY(-8px); } }
  .tete-resultats { display: flex; align-items: baseline; gap: 12px; padding: 2px 6px 6px; }
  h2 { font-stretch: 84%; font-weight: 600; font-size: 21px; line-height: 1.15; }
  .tete-resultats .lien { margin-left: auto; }
  .lien { min-height: 36px; padding: 0 2px; border: 0; background: none; color: var(--laiton); font-size: 15px; }
  .lien:hover { color: #a8e0ff; }
  .note { padding: 0 6px 8px; font-size: 15px; line-height: 1.35; color: var(--sourdine); }
  .resultats li button { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; align-items: center; column-gap: 12px; width: 100%; min-height: 54px; padding: 7px 10px; border: 0; border-radius: 6px; background: none; text-align: left; }
  .resultats li button:hover { background: rgba(140, 185, 255, 0.07); }
  .resultats li button[aria-current='true'] { background: rgba(var(--rvb-accent), 0.15); }
  .resultats svg { width: 20px; height: 20px; stroke-width: 1.1; color: var(--sourdine); }
  .resultats b { display: block; font-weight: 500; line-height: 1.2; }
  .resultats small { display: block; font-size: 14px; line-height: 1.25; color: var(--sourdine); }
  .resultats em { font-style: normal; font-stretch: 84%; font-weight: 600; font-size: 17px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  summary { display: flex; align-items: center; min-height: 44px; padding: 0 6px; color: var(--sourdine); cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary svg { margin-left: auto; }
  .genres { display: flex; flex-wrap: wrap; gap: 6px; padding: 6px 0 2px; }
  .genres button { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 13px; border: 0; border-radius: 6px; background: rgba(140, 185, 255, 0.05); color: #7a8cab; font-size: 15px; }
  .genres svg { width: 16px; height: 16px; }
  .carte .genres button[aria-pressed='true'] { color: var(--ivoire); background: rgba(140, 185, 255, 0.13); }

  .fil { position: absolute; top: 24px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; height: 46px; padding: 0 6px; border-radius: 8px; background: #0e182be6; white-space: nowrap; }
  .fil button { min-height: 44px; padding: 0 13px; border: 0; background: none; color: var(--sourdine); font-stretch: 84%; font-weight: 600; font-size: 19px; }
  .fil button:hover { color: var(--ivoire); }
  .fil button[aria-current] { color: var(--laiton); }
  .fil i { width: 7px; height: 7px; border: solid #5c6d8c; border-width: 1.5px 1.5px 0 0; transform: rotate(45deg); }

  .fiche { right: 24px; top: 24px; width: 372px; max-height: calc(100% - 116px); padding: 22px 24px 24px; animation: entre 0.3s var(--doux); }
  @keyframes entre { from { opacity: 0; transform: translateX(18px); } }
  .tete { display: grid; grid-template-columns: minmax(0, 1fr) 44px; align-items: start; }
  h1 { font-stretch: 84%; font-weight: 700; font-size: 37px; line-height: 1.02; text-wrap: balance; overflow-wrap: anywhere; }
  .tete p { grid-column: 1 / -1; margin-top: 5px; color: var(--sourdine); }
  .fermer { width: 44px; height: 44px; margin: -8px -10px 0 0; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: var(--sourdine); }
  .fermer svg, .zoom svg { width: 20px; height: 20px; }
  .fermer:hover { background: rgba(140, 185, 255, 0.08); color: var(--ivoire); }
  dl { display: flex; flex-wrap: wrap; gap: 10px 28px; margin-top: 16px; }
  dt { font-size: 14px; color: var(--sourdine); }
  dd { font-stretch: 84%; font-weight: 600; font-size: 25px; line-height: 1.15; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .ici { margin-top: 12px; color: var(--vdg); }
  .aller { display: block; width: 100%; min-height: 52px; margin-top: 18px; border: 0; border-radius: 8px; background: var(--laiton); color: #04121e; font-stretch: 84%; font-weight: 700; font-size: 20px; transition: background-color 0.2s; }
  .aller:hover { background: #a8e0ff; }
  .aller.on { background: rgba(var(--rvb-accent), 0.16); color: var(--laiton); }
  .fiche > .lien { display: block; margin-top: 4px; }
  .texte { margin-top: 10px; color: #cfdbee; text-wrap: pretty; }
  .court { display: -webkit-box; -webkit-line-clamp: 4; line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
  h3 { margin: 18px 0 8px; font-weight: 500; font-size: 15px; color: var(--sourdine); }
  .services { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; }
  .services li { display: flex; gap: 9px; font-size: 15.5px; line-height: 1.25; }
  .services svg { width: 18px; height: 18px; margin-top: 1px; stroke-width: 1.2; color: var(--laiton); }
  .minerais { display: flex; flex-wrap: wrap; gap: 6px; }
  .minerais button { min-height: 36px; padding: 0 13px; border: 0; border-radius: 6px; background: rgba(140, 185, 255, 0.08); font-size: 15px; }
  .minerais button:hover { background: rgba(140, 185, 255, 0.15); }
  .minerais button[aria-pressed='true'] { background: var(--lichen); color: #04180f; }
  .autour button { display: flex; align-items: center; gap: 11px; width: calc(100% + 20px); min-height: 44px; margin: 0 -10px; padding: 4px 10px; border: 0; border-radius: 6px; background: none; text-align: left; }
  .autour button:hover { background: rgba(140, 185, 255, 0.07); }
  .autour svg { width: 19px; height: 19px; stroke-width: 1.1; color: var(--sourdine); }
  .etapes { margin-top: 16px; animation: deplie 0.3s var(--doux); }
  .etapes li { position: relative; padding: 0 0 16px 28px; line-height: 1.25; }
  .etapes li::before { content: ''; position: absolute; z-index: 1; left: 5px; top: 5px; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--laiton); background: #0e182b; }
  .etapes li:not(:last-child)::after { content: ''; position: absolute; left: 11px; top: 14px; bottom: -6px; width: 2px; background: var(--laiton); opacity: 0.5; }
  .etapes li.saut::after { background: repeating-linear-gradient(180deg, var(--laiton) 0 4px, transparent 4px 9px); opacity: 1; }
  .etapes li:last-child { padding-bottom: 0; }
  .etapes li:last-child::before { background: var(--laiton); }
  .etapes small { display: block; margin-top: 2px; font-size: 14px; color: var(--sourdine); }
  .jeu { margin-top: 16px; padding: 14px 16px; border-radius: 6px; background: rgba(140, 185, 255, 0.05); font-size: 15.5px; line-height: 1.35; }

  .voix { position: absolute; left: 24px; bottom: 24px; width: 336px; display: grid; grid-template-columns: 30px 1fr; gap: 4px 14px; padding: 16px 20px; border-radius: 8px; background: linear-gradient(180deg, #13304af2, #0e2238f2); box-shadow: inset 0 0 0 1px rgba(var(--rvb-accent), 0.28), 0 18px 40px rgba(0, 0, 0, 0.32); }
  .voix p { line-height: 1.4; }
  .voix button { grid-column: 2; justify-self: start; min-height: 36px; padding: 0; border: 0; background: none; color: var(--vdg); font-weight: 600; }
  .voix button:hover { color: #a8e0ff; }
  .onde { display: flex; align-items: center; gap: 3px; height: 24px; }
  .onde i { width: 3px; height: 6px; border-radius: 2px; background: var(--vdg); animation: onde 1.3s ease-in-out 3; }
  .onde i:nth-child(even) { height: 13px; animation-delay: 0.15s; }
  .onde i:nth-child(3) { height: 19px; animation-delay: 0.3s; }
  @keyframes onde { 40% { transform: scaleY(1.5); } 70% { transform: scaleY(0.4); } }

  .bas { position: absolute; right: 24px; bottom: 24px; display: flex; align-items: center; gap: 26px; pointer-events: none; }
  .regle { display: flex; flex-direction: column; align-items: flex-end; gap: 5px; font-size: 14px; color: var(--sourdine); }
  .regle i { height: 7px; border: solid #7a8cab; border-width: 0 1.5px 1.5px; }
  .zoom { display: flex; padding: 4px; border-radius: 8px; background: #16243ef2; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35); pointer-events: auto; }
  .zoom button { min-width: 44px; height: 44px; display: grid; place-items: center; border: 0; border-radius: 8px; background: none; }
  .zoom button:hover { background: rgba(140, 185, 255, 0.1); }
  .zoom .moi { padding: 0 14px; color: var(--vdg); font-stretch: 84%; font-weight: 600; font-size: 18px; }

  .balise { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }
  .balise i, .balise b { position: absolute; border-radius: 50%; border: 2px solid var(--vdg); left: -18px; top: -18px; width: 36px; height: 36px; }
  /* Quelques battements puis repos : une animation sans fin coûterait du processeur pendant le jeu. */
  .balise i { animation: halo 2.6s ease-out 4 both; }
  @keyframes halo { 0% { transform: scale(0.8); opacity: 0.9; } 100% { transform: scale(2.2); opacity: 0; } }

  @container (max-width: 1250px) {
    .gauche, .voix { width: 300px; }
    .fiche { width: 330px; }
    .fil { left: 342px; transform: none; }
    .fiche ~ .bas .regle { display: none; }
  }
  @container (max-width: 900px) {
    .gauche { left: 10px; right: 10px; top: 10px; width: auto; max-height: 60%; padding: 8px; gap: 8px; border-radius: 8px; }
    .gauche:not(.ouvert) > :not(.champ) { display: none; }
    .gauche.ouvert { z-index: 2; }
    .champ kbd { display: none; }
    .fil { left: 10px; top: 80px; max-width: calc(100% - 20px); overflow-x: auto; scrollbar-width: none; }
    .fil button { padding: 0 9px; font-size: 17px; }
    .fil i { flex: none; }
    .fiche { left: 10px; right: 10px; top: auto; bottom: 10px; width: auto; max-height: 46%; padding: 18px 20px; }
    .voix { left: 10px; right: 10px; bottom: 76px; width: auto; padding: 12px 16px; }
    .bas { left: 10px; right: 10px; bottom: 10px; justify-content: space-between; }
    .fiche ~ .voix, .fiche ~ .bas { display: none; }
    h1 { font-size: 30px; }
  }
  /* Panneau détaché très bas : la carte d'abord, la phrase du copilote s'efface. */
  @media (max-height: 480px) { .voix { display: none; } }
  @media (prefers-reduced-motion: reduce) { .carte, .carte *, .carte *::before { animation: none; transition: none; } .balise i { display: none; } }
</style>
