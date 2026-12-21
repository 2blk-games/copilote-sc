<script lang="ts">
  // Rangée de boutons à choix unique (panneau d'activité, modes de minage, filtres).
  let { choix, actif, onchoisir, nom }: {
    choix: { id: string; nom: string }[];
    actif: string;
    onchoisir: (id: string) => void;
    nom: string;
  } = $props();
</script>

<div class="onglets" role="group" aria-label={nom}>
  {#each choix as c (c.id)}
    <button type="button" class={{ actif: c.id === actif }} aria-pressed={c.id === actif} onclick={() => onchoisir(c.id)}>{c.nom}</button>
  {/each}
</div>

<style>
  .onglets { display: flex; flex-wrap: wrap; gap: var(--e-2); }
  button {
    min-height: var(--cible);
    padding: 0 var(--e-4);
    border-radius: var(--r-pilule);
    border: 1px solid var(--c-trait-fort);
    background: transparent;
    color: var(--c-texte);
    font-size: 1rem;
    font-weight: 600;
  }
  button.actif { background: var(--c-accent); border-color: var(--c-accent); color: var(--c-sur-accent); }
</style>
