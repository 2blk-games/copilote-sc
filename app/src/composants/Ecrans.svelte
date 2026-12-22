<script lang="ts">
  // Les écrans du tableau de bord, en pastilles. Chaque écran pose un cadran au centre,
  // des plaques de part et d'autre et, s'il y en a, des bandes en bas.
  // - L'écran suit la situation (à pied, aux commandes, minage, cargaison) si « Écran auto » est actif ;
  //   un choix manuel reste en place jusqu'au prochain changement de situation. La raison s'affiche.
  // - Mode « Arranger » : masquer un panneau (les autres prennent la place) ou le détacher
  //   dans sa propre fenêtre, qui ne prend jamais le focus du jeu.
  import { Onglets, Pastille, Logo } from '@copilote/ui';
  import { etat } from '../lib/etat.svelte';
  import { api } from '../lib/api';
  import { ECRANS, PANNEAUX, panneauxDe, type Panneau } from '../lib/ecrans';
  import { ecranAuto, raisonEcranAuto } from '@copilote/domaine';
  import { horloge } from '../lib/etat.svelte';
  import { reglages, enregistrer, estMasque, basculerMasque } from '../lib/reglages.svelte';
  import type { Snippet } from 'svelte';

  let { outils, marque = false }: { outils?: Snippet; marque?: boolean } = $props();

  let actif = $state('general');
  let arranger = $state(false);
  let derniereCible: string | null = null;
  let raison = $state<string | null>(null);

  // L'écran suit la situation (à pied, aux commandes, combat, minage, cargaison achetée) ;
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
  const vus = (liste: string[] | undefined) => (liste ?? []).filter((p) => !estMasque(ecran.id, p));
  const centre = $derived(ecran.centre && !estMasque(ecran.id, ecran.centre) ? ecran.centre : null);
  const gauche = $derived(vus(ecran.gauche));
  const droite = $derived(vus(ecran.droite));
  const bas = $derived(vus(ecran.bas));
  const masques = $derived(panneauxDe(ecran).filter((p) => estMasque(ecran.id, p)));
  const rien = $derived(!centre && !gauche.length && !droite.length && !bas.length);
  const missile = $derived(etat.alarmes?.misl === 'majeur');
</script>

