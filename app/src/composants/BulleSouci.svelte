<script lang="ts">
  // Après la touche « Noter un souci », ou à l'ouverture qui suit une panne (ADR 0042).
  import { aller } from '../lib/navigation.svelte';
  import { fermerBulle, soucis } from '../lib/souci.svelte';
  import { majTrouvee, version } from '../lib/version.svelte';

  // Une seule bulle à la fois : la mise à jour passe devant, elle peut être le remède.
  const b = $derived(majTrouvee() && !version.bulleFermee ? null : soucis.bulle);
  const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  function raconter() {
    if (b?.genre === 'note') soucis.choisi = b.id;
    // Une panne n'est oubliée qu'une fois le rapport fait : l'écran doit encore pouvoir la lire.
    soucis.bulle = null;
    aller('souci');
  }
</script>

{#if b}
  <aside class={['bulle', b.genre]} role="status">
    {#if b.genre === 'note'}
      <p><strong>Souci noté à {heure(b.le)}</strong></p>
      <p class="texte">Les dernières minutes sont gardées. Raconte ce qui s'est passé quand tu veux, dans Paramètres › Un souci.</p>
    {:else}
      <p><strong>Le Copilote a eu une panne la dernière fois</strong></p>
      <p class="texte">Un rapport aide à la corriger. Rien ne part tout seul.</p>
    {/if}
    <div class="boutons">
      <button type="button" class="principal" onclick={raconter}>Raconter</button>
      <button type="button" onclick={fermerBulle}>{b.genre === 'note' ? 'Plus tard' : 'Fermer'}</button>
    </div>
  </aside>
{/if}

<style>
  /* Même vitre que la bulle de mise à jour du Copilote. */
  .bulle {
    position: fixed; right: 16px; bottom: 52px; z-index: 51; width: 360px;
    padding: 14px 16px; border: 1px solid var(--c-trait-fort); border-left: 3px solid var(--c-accent); border-radius: var(--r-grand);
    background: var(--c-opaque); color: var(--c-texte); box-shadow: 0 12px 40px rgb(0 0 0 / 45%);
  }
  .panne { border-left-color: var(--c-attention); }
  p { margin: 0 0 var(--e-2); }
  strong { font-weight: 600; color: var(--c-texte-fort); }
  .texte { color: var(--c-texte-doux); font-size: var(--t-legende); }
  .boutons { display: flex; gap: var(--e-2); margin-top: var(--e-3); }
</style>
