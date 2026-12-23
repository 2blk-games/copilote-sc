<script lang="ts">
  // La carte en panneau du 2e écran ou en fenêtre détachée.
  import CarteDiffere from '../composants/CarteDiffere.svelte';
</script>

<div class="panneau-carte"><CarteDiffere /></div>

<style>
  .panneau-carte { min-height: 420px; border: 1px solid var(--c-trait); border-radius: var(--r-grand); overflow: hidden; }
  /* Seule dans sa fenêtre : toute la hauteur. */
  :global(main.panneau) > .panneau-carte { height: 100%; min-height: 0; }
</style>
