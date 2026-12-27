<script lang="ts">
  // Prévient quand le jeu a été mis à jour, et quand quelque chose ne répond plus depuis (ADR 0025).
  import { controle } from '../lib/controle.svelte';
  import { aller, nav } from '../lib/navigation.svelte';
  import { reglages } from '../lib/reglages.svelte';
  import { soucis } from '../lib/souci.svelte';
  import { majTrouvee, version } from '../lib/version.svelte';

  $effect(() => (reglages.auto.controle ? controle.guetter() : undefined));
  // Une seule bulle à la fois : la mise à jour du Copilote passe devant, elle peut être le remède.
  const occupee = $derived((!!majTrouvee() && !version.bulleFermee) || !!soucis.bulle);
  const surPlace = $derived(nav.module === 'parametres' && nav.vues.parametres === 'controle');
  const a = $derived(occupee || surPlace || !reglages.auto.controle ? null : controle.annonce);
  function voir(cle: string) { controle.fermer(cle); aller('controle'); }
</script>

{#if a}
  <aside class={['bulle', a.ton]} role="status">
    <p><strong>{a.titre}</strong></p>
    <p class="texte">{a.texte}</p>
    <div class="boutons">
      <button type="button" class="principal" onclick={() => voir(a.cle)}>Voir le contrôle</button>
      <button type="button" onclick={() => controle.fermer(a.cle)}>Fermer</button>
    </div>
  </aside>
{/if}

<style>
  /* Même vitre que la bulle de mise à jour du Copilote. */
  .bulle {
    position: fixed; right: 16px; bottom: 52px; z-index: 50; width: 360px;
    padding: 14px 16px; border: 1px solid var(--c-trait-fort); border-left: 3px solid var(--c-accent); border-radius: var(--r-grand);
    background: var(--c-opaque); color: var(--c-texte); box-shadow: 0 12px 40px rgb(0 0 0 / 45%);
  }
  .attention { border-left-color: var(--c-attention); }
  .ok { border-left-color: var(--c-ok); }
  p { margin: 0 0 var(--e-2); }
  strong { font-weight: 600; color: var(--c-texte-fort); }
  .texte { max-height: 140px; overflow: auto; white-space: pre-line; color: var(--c-texte-doux); font-size: var(--t-legende); }
  .boutons { display: flex; gap: var(--e-2); margin-top: var(--e-3); }
</style>
