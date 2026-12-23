<script lang="ts">
  // La carte et ses données (350 Ko) se chargent à l'ouverture de l'écran, pas au lancement de l'app.
</script>

{#await import('../vues/Carte.svelte')}
  <p class="c-vide">Lecture de la carte…</p>
{:then { default: Carte }}
  <Carte />
{:catch}
  <p class="c-vide" role="alert">La carte n'a pas pu s'ouvrir. Relance l'app.</p>
{/await}

<style>
  p { margin: 0; padding: var(--e-5); }
</style>
