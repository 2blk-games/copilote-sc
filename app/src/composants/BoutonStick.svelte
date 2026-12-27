<script lang="ts">
  // Le réglage du bouton de stick d'un raccourci : le changer en le pressant, le retirer, et dire si le
  // jeu s'en sert. Se pose dans une ligne à deux colonnes ; la remarque prend toute la largeur.
  import { onDestroy } from 'svelte';
  import { boutonDe, BOUTONS, dejaPris, nomBouton, usageBouton } from '../lib/boutons';
  import { attendreBouton, cesser, lecture, solr2, sticks } from '../lib/boutons.svelte';
  import { enregistrer, reglages } from '../lib/reglages.svelte';
  import { suivreTouches } from '../lib/touchesJeu.svelte';

  let { id }: { id: string } = $props();
  $effect(suivreTouches);

  const raccourci = $derived(BOUTONS.find((b) => b.id === id)!);
  const bouton = $derived(boutonDe(id, reglages.boutons.choix, sticks()));
  const nom = $derived(bouton ? nomBouton(bouton, sticks(), solr2()) : null);
  const jeu = $derived(bouton ? usageBouton(bouton, sticks()) : null);
  const attend = $derived(lecture.attente === id);
  let message = $state('');

  function poser(b: string) {
    reglages.boutons.choix = { ...reglages.boutons.choix, [id]: b };
    enregistrer();
    message = '';
    if (attend) cesser();
  }
  function attendre() {
    message = '';
    attendreBouton(id, (b) => {
      const autre = dejaPris(id, b, reglages.boutons.choix, sticks());
      if (autre) message = `${nomBouton(b, sticks(), solr2()).court} : déjà pris par « ${autre.nom} ».`;
      else poser(b);
    });
  }
  onDestroy(() => { if (attend) cesser(); });
</script>

<span class="reglage">
  <button type="button" class={['touche', { attend, vide: !bouton }]} title={nom?.long} aria-label="Bouton de « {raccourci.nom} » : {nom?.long ?? 'aucun'}. Changer"
    disabled={!reglages.boutons.actif} onclick={() => (attend ? cesser() : attendre())} onkeydown={(e) => { if (attend && e.key === 'Escape') cesser(); }} onblur={() => { if (attend) cesser(); }}>
    {attend ? 'Appuie sur le bouton…' : nom?.court ?? 'Aucun'}
  </button>
  <button type="button" class="retirer" disabled={!bouton || !reglages.boutons.actif} aria-label="Retirer le bouton de « {raccourci.nom} »" title="Retirer" onclick={() => poser('')}>×</button>
</span>
{#if attend}
  <p class="note" role="status">{message || `Tiens aussi le modificateur si tu en veux un. Clique de nouveau pour garder ${bouton ? 'le bouton actuel' : 'sans bouton'}.`}</p>
{:else if jeu && reglages.boutons.actif}
  <p class="note c-ton-attention">{jeu}</p>
{/if}

<style>
  .reglage { display: flex; align-items: center; gap: var(--e-2); }
  .touche { min-width: 17em; font-variant-numeric: tabular-nums; }
  .touche.vide { color: var(--c-texte-doux); }
  .touche.attend { outline: 2px solid var(--c-accent); outline-offset: 2px; }
  .retirer { min-width: var(--cible, 44px); padding: 0; background: none; box-shadow: none; color: var(--c-texte-doux); }
  .note { grid-column: 1 / -1; margin: var(--e-1) 0 0; font-size: var(--t-legende); }
</style>
