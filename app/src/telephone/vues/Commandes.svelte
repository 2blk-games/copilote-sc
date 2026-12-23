<script lang="ts">
  // Les actions du jeu en grosses touches : l'énergie d'abord, puis les favoris choisis sur le PC et
  // les familles d'actions que le jeu propose. Une action ne part que d'un appui, verrou ouvert.
  import type { NomIcone } from '@copilote/ui';
  import type { Energie } from '@copilote/domaine';
  import { FAMILLES, preparerActions } from '../../lib/actions';
  import { commande, proposee, RACCOURCIS, suivreActions } from '../../lib/commande.svelte';
  import { etat } from '../../lib/etat.svelte';
  import { carnet, liaison } from '../liaison.svelte';
  import Touche from '../Touche.svelte';

  $effect(suivreActions);

  /** « Mode Découplé (activer ou désactiver) » : la parenthèse ne tient pas sur une touche et n'apprend rien. */
  const court = (nom: string) => nom.replace(/\s*\((?:on\/off|activer ou désactiver)\)$/i, '').replace(/(\p{L})\/(\p{L})/gu, '$1/\u200b$2');
  const menu = $derived(preparerActions(commande.actions));
  // Le jeu ouvre aux applis l'arrêt et la mise en marche de chaque système, pas la répartition
  // (− / + / Max) : liste ListTriggerableActions lue sur un jeu 5.0 le 23/12/2026.
  const SYSTEMES: { cle: keyof Energie; nom: string; icone: NomIcone; action: string; mots: [string, string] }[] = [
    { cle: 'moteurs', nom: 'Moteurs', icone: 'moteurs', action: RACCOURCIS.energie.groupes.moteurs.bascule, mots: ['En marche', 'Éteints'] },
    { cle: 'generateursBoucliers', nom: 'Boucliers', icone: 'coque', action: RACCOURCIS.energie.groupes.boucliers.bascule, mots: ['En marche', 'Éteints'] },
    { cle: 'armes', nom: 'Armes', icone: 'armes', action: RACCOURCIS.energie.groupes.armes.bascule, mots: ['En marche', 'Éteintes'] },
    { cle: 'centrales', nom: 'Tout le vaisseau', icone: 'energie', action: RACCOURCIS.energie.tout, mots: ['En marche', 'Éteint'] },
  ];
  /** Le jeu laisse-t-il régler l'énergie ? Sinon la page s'ouvre sur ce qu'il permet. */
  const energie = $derived(SYSTEMES.some((g) => proposee(g.action)));
  const choix = $derived([
    ...(energie || !commande.recues ? [{ id: 'energie-vaisseau', nom: 'Énergie' }] : []),
    { id: 'favoris', nom: 'Favoris' },
    ...FAMILLES.filter((f) => menu.some((a) => a.famille === f.id)).map(({ id, nom }) => ({ id, nom: id === 'energie' ? 'Systèmes' : nom })),
  ]);
  let choisi = $state('energie-vaisseau');
  const actif = $derived(choix.some((c) => c.id === choisi) ? choisi : (choix.find((c) => c.id !== 'favoris')?.id ?? 'favoris'));
  const visibles = $derived(menu.filter((a) => (actif === 'favoris' ? carnet.favoris.includes(a.nom) : a.famille === actif)));

  const e = $derived(etat.vaisseau?.energie ?? null);
</script>

{#if !liaison.actions || !etat.actionsDisponibles}
  <div class="t-bloc message">
    <h2>{liaison.actions ? 'Le jeu n\'accepte pas d\'actions' : 'Actions coupées sur le PC'}</h2>
    <p>{liaison.actions ? 'Dans le jeu : Options › Comms, FOIP, VR & Head Tracking, active « Game Telemetry » et « Game Telemetry Actions ».' : 'Pour les autoriser : Copilote sur le PC, Paramètres › Téléphone.'}</p>
  </div>
{:else}
  <div class="actions">
    <div class="choix" role="group" aria-label="Familles d'actions">
      {#each choix as c (c.id)}<button type="button" class={{ actif: c.id === actif }} aria-pressed={c.id === actif} onclick={() => (choisi = c.id)}>{c.nom}</button>{/each}
    </div>
    {#if actif === 'energie-vaisseau'}
      <div class="energie">
        {#each SYSTEMES as g (g.action)}
          {const allume = $derived(e ? !!e[g.cle] : null)}
          <Touche nom={g.nom} icone={g.icone} action={g.action} {allume} alerte={allume === false} mot={allume == null ? 'État non transmis' : g.mots[allume ? 0 : 1]} />
        {/each}
        <p>Pour répartir la puissance, garde les touches du jeu : il ne l'ouvre pas aux applis.</p>
      </div>
    {:else}
      <div class="grille t-defile">
        {#each visibles as a (a.nom)}<Touche nom={court(a.libelle)} action={a.nom} mot={a.detail} />
        {:else}<p class="vide">{actif === 'favoris' ? 'Pas encore de favori. Sur le PC, écran Actions, touche l\'étoile d\'une action : elle arrive ici.' : 'Le jeu n\'en propose aucune en ce moment.'}</p>{/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .actions { height: 100%; display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 8px; }
  .choix { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; overscroll-behavior: contain; touch-action: pan-x; }
  .choix button { flex: none; min-height: 2.9rem; padding: 0 1rem; font-size: 1.02rem; }
  .energie { display: grid; grid-template: repeat(2, minmax(0, 1fr)) auto / 1fr 1fr; gap: 8px; min-height: 0; }
  .energie :global(.touche) { gap: 1rem; padding: 0.6rem 1.2rem; }
  .energie :global(.touche > svg) { width: 34px; height: 34px; }
  .energie :global(b) { font-size: 1.45rem; }
  .energie :global(small) { font-size: 1.1rem; }
  .energie p { grid-column: 1 / -1; margin: 0.2rem 0; font-size: 1rem; color: var(--c-texte-doux); text-wrap: balance; }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr)); grid-auto-rows: minmax(3.9rem, max-content); gap: 8px; align-content: start; }
  .vide { grid-column: 1 / -1; margin: 1rem; font-size: 1.1rem; color: var(--c-texte-doux); text-align: center; text-wrap: balance; }
  .message { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.6rem; text-align: center; text-wrap: balance; }
  .message h2 { margin: 0; }
  .message p { margin: 0; max-width: 34rem; font-size: 1.15rem; color: var(--c-texte-doux); }
  @media (orientation: portrait) {
    .energie { grid-template: repeat(4, minmax(5rem, 8rem)) auto / 1fr; align-content: start; }
  }
</style>
