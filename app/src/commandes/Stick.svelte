<script lang="ts">
  // Un stick : son schéma au milieu, et de chaque côté la liste de ses commandes avec l'action
  // posée dessus dans la situation et la couche affichées. Un fil relie chaque liste à sa commande.
  import { NOMS_FACONS, contexteDe, nomAction, type Affectation, type Controle, type Cote, type Partie } from '@copilote/commandes';
  import { ecran, SOLR2 } from './etat.svelte';
  import DessinStick from './DessinStick.svelte';

  let { cote }: { cote: Cote } = $props();

  // Le stick droit est le miroir du gauche pour les commandes du pouce et de l'index.
  const xDe = (c: Controle) => (cote === 'D' && c.miroir ? 300 - c.x : c.x);
  const colonneDe = (c: Controle) => (cote === 'D' && c.miroir ? (c.colonne === 'g' ? 'd' : 'g') : c.colonne);
  const colonne = (col: 'g' | 'd') => SOLR2.filter((c) => colonneDe(c) === col).sort((a, b) => a.y - b.y || xDe(a) - xDe(b));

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

  interface Ligne { p: Partie; visibles: Affectation[]; total: number; fonction: string | null; pose: boolean }
  function lignes(c: Controle): Ligne[] {
    return ecran.parties(cote, c).map((p) => {
      const toutes = ecran.affectations(cote, c, p);
      const f = ecran.fonction(cote, c, p);
      const cible = f?.modes[0];
      return {
        p, visibles: toutes.filter((a) => ecran.dansContexte(a)), total: toutes.length,
        fonction: cible ? `Couche ${ecran.montage.modes.find((m) => m.id === cible.cible)?.nom ?? cible.cible ?? ''}${cible.temporaire ? ' (tenir)' : ''}` : f?.souris ? 'Souris : vue libre' : null,
        pose: ecran.emissions(cote, c, p).some((e) => !e.macro),
      };
    });
  }
  const nom = (a: Affectation) => (a.action ? nomAction(a.action) : a.liaison.action);
  const marque = (a: Affectation) => (a.appui === 'long' ? 'long' : a.facon === 'double' ? '2×' : a.facon === 'maintien' ? 'maintien' : null);
  const cle = (a: Affectation) => `${a.liaison.carte}/${a.liaison.action}`;

  // Les fils : de chaque carte à sa commande sur le schéma, recalculés quand la mise en page bouge.
  let bloc = $state<HTMLElement>();
  let dessin = $state<HTMLElement>();
  let fils = $state<{ id: string; d: string }[]>([]);
  function tracer() {
    if (!bloc || !dessin) return;
    const b = bloc.getBoundingClientRect();
    const d = dessin.getBoundingClientRect();
    const k = d.width / 300;
    fils = SOLR2.flatMap((c) => {
      const carte = bloc!.querySelector<HTMLElement>(`[data-commande="${c.id}"]`);
      if (!carte) return [];
      const r = carte.getBoundingClientRect();
      const gauche = colonneDe(c) === 'g';
      const x1 = (gauche ? r.right : r.left) - b.left;
      const y1 = r.top + Math.min(r.height / 2, 10.5) - b.top;
      const x2 = d.left - b.left + xDe(c) * k + (gauche ? -1 : 1) * 14 * k;
      const y2 = d.top - b.top + c.y * k;
      const coude = x1 + (gauche ? 1 : -1) * 12;
      return [{ id: c.id, d: `M${x1} ${y1} H${coude} L${x2} ${y2}` }];
    });
  }
  $effect(() => {
    // Relire ce qui change la hauteur des cartes.
    void ecran.mode; void ecran.contexte; void ecran.tableau;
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
                  {#if a}{nom(a)}{:else if l.fonction}<em>{l.fonction}</em>{:else if ecran.pose && l.pose}Poser ici{:else}libre{/if}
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
  <svg class="fils" aria-hidden="true">
    {#each fils as f (f.id)}
      {const c = $derived(SOLR2.find((x) => x.id === f.id)!)}
      <path d={f.d} class={{ fort: actif(c, 'selection') || actif(c, 'survol'), trouve: ecran.trouve(cote, c) }} />
    {/each}
  </svg>
  {@render cartes('g')}
  <div class="milieu">
    <h2>{cote === 'G' ? 'Stick gauche' : 'Stick droit'}</h2>
    <div class="dessin" bind:this={dessin}><DessinStick {cote} {xDe} /></div>
  </div>
  {@render cartes('d')}
</section>

<style>
  .stick { position: relative; display: grid; grid-template-columns: minmax(170px, 1fr) minmax(170px, 236px) minmax(170px, 1fr); gap: 0 26px; align-items: start; min-width: 0; }
  .fils { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
  .fils path { fill: none; stroke: rgba(140, 185, 255, 0.12); stroke-width: 1; transition: stroke 150ms; }
  .fils path.trouve { stroke: var(--c-ok); }
  .fils path.fort { stroke: var(--c-accent); stroke-width: 1.4; }

  .milieu { display: flex; flex-direction: column; align-items: center; gap: var(--e-2); position: sticky; top: 0; }
  h2 { margin: 0; font-size: var(--t-mini); font-weight: 600; letter-spacing: var(--capitales); text-transform: uppercase; color: var(--c-texte-doux); }
  .dessin { width: 100%; }

  .colonne { display: flex; flex-direction: column; gap: 4px; min-width: 0; position: relative; }
  .carte { border-radius: var(--r-moyen); box-shadow: inset 0 0 0 1px var(--c-trait); background: var(--plaque); overflow: hidden; }
  .bloc { transition: box-shadow 150ms; }
  .bloc.survol { box-shadow: inset 0 0 0 1px var(--c-trait-fort); }
  .bloc.trouve { box-shadow: inset 0 0 0 1px var(--c-ok); }
  .bloc.choisi { box-shadow: inset 0 0 0 1.5px var(--c-accent); }
  /* Les boutons sont remis à plat : la carte porte le cadre. */
  .carte button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 7px; width: 100%; min-width: 0; cursor: pointer; }
  .carte button:focus-visible { box-shadow: inset 0 0 0 2px var(--c-accent); }
  .carte .titre { height: 19px; padding: 0 9px; font-size: 0.6875rem; font-weight: 600; letter-spacing: 0.07em; text-transform: uppercase; color: var(--c-texte-doux); background: var(--c-voile); }
  .carte .ligne { height: 21px; padding: 0 9px; font-size: var(--t-mini); color: var(--c-texte-fort); }
  .carte .ligne:hover { background: var(--c-voile-fort); }
  .glyphe { flex: none; width: 18px; text-align: center; color: var(--c-accent); font-weight: 600; font-variant-numeric: tabular-nums; }
  .nom { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nom em { font-style: normal; color: var(--c-attention-texte); }
  .libre .nom { color: var(--c-texte-discret); }
  .libre .glyphe { color: var(--c-texte-discret); }
  .marque, .plus, .situation, .modifie { flex: none; font-size: 0.6875rem; color: var(--c-texte-doux); white-space: nowrap; }
  .marque { padding: 1px 5px; border-radius: 3px; box-shadow: inset 0 0 0 1px var(--c-trait); }
  .plus { color: var(--c-accent-texte); font-weight: 600; }
  .modifie { color: var(--c-ok-texte); font-weight: 600; }
  .carte .ligne.touche { background: var(--c-ok-fond); }
  .carte .ligne.touche .nom { color: var(--c-ok-texte); }
  .carte .ligne.cible { background: var(--c-accent-fond); }
  .carte .ligne.cible:hover { background: var(--c-accent); color: var(--c-sur-accent); }
  .carte .ligne.cible:hover .glyphe, .carte .ligne.cible:hover .nom { color: var(--c-sur-accent); }
</style>
