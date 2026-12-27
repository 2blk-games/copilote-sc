<script lang="ts">
  // Un stick : son modèle en volume au milieu (s'il est sur ce PC), et de chaque côté les étiquettes de ses commandes avec
  // l'action posée dessus dans la situation et la couche affichées. Un fil relie chaque étiquette à sa
  // commande et la suit quand on tourne le stick. Les commandes sans action restent hors de la liste
  // tant qu'on ne demande pas à les voir : l'écran ne montre que ce qui sert.
  import { NOMS_FACONS, contexteDe, nomAction, type Affectation, type Controle, type Cote, type Emission, type Partie } from '@copilote/commandes';
  import { ecran, SOLR2 } from './etat.svelte';
  import { duCopilote } from './copilote';
  import { modele } from './modele.svelte';
  import { colonneDe } from './modele3d';
  import { echelleActuelle } from '../lib/echelle';
  import Stick3D, { type Point } from './Stick3D.svelte';

  let { cote }: { cote: Cote } = $props();

  const colonne = (col: 'g' | 'd') => SOLR2.filter((c) => colonneDe(cote, c.id) === col).sort((a, b) => a.y - b.y || a.x - b.x);

  /** Un bouton simple tient sur une ligne, sans titre ; les boutons voisins partagent une carte. */
  const seul = (c: Controle) => c.forme === 'bouton';
  function groupes(col: 'g' | 'd'): Controle[][] {
    const g: Controle[][] = [];
    for (const c of colonne(col).filter((x) => lignes(x).length)) {
      const dernier = g[g.length - 1];
      if (dernier && seul(c) && seul(dernier[0]) && c.zone === dernier[0].zone) dernier.push(c);
      else g.push([c]);
    }
    return g;
  }

  const nomCopilote = (e: Emission[]) => { const b = duCopilote(e); return b.length ? `Copilote : ${b.map((x) => x.nom).join(', ')}` : null; };
  interface Ligne { p: Partie; visibles: Affectation[]; fonction: string | null; pose: boolean }
  function lignes(c: Controle): Ligne[] {
    // En train de poser une action, toutes les places libres se montrent : c'est là qu'on la pose.
    const tout = ecran.libres || !!ecran.pose;
    return ecran.parties(cote, c).map((p) => {
      const f = ecran.fonction(cote, c, p);
      const cible = f?.modes[0];
      return {
        p, visibles: ecran.affectations(cote, c, p).filter((a) => ecran.dansContexte(a)),
        fonction: cible ? `Couche ${ecran.montage.modes.find((m) => m.id === cible.cible)?.nom ?? cible.cible ?? ''}${cible.temporaire ? ' (tenir)' : ''}` : f?.souris ? 'Souris : vue libre' : nomCopilote(ecran.emissions(cote, c, p)),
        pose: ecran.emissions(cote, c, p).some((e) => !e.macro),
      };
    }).filter((l) => tout || l.visibles.length || l.fonction);
  }
  const nom = (a: Affectation) => (a.action ? nomAction(a.action) : a.liaison.action);
  const marque = (a: Affectation) => (a.appui === 'long' ? 'long' : a.facon === 'double' ? '2×' : a.facon === 'maintien' ? 'maintien' : null);
  const cle = (a: Affectation) => `${a.liaison.carte}/${a.liaison.action}`;
  const libres = $derived(SOLR2.filter((c) => !ecran.parties(cote, c).some((p) => ecran.fonction(cote, c, p) || duCopilote(ecran.emissions(cote, c, p)).length || ecran.affectations(cote, c, p).some((a) => ecran.dansContexte(a)))).length);

  // Les fils : de chaque étiquette au point de sa commande sur le modèle, redonné à chaque image rendue.
  let bloc = $state<HTMLElement>();
  let dessin = $state<HTMLElement>();
  let points = $state.raw(new Map<string, Point>());
  let fils = $state.raw<{ id: string; d: string; x: number; y: number; cache: boolean }[]>([]);
  function tracer() {
    if (!bloc || !dessin) return;
    // Les rectangles sont mesurés à l'écran, le tracé se fait dans l'unité de la page : on retire l'échelle de l'app.
    const z = echelleActuelle();
    const rect = (el: Element) => { const r = el.getBoundingClientRect(); return { left: r.left / z, right: r.right / z, top: r.top / z, height: r.height / z }; };
    const b = rect(bloc);
    const d = rect(dessin);
    fils = SOLR2.flatMap((c) => {
      const pt = points.get(c.id);
      if (!pt) return [];
      const x = d.left - b.left + pt.x, y = d.top - b.top + pt.y;
      const carte = bloc!.querySelector<HTMLElement>(`[data-commande="${c.id}"]`);
      if (!carte) return [{ id: c.id, d: '', x, y, cache: pt.cache }];
      const r = rect(carte);
      const gauche = colonneDe(cote, c.id) === 'g';
      const x1 = (gauche ? r.right : r.left) - b.left;
      const y1 = r.top + Math.min(r.height / 2, 14) - b.top;
      const coude = x1 + (gauche ? 1 : -1) * 16;
      return [{ id: c.id, d: `M${x1} ${y1} H${coude} L${x} ${y}`, x, y, cache: pt.cache }];
    });
  }
  $effect(() => {
    // Relire ce qui change la hauteur des cartes.
    void ecran.mode; void ecran.contexte; void ecran.tableau; void ecran.libres; void ecran.pose; void ecran.sticks; void points;
    const o = new ResizeObserver(tracer);
    if (bloc) o.observe(bloc);
    requestAnimationFrame(tracer);
    return () => o.disconnect();
  });

  const actif = (c: Controle, quoi: 'selection' | 'survol') => ecran[quoi]?.cote === cote && ecran[quoi]?.controle === c.id;
