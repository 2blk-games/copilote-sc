<script lang="ts">
  // Une ligne d'état de connexion : point de couleur et libellé. Le ton « attention » a un point carré,
  // pour ne pas dépendre de la couleur seule.
  let { libelle, etat }: { libelle: string; etat: 'ok' | 'attention' | 'arret' } = $props();
</script>

<div class="ligne"><span class="point {etat}" aria-hidden="true"></span>{libelle}</div>

<style>
  .ligne { display: flex; align-items: center; gap: var(--e-2); font-size: var(--t-petit); color: var(--c-texte-doux); padding: 0 10px; }
  .point { width: 9px; height: 9px; border-radius: 50%; background: var(--c-ok); flex: none; }
  .attention { background: var(--c-accent); border-radius: 2px; }
  .arret { background: transparent; border: 2px solid var(--c-texte-discret); box-sizing: border-box; }
</style>
