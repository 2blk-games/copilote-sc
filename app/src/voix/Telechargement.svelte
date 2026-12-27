<script lang="ts">
  // Un modèle à télécharger : ce que c'est, sa taille, l'avancement, et de quoi le retirer.
  import { api } from '../lib/api';
  import { moteur, supprimerModele, telecharger } from '../lib/voix.svelte';

  let { id, quoi, credit }: { id: 'voix' | 'ecoute'; quoi: string; credit: string } = $props();
  const modele = $derived(moteur.vue?.modeles.find((m) => m.id === id));
  const mo = $derived(Math.round((modele?.taille ?? 0) / 1e6));
  const t = $derived(moteur.telechargement?.id === id ? moteur.telechargement : null);
  const part = $derived(Math.min(100, Math.round((t?.part ?? 0) * 100)));
  let confirmer = $state(false);
</script>

{#if !moteur.vue?.moteur}
  <p class="doux">Le moteur de voix n'est pas dans cette version de l'app.</p>
{:else if t}
  <div class="avance">
    <progress max="100" value={part} aria-label="{t.etape === 'telechargement' ? 'Téléchargement' : 'Installation'} : {quoi}"></progress>
    <span>{t.etape === 'telechargement' ? `Téléchargement, ${part} %` : `Installation, ${part} %`}</span>
    <button type="button" onclick={() => api.voixAnnulerTelechargement()}>Annuler</button>
  </div>
{:else if modele?.present}
  <p class="pied">
    <span class="doux">{credit}</span>
    {#if confirmer}
      <button type="button" class="lien" onclick={() => { confirmer = false; void supprimerModele(id); }}>Oui, supprimer</button>
      <button type="button" class="lien" onclick={() => (confirmer = false)}>Garder</button>
    {:else}
      <button type="button" class="lien" onclick={() => (confirmer = true)}>Supprimer du PC</button>
    {/if}
  </p>
{:else}
  <div class="offre">
    <p><b>{quoi}</b> <span class="doux">Un seul téléchargement, puis tout se passe sur ton PC, sans Internet.</span></p>
    <button type="button" class="principal" disabled={!!moteur.telechargement} onclick={() => telecharger(id)}>Télécharger ({mo} Mo)</button>
  </div>
{/if}

<style>
  .doux { color: var(--c-texte-doux); }
  .offre { display: flex; align-items: center; gap: var(--e-4); flex-wrap: wrap; padding: var(--e-3) var(--e-4); border-radius: var(--r-moyen); background: var(--c-accent-fond); }
  .offre p { flex: 1 1 260px; margin: 0; }
  .avance { display: flex; align-items: center; gap: var(--e-4); min-height: var(--cible); font-variant-numeric: tabular-nums; }
  .avance span { min-width: 12em; }
  progress { flex: 1; height: 6px; appearance: none; border: 0; border-radius: 3px; overflow: hidden; background: var(--c-voile-fort); }
  progress::-webkit-progress-bar { background: var(--c-voile-fort); }
  progress::-webkit-progress-value { background: var(--c-accent); }
  .pied { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 var(--e-4); margin: 0; font-size: var(--t-legende); }
  .pied .doux { flex: 1; }
</style>
