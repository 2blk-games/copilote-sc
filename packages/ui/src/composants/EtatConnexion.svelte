<script lang="ts">
  // Une ligne d'état de connexion : point de couleur et libellé court. Le ton « attention » a un point carré,
  // pour ne pas dépendre de la couleur seule.
  let { libelle, etat }: { libelle: string; etat: 'ok' | 'attention' | 'arret' } = $props();
</script>

<div class="ligne" title={libelle}><span class="point {etat}" aria-hidden="true"></span><span class="texte">{libelle}</span></div>

<style>
  .ligne { display: flex; align-items: flex-start; gap: 6px; font-size: 0.75rem; line-height: 1.2; color: var(--c-texte-doux); padding: 0 4px; }
  .point { width: 8px; height: 8px; margin-top: 3px; border-radius: 50%; background: var(--c-ok); flex: none; }
  .attention { background: var(--c-accent); border-radius: 2px; }
  .arret { background: transparent; border: 2px solid var(--c-texte-discret); }
</style>
