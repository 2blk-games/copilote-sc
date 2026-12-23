<script lang="ts">
  // Une ligne d'état de connexion : point de couleur et libellé court. Le ton « attention » a un point carré,
  // pour ne pas dépendre de la couleur seule.
  let { libelle, etat }: { libelle: string; etat: 'ok' | 'attention' | 'arret' } = $props();
</script>

<div class="ligne" title={libelle}><span class="point {etat}" aria-hidden="true"></span><span class="texte">{libelle}</span></div>

<style>
  .ligne { display: flex; align-items: flex-start; gap: 6px; font-size: 0.75rem; line-height: 1.2; color: var(--c-texte-doux); padding: 0 6px; }
  .point { width: 7px; height: 7px; margin-top: 4px; border-radius: 50%; background: var(--c-ok); flex: none; }
  .attention { background: var(--c-attention); border-radius: 1px; }
  .arret { background: transparent; box-shadow: inset 0 0 0 1.5px var(--c-texte-discret); }
</style>
