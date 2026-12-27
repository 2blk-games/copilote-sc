<script lang="ts">
  // HUD posé sur le jeu. Deux formes : « complet » (trois lignes) et « bande » (une ligne).
  // Budget de performance (docs/architecture.md) : aucune ombre, aucun flou, aucune animation,
  // police système, et aucun minuteur ici. Le composant ne se redessine que si ses props changent.
  import { formatChrono } from '../format';
  import type { Lieu, Mission, Quantum } from '../types';

  let { forme = 'complet', lieu, mission, quantum, alerte = null, lignes = [] }: {
    forme?: 'complet' | 'bande';
    lieu: Lieu | null;
    mission: Mission | null;
    quantum: Quantum | null;
    /** Texte d'alerte à afficher à la place du reste ; l'app la retire après deux secondes. */
    alerte?: string | null;
    /** Lignes en plus, sous les autres (minuteur le plus proche, prochain arrêt…). */
    lignes?: { cle: string; texte: string; valeur?: string; /** Peut passer sur une deuxième ligne. */ long?: boolean }[];
  } = $props();

  const enVoyage = $derived(quantum?.etat === 'voyage' && quantum.etaS != null);
  const zone = $derived(lieu ? [lieu.juridiction, lieu.armistice ? 'armistice' : null].filter(Boolean).join(', ') : '');
  const avancement = $derived(mission && mission.total > 0 ? `${mission.faits}\u00a0sur\u00a0${mission.total}` : '');
</script>

{#if alerte}
  <div class={['hud alerte', forme]} role="alert">{alerte}</div>
{:else if forme === 'bande'}
  <div class="hud bande">
    {#if enVoyage}<span><b class="cle">QT</b> <b class="chrono">{formatChrono(quantum?.etaS ?? 0)}</b> {quantum?.destination ?? ''}</span>{/if}
    {#if mission}<span class="doux">Mission {avancement}</span>{/if}
    {#if zone}<span class="zone">{zone}</span>{/if}
    {#each lignes as l (l.cle)}<span class="texte"><b class="cle">{l.cle}</b> {l.valeur ? l.valeur + ' · ' : ''}{l.texte}</span>{/each}
  </div>
{:else}
  <div class="hud complet">
    {#if enVoyage}
      <div class="ligne"><span class="cle">Quantum</span><b class="chrono grand">{formatChrono(quantum?.etaS ?? 0)}</b><span class="doux texte">{quantum?.destination ?? ''}</span></div>
    {/if}
    {#if mission}
      <div class="ligne"><span class="cle">Mission</span><span class="objectif">{mission.objectif ?? mission.titre}{avancement ? `, ${avancement}` : ''}</span></div>
    {/if}
    {#if zone}
      <div class="ligne"><span class="cle zone">Zone</span><span class="zone">{zone}</span></div>
    {/if}
    {#each lignes as l (l.cle)}
      <div class="ligne"><span class="cle">{l.cle}</span>{#if l.valeur}<b class="chrono">{l.valeur}</b>{/if}<span class={l.long ? 'objectif' : 'texte'}>{l.texte}</span></div>
    {/each}
  </div>
{/if}

<style>
  .hud {
    font-family: var(--police-hud);
    color: var(--c-texte);
    background: rgba(8, 14, 27, 0.84);
    border: 1px solid var(--c-trait-fort);
    border-radius: 8px;
    font-size: 16px;
  }
  .complet { width: 330px; box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
  .bande { display: inline-flex; align-items: baseline; gap: 18px; max-width: 100%; box-sizing: border-box; padding: 7px 16px; white-space: nowrap; }
  .bande > span { flex: none; }
  .bande > .texte { flex: 0 1 auto; }
  .ligne { display: flex; align-items: baseline; gap: 10px; line-height: 1.25; }
  .cle { font-size: 14px; font-weight: 600; color: var(--c-info); }
  .ligne .cle { width: 86px; flex: none; }
  .chrono { font-variant-numeric: tabular-nums; }
  .grand { font-size: 26px; }
  .doux { color: var(--c-texte-doux); }
  /* Un objectif long tient sur deux lignes : la fenêtre a une hauteur fixe. */
  .objectif { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .texte { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .zone { color: var(--c-attention-texte); }
  .cle.zone { color: var(--c-attention); }
  .alerte {
    display: inline-block;
    max-width: 100%;
    box-sizing: border-box;
    padding: 12px 22px;
    font-size: 26px;
    font-weight: 700;
    color: var(--c-danger-texte);
    background: rgba(58, 14, 26, 0.9);
    border: 2px solid var(--c-danger);
    line-height: 1.2;
  }
  /* La bande n'a qu'une ligne de haut : l'alerte y tient aussi. */
  .alerte.bande { display: block; padding: 5px 16px; font-size: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