</script>

{#snippet cartes(col: 'g' | 'd')}
  <div class={['colonne', col]}>
    {#each groupes(col) as g (g[0].id)}
      <div class="carte">
        {#each g as c (c.id)}
          {const ls = $derived(lignes(c))}
          <div class={['bloc', { choisi: actif(c, 'selection'), survol: actif(c, 'survol'), trouve: ecran.trouve(cote, c) }]} data-commande={c.id} role="group" aria-label={c.nom}
            onpointerenter={() => (ecran.survol = { cote, controle: c.id })} onpointerleave={() => (ecran.survol = null)}>
            {#if !seul(c)}
              <button type="button" class="titre" onclick={() => (ecran.selection = { cote, controle: c.id })}>{c.nom}</button>
            {/if}
            {#each ls as l (l.p.id)}
              {const a = $derived(l.visibles[0])}
              <button type="button" class={['ligne', { libre: !a && !l.fonction, cible: !!ecran.pose && l.pose, touche: l.visibles.some((x) => ecran.trouvees.has(cle(x))) && !!ecran.q.trim() }]}
                title={l.visibles.map((x) => `${nom(x)} (${NOMS_FACONS[x.facon]})`).join('\n') || l.fonction || undefined}
                onclick={() => (ecran.pose && l.pose ? ecran.poser(cote, c, l.p) : (ecran.selection = { cote, controle: c.id }))}>
                <span class="glyphe">{seul(c) ? c.nom.replace('Bouton ', '') : l.p.glyphe}</span>
                <span class="nom">
                  {#if a}{nom(a)}{:else if l.fonction}<em class={{ copilote: l.fonction.startsWith('Copilote') }}>{l.fonction}</em>{:else if ecran.pose && l.pose}Poser ici{:else}libre{/if}
                </span>
                {#if l.visibles.some((x) => ecran.changees.has(cle(x)))}<span class="modifie">modifié</span>{/if}
                {#if a && marque(a)}<span class="marque">{marque(a)}</span>{/if}
                {#if a && ecran.contexte === 'tous'}<span class="situation">{contexteDe(a.liaison.carte)?.nom ?? ''}</span>{/if}
                {#if l.visibles.length > 1}<span class="plus">+{l.visibles.length - 1}</span>{/if}
              </button>
            {/each}
          </div>
        {/each}
      </div>
    {/each}
  </div>
{/snippet}

<section class="stick" bind:this={bloc} aria-label={cote === 'G' ? 'Stick gauche' : 'Stick droit'}>
  {@render cartes('g')}
  <div class="milieu">
    <h2>{cote === 'G' ? 'Stick gauche' : 'Stick droit'}</h2>
    <div class="dessin" bind:this={dessin}><Stick3D {cote} onprojeter={(p) => (points = p)} /></div>
    <p class="aide">{#if modele.etat === 'pret'}Glisse pour tourner · double clic pour revenir de face{#if libres && !ecran.libres}{' · '}{/if}{/if}{#if libres && !ecran.libres}{libres} commande{libres > 1 ? 's' : ''} libre{libres > 1 ? 's' : ''} ici{/if}</p>
    {#if modele.etat === 'pret'}<p class="aide origine">Modèle 3D : HOTAS Uplink, DeltaWerks</p>{/if}
  </div>
  {@render cartes('d')}
  <svg class="fils" aria-hidden="true">
    {#each fils as f (f.id)}
      {const c = $derived(SOLR2.find((x) => x.id === f.id)!)}
      {const etat = $derived({ fort: actif(c, 'selection') || actif(c, 'survol'), trouve: ecran.trouve(cote, c), cache: f.cache })}
      {#if f.d}<path d={f.d} class={etat} />{/if}
      {#if etat.fort && !f.cache}<circle cx={f.x} cy={f.y} r="13" class="halo" />{/if}
      {#if f.d || etat.fort}<circle cx={f.x} cy={f.y} r={etat.fort ? 6 : 3} class={etat} />{/if}
    {/each}
  </svg>
</section>

<style>
  .stick { position: relative; display: grid; grid-template-columns: minmax(190px, 1fr) minmax(280px, 1.25fr) minmax(190px, 1fr); gap: 0 10px; align-items: start; min-width: 0; }
  .fils { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
  .fils path { fill: none; stroke: rgba(140, 185, 255, 0.3); stroke-width: 1; transition: stroke 150ms; }
  .fils circle { fill: var(--c-texte-fort); stroke: rgba(4, 18, 30, 0.7); stroke-width: 1; }
  .fils .cache { opacity: 0.35; stroke-dasharray: 3 4; }
  .fils circle.cache { stroke-dasharray: none; }
  .fils path.trouve { stroke: var(--c-ok); }
  .fils circle.trouve { fill: var(--c-ok); }
  .fils path.fort { stroke: var(--c-accent); stroke-width: 1.6; opacity: 1; }
  .fils circle.fort { fill: none; stroke: var(--c-accent); stroke-width: 2; opacity: 1; }
  .fils circle.halo { fill: var(--c-accent); stroke: none; opacity: 0.28; filter: blur(5px); }

  .milieu { display: flex; flex-direction: column; align-items: center; gap: var(--e-1); position: sticky; top: 0; min-width: 0; }
  h2 { margin: 0; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte-doux); }
  .dessin { width: 100%; aspect-ratio: 5 / 6; max-height: calc(100 * var(--vh, 1vh) - 250px); min-height: 380px;
    background: radial-gradient(ellipse 60% 46% at 50% 56%, rgba(var(--rvb-accent), 0.1), transparent 70%); }
  .aide { margin: 0; font-size: var(--t-mini); color: var(--c-texte-discret); text-align: center; }
  .aide.origine { opacity: 0.75; }

  .colonne { display: flex; flex-direction: column; gap: 6px; min-width: 0; position: relative; z-index: 1; }
  .carte { border-radius: var(--r-moyen); box-shadow: inset 0 0 0 1px var(--c-trait); background: var(--plaque); overflow: hidden; }
  .bloc { transition: box-shadow 150ms; }
  .bloc.survol { box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .bloc.trouve { box-shadow: inset 0 0 0 1px var(--c-ok); }
  .bloc.choisi { box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  /* Les boutons sont remis à plat : la carte porte le cadre. */
  .carte button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; cursor: pointer; }
  .carte button:focus-visible { box-shadow: inset 0 0 0 2px var(--c-accent); }
  .carte .titre { min-height: 22px; padding: 0 10px; font-size: 0.6875rem; font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; color: var(--c-texte-doux); background: var(--c-voile); }
  .carte .ligne { min-height: 28px; padding: 3px 10px; font-size: var(--t-legende); line-height: 1.2; color: var(--c-texte-fort); }
  .carte .ligne:hover { background: var(--c-voile-fort); }
  .glyphe { flex: none; width: 18px; text-align: center; color: var(--c-accent); font-weight: 600; font-variant-numeric: tabular-nums; }
  /* Le nom d'une action tient sur deux lignes au plus : on le lit en entier sans survoler. */
  .nom { flex: 1; min-width: 0; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  .nom em { font-style: normal; color: var(--c-attention-texte); }
  .nom em.copilote { color: var(--c-accent); }
  .libre .nom { color: var(--c-texte-discret); }
  .libre .glyphe { color: var(--c-texte-discret); }
  .marque, .plus, .situation, .modifie { flex: none; font-size: 0.6875rem; color: var(--c-texte-doux); white-space: nowrap; }
  .marque { padding: 1px 5px; border-radius: 3px; box-shadow: inset 0 0 0 1px var(--c-trait); }
  .plus { color: var(--c-accent-texte); font-weight: 600; }
  .modifie { color: var(--c-ok-texte); font-weight: 600; }
  .carte .ligne.touche { background: var(--c-ok-fond); }
  .carte .ligne.touche .nom { color: var(--c-ok-texte); }
  .carte .ligne.cible { background: var(--c-accent-fond); }
  /* La ligne où poser la commande s'éclaire sans passer à l'aplat, réservé au bouton principal. */
  .carte .ligne.cible:hover { background: rgba(var(--rvb-accent), 0.26); box-shadow: inset 0 0 0 1px var(--c-accent); }
  .carte .ligne.cible:hover .glyphe, .carte .ligne.cible:hover .nom { color: var(--c-texte-fort); }
</style>
