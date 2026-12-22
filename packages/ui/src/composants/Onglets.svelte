<script lang="ts">
  // Rangée de pastilles à choix unique (écrans, modes, filtres). La pastille active est en laiton plein.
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
  .onglets { display: flex; flex-wrap: wrap; gap: 4px; padding: 5px; border-radius: var(--r-pilule); background: rgba(241, 232, 216, 0.05); }
  button {
    min-height: 40px;
    padding: 0 18px;
    border-radius: var(--r-pilule);
    background: transparent;
    box-shadow: none;
    color: var(--c-texte-doux);
    font-size: 1rem;
    font-weight: 550;
    white-space: nowrap;
  }
  button:hover:not(.actif) { background: rgba(241, 232, 216, 0.07); color: var(--c-texte-fort); box-shadow: none; }
  button.actif { background: var(--c-accent); color: var(--c-sur-accent); font-weight: 650; box-shadow: 0 6px 18px -8px rgba(233, 172, 76, 0.7); }
</style>
