<script lang="ts">
  // Choix unique dans une rangée. Deux formes :
  // - `segments` (défaut) : des cases accolées ; la case active s'éclaire (teinte, texte clair, seuil
  //   lumineux), l'aplat glacier restant réservé au bouton principal de l'écran ;
  // - `onglets` : la barre du haut d'un écran, capitales et trait lumineux sous l'onglet actif.
  let { choix, actif, onchoisir, nom, forme = 'segments' }: {
    choix: { id: string; nom: string }[];
    actif: string;
    onchoisir: (id: string) => void;
    nom: string;
    forme?: 'segments' | 'onglets';
  } = $props();
</script>

<div class={['rangee', forme]} role="group" aria-label={nom}>
  {#each choix as c (c.id)}
    <button type="button" class={{ actif: c.id === actif }} aria-pressed={c.id === actif} onclick={() => onchoisir(c.id)}>{c.nom}</button>
  {/each}
</div>

<style>
  .rangee { display: flex; flex-wrap: wrap; }
  button { white-space: nowrap; border-radius: 0; transform: none; }
  button:active:not(:disabled) { transform: none; }

  .segments button {
    min-height: 36px;
    padding: 0 13px;
    margin-left: -1px;
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--c-trait);
    color: var(--c-texte-doux);
    font-size: var(--t-mini);
    font-weight: 500;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .segments button:first-child { margin-left: 0; border-radius: var(--r-moyen) 0 0 var(--r-moyen); }
  .segments button:last-child { border-radius: 0 var(--r-moyen) var(--r-moyen) 0; }
  .segments button:only-child { border-radius: var(--r-moyen); }
  .segments button:hover:not(.actif) { background: var(--c-voile); color: var(--c-texte-fort); }
  .segments button.actif { position: relative; z-index: 1; background: linear-gradient(180deg, rgba(127, 208, 255, 0.07), rgba(127, 208, 255, 0.2)); box-shadow: inset 0 0 0 1px rgba(127, 208, 255, 0.5), inset 0 -2px 0 var(--c-accent); color: var(--c-texte-fort); font-weight: 600; }

  .onglets { flex-wrap: nowrap; align-self: stretch; }
  .onglets button {
    position: relative;
    min-height: 0;
    height: 100%;
    padding: 0 15px;
    background: transparent;
    box-shadow: none;
    color: var(--c-texte-doux);
    font-size: var(--t-legende);
    font-weight: 500;
    letter-spacing: 0.07em;
    text-transform: uppercase;
  }
  .onglets button:hover:not(.actif) { background: transparent; box-shadow: none; color: var(--c-texte-fort); }
  .onglets button.actif { color: var(--c-texte-fort); background: linear-gradient(180deg, rgba(127, 208, 255, 0), rgba(127, 208, 255, 0.14)); }
  .onglets button.actif::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--c-accent); box-shadow: 0 0 10px var(--c-accent); }
</style>
