<script lang="ts">
  // Les écrans du tableau de bord (Général, Vol, À pied, Actions) en onglets.
  // - L'onglet suit la situation (à pied, aux commandes) si « onglet automatique » est actif ;
  //   un choix manuel reste en place jusqu'au prochain changement de situation.
  // - Mode « Arranger » : masquer un panneau (les autres prennent la place) ou le détacher
  //   dans sa propre fenêtre, qui ne prend jamais le focus du jeu.
  import { Onglets, Pastille } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { ECRANS, PANNEAUX } from '../lib/ecrans';
  import { ecranAuto, raisonEcranAuto } from '@copilote/domaine';
  import { horloge } from '../lib/etat.svelte';
  import { reglages, enregistrer, estMasque, basculerMasque } from '../lib/reglages.svelte';
  import type { Snippet } from 'svelte';

  let { outils }: { outils?: Snippet } = $props();

  let actif = $state('general');
  let arranger = $state(false);
  let derniereCible: string | null = null;
  let raison = $state<string | null>(null);

  // L'onglet suit la situation (à pied, aux commandes, combat, minage, cargaison achetée) ;
  // il ne bouge que quand la situation change, pas à chaque mise à jour.
  $effect(() => {
    const cible = ecranAuto(etat, horloge.maintenant);
    if (cible === derniereCible) return;
    derniereCible = cible;
    if (reglages.ongletAuto && cible) {
      actif = cible;
      raison = raisonEcranAuto(etat, horloge.maintenant);
    }
  });

  const ecran = $derived(ECRANS.find((e) => e.id === actif) ?? ECRANS[0]);
  const visibles = $derived(ecran.panneaux.filter((p) => !estMasque(ecran.id, p)));
  const masques = $derived(ecran.panneaux.filter((p) => estMasque(ecran.id, p)));
  const missile = $derived(etat.alarmes?.misl === 'majeur');
</script>

<div class={{ ecrans: true, missile }}>
  <header>
    <Onglets nom="Écrans" choix={ECRANS} {actif} onchoisir={(id: string) => { actif = id; raison = null; }} />
    <div class="droite">
      {#if missile}<span class="alerte-missile" role="alert">MISSILE</span>{/if}
      {#if raison && reglages.ongletAuto}<span class="raison">Ouvert tout seul : {raison}</span>{/if}
      {#if etat.mode === 'demo'}<Pastille ton="accent">DÉMO</Pastille>{:else if etat.connexions.telemetrie === 'connectee'}<Pastille ton="ok">EN DIRECT</Pastille>{/if}
      <label class="case" title="Change d'onglet tout seul quand tu passes à pied ou aux commandes">
        <input type="checkbox" bind:checked={reglages.ongletAuto} onchange={enregistrer} /> Onglet auto
      </label>
      <button type="button" class={{ actif: arranger }} onclick={() => (arranger = !arranger)}>{arranger ? 'Terminé' : 'Arranger'}</button>
      {@render outils?.()}
    </div>
  </header>

  {#if arranger && masques.length}
    <p class="masques">Masqués :
      {#each masques as id (id)}<button type="button" class="petit" onclick={() => basculerMasque(ecran.id, id)}>Remettre {PANNEAUX[id].nom}</button>{/each}
    </p>
  {/if}

  <div class="grille">
    {#each visibles.map((id) => PANNEAUX[id]) as P (P.id)}
      <div class={{ 'case-panneau': true, large: P.large }}>
        {#if arranger}
          <div class="barre">
            <span>{P.nom}</span>
            <button type="button" class="petit" onclick={() => api.ouvrirFenetre('panneau-' + P.id)}>Détacher</button>
            <button type="button" class="petit" onclick={() => basculerMasque(ecran.id, P.id)}>Masquer</button>
          </div>
        {/if}
        <P.composant />
      </div>
    {:else}
      <p class="doux">Tous les panneaux de cet écran sont masqués. Clique « Arranger » pour les remettre.</p>
    {/each}
  </div>
</div>

<style>
  .raison { color: var(--c-texte-doux); font-size: var(--t-petit); }
  .ecrans { position: relative; display: flex; flex-direction: column; gap: var(--e-4); min-height: 100%; }
  /* Alerte missile sobre : un cadre rouge fixe et une pastille, sans clignotement. */
  .ecrans.missile::after { content: ''; position: fixed; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 4px var(--c-danger); z-index: 10; }
  .alerte-missile { padding: 4px 12px; border-radius: var(--r-pilule); background: var(--c-danger); color: var(--c-danger-fond); font-weight: 700; letter-spacing: 0.1em; }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3); flex-wrap: wrap; }
  .droite { display: flex; align-items: center; gap: var(--e-3); flex-wrap: wrap; }
  .case { display: flex; align-items: center; gap: 6px; color: var(--c-texte-doux); }
  button { min-height: var(--cible, 44px); padding: 0 var(--e-4); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); cursor: pointer; font: inherit; }
  button:hover, button.actif { border-color: var(--c-accent); }
  button.petit { min-height: 32px; padding: 0 var(--e-3); font-size: var(--t-petit); }
  .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: var(--e-4); align-content: start; }
  .case-panneau { display: flex; flex-direction: column; gap: var(--e-2); min-width: 0; }
  .case-panneau > :global(.tuile) { flex: 1; }
  .large { grid-column: 1 / -1; }
  .barre { display: flex; align-items: center; gap: var(--e-2); }
  .barre span { flex: 1; font-weight: 600; }
  .masques { display: flex; align-items: center; gap: var(--e-2); flex-wrap: wrap; margin: 0; color: var(--c-texte-doux); }
  .doux { color: var(--c-texte-doux); }
</style>
