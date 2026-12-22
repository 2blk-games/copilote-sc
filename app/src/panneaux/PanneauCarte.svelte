<script lang="ts">
  // La carte en panneau du 2e écran ou en fenêtre détachée.
  import Carte from '../vues/Carte.svelte';
</script>

<div class="panneau-carte"><Carte /></div>

<style>
  .panneau-carte { height: calc(calc(100 * var(--vh, 1vh)) - 130px); min-height: 480px; border-radius: 24px; overflow: hidden; }
  /* Seule dans sa fenêtre : toute la hauteur. */
  :global(main.panneau) > .panneau-carte { height: 100%; min-height: 0; }
</style>
