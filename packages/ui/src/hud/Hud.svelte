<script lang="ts">
  // HUD posé sur le jeu. Deux formes : « complet » (trois lignes) et « bande » (une ligne).
  // Budget de performance (docs/architecture.md) : aucune ombre, aucun flou, aucune animation,
  // police système, et aucun minuteur ici. Le composant ne se redessine que si ses props changent.
  import { formatChrono } from '../format';
  import type { Lieu, Mission, Quantum } from '../types';

  let { forme = 'complet', lieu, mission, quantum, alerte = null }: {
    forme?: 'complet' | 'bande';
    lieu: Lieu | null;
    mission: Mission | null;
    quantum: Quantum | null;
    /** Texte d'alerte à afficher à la place du reste ; l'app la retire après deux secondes. */
    alerte?: string | null;
  } = $props();

  const enVoyage = $derived(quantum?.etat === 'voyage' && quantum.etaS != null);
  const zone = $derived(lieu ? [lieu.juridiction, lieu.armistice ? 'armistice' : null].filter(Boolean).join(' · ') : '');
  const avancement = $derived(mission && mission.total > 0 ? `${mission.faits} sur ${mission.total}` : '');
</script>

{#if alerte}
  <div class="hud alerte" role="alert">{alerte}</div>
{:else if forme === 'bande'}
  <div class="hud bande">
    {#if enVoyage}<span><b class="cle">QT</b> <b class="chrono">{formatChrono(quantum?.etaS ?? 0)}</b> {quantum?.destination ?? ''}</span>{/if}
    {#if mission}<span class="doux">Mission {avancement}</span>{/if}
    {#if zone}<span class="zone">{zone}</span>{/if}
  </div>
{:else}
  <div class="hud complet">
    {#if enVoyage}
      <div class="ligne"><span class="cle">QUANTUM</span><b class="chrono grand">{formatChrono(quantum?.etaS ?? 0)}</b><span class="doux">{quantum?.destination ?? ''}</span></div>
    {/if}
    {#if mission}
      <div class="ligne"><span class="cle">MISSION</span><span>{mission.objectif ?? mission.titre}{avancement ? ` · ${avancement}` : ''}</span></div>
    {/if}
    {#if zone}
      <div class="ligne"><span class="cle zone">ZONE</span><span class="zone">{zone}</span></div>
    {/if}
  </div>
{/if}

<style>
  .hud {
    font-family: var(--police-hud);
    color: var(--c-texte);
    background: rgba(5, 8, 12, 0.78);
    border: 1px solid var(--c-trait-fort);
    border-radius: 6px;
    font-size: 16px;
  }
  .complet { width: 330px; box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
  .bande { display: inline-flex; align-items: baseline; gap: 18px; padding: 7px 16px; white-space: nowrap; }
  .ligne { display: flex; align-items: baseline; gap: 10px; line-height: 1.25; }
  .cle { font-size: 13px; font-weight: 700; letter-spacing: 0.08em; color: var(--c-info); }
  .ligne .cle { width: 86px; flex: none; }
  .chrono { font-variant-numeric: tabular-nums; }
  .grand { font-size: 26px; }
  .doux { color: var(--c-texte-doux); }
  .zone { color: var(--c-accent-texte); }
  .cle.zone { color: var(--c-accent); }
  .alerte {
    display: inline-block;
    padding: 12px 22px;
    font-size: 26px;
    font-weight: 700;
    color: #ffd9d1;
    background: rgba(42, 12, 6, 0.86);
    border: 2px solid var(--c-danger);
    white-space: nowrap;
  }
</style>