{#snippet panneau(P: Panneau, rang: number)}
  <div class="case-panneau" style:--rang={rang}>
    {#if arranger}
      <div class="barre">
        <span>{P.nom}</span>
        <button type="button" class="petit" onclick={() => api.ouvrirFenetre('panneau-' + P.id)}>Détacher</button>
        <button type="button" class="petit" onclick={() => basculerMasque(ecran.id, P.id)}>Masquer</button>
      </div>
    {/if}
    <P.composant {...P.props ?? {}} />
  </div>
{/snippet}

<div class={{ ecrans: true, missile }}>
  <header>
    <div class="gauche-entete">
      {#if marque}<Logo taille={36} />{/if}
      <Onglets nom="Écrans" choix={ECRANS} {actif} onchoisir={(id: string) => { actif = id; raison = null; }} />
      {#if raison && reglages.ongletAuto}<span class="raison"><i aria-hidden="true"></i>Ouvert tout seul : {raison}</span>{/if}
    </div>
    <div class="droite-entete">
      {#if missile}<span class="alerte-missile" role="alert">Missile</span>{/if}
      {#if etat.mode === 'demo'}<Pastille ton="accent">Démo</Pastille>{:else if etat.connexions.telemetrie === 'connectee'}<Pastille ton="ok">Relié au jeu</Pastille>{/if}
      <label class="case" title="Change d'écran tout seul quand tu passes à pied, aux commandes, en minage ou que tu charges une cargaison">
        <input type="checkbox" bind:checked={reglages.ongletAuto} onchange={enregistrer} /> Écran auto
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

  {#key ecran.id}
    {#if bas.length && !centre}
      <div class="bas">{#each bas as id, i (id)}{@render panneau(PANNEAUX[id], i)}{/each}</div>
    {/if}
    {#if centre || gauche.length || droite.length}
      <div class={{ scene: true, 'sans-centre': !centre, 'sans-gauche': !gauche.length, 'sans-droite': !droite.length }}>
        {#if gauche.length}<div class="colonne">{#each gauche as id, i (id)}{@render panneau(PANNEAUX[id], i + 1)}{/each}</div>{/if}
        {#if centre}<div class="centre">{@render panneau(PANNEAUX[centre], 0)}</div>{/if}
        {#if droite.length}<div class="colonne">{#each droite as id, i (id)}{@render panneau(PANNEAUX[id], i + 2)}{/each}</div>{/if}
      </div>
    {/if}
    {#if bas.length && centre}
      <div class="bas">{#each bas as id, i (id)}{@render panneau(PANNEAUX[id], i + 3)}{/each}</div>
    {/if}
    {#if rien}
      <p class="doux">Tous les panneaux de cet écran sont masqués. Clique « Arranger » pour les remettre.</p>
    {/if}
  {/key}
</div>

<style>
  .ecrans { position: relative; display: flex; flex-direction: column; gap: var(--e-5); min-height: 100%; container-type: inline-size; }
  /* Alerte missile sobre : un cadre vermillon fixe et une pastille, sans clignotement. */
  .ecrans.missile::after { content: ''; position: fixed; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 4px var(--c-danger); z-index: 10; }
  .alerte-missile { padding: 5px 16px; border-radius: var(--r-pilule); background: var(--c-danger); color: #2a0c06; font-weight: 700; }
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-3) var(--e-4); flex-wrap: wrap; }
  .gauche-entete, .droite-entete { display: flex; align-items: center; gap: var(--e-3); flex-wrap: wrap; }
  .droite-entete { margin-left: auto; justify-content: flex-end; }
  .droite-entete :global(button) { min-height: 38px; padding: 0 16px; font-size: var(--t-petit); }
  .raison { display: inline-flex; align-items: center; gap: 8px; color: var(--c-info-texte); font-size: var(--t-petit); animation: c-arrivee 500ms var(--courbe); }
  .raison i { width: 8px; height: 8px; border-radius: 50%; background: var(--c-info); box-shadow: 0 0 0 4px rgba(102, 199, 182, 0.2); }
  .case { display: flex; align-items: center; gap: 8px; color: var(--c-texte-doux); font-size: var(--t-petit); cursor: pointer; }

  /* La scène : plaques, cadran, plaques. */
  .scene { flex: 1; display: grid; grid-template-columns: minmax(250px, 1fr) minmax(340px, 1.3fr) minmax(250px, 1fr); gap: var(--e-5); align-items: center; }
  .scene.sans-gauche { grid-template-columns: minmax(340px, 1.3fr) minmax(250px, 1fr); }
  .scene.sans-droite { grid-template-columns: minmax(250px, 1fr) minmax(340px, 1.3fr); }
  .scene.sans-gauche.sans-droite { grid-template-columns: 1fr; }
  .scene.sans-centre { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); align-items: start; flex: none; }
  .colonne { display: flex; flex-direction: column; gap: var(--e-4); min-width: 0; }
  .centre { min-width: 0; }
  .bas { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--e-4); align-items: start; }
  .case-panneau { display: flex; flex-direction: column; gap: var(--e-2); min-width: 0; }
  .case-panneau > :global(*) { animation-delay: calc(var(--rang) * 70ms); }
  .barre { display: flex; align-items: center; gap: var(--e-2); padding: 0 6px; }
  .barre span { flex: 1; font-weight: 600; color: var(--c-accent-texte); }
  .masques { display: flex; align-items: center; gap: var(--e-2); flex-wrap: wrap; margin: 0; color: var(--c-texte-doux); }
  .doux { color: var(--c-texte-doux); }

  /* Fenêtre étroite : le cadran d'abord, les plaques dessous. */
  @container (max-width: 860px) {
    .scene, .scene.sans-gauche, .scene.sans-droite { grid-template-columns: 1fr; }
    .centre { order: -1; }
  }
</style>
