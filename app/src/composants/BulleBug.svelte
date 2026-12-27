<script lang="ts">
  // Prévient d'un bug connu du jeu au moment où il compte : à bord du vaisseau touché, à l'arrivée quelque part,
  // une mission acceptée, une route qui passe par l'étoile. Une fois par partie, et plus jamais sur demande.
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { formatJour } from '@copilote/ui';
  import { bulle, listeBugs, masquerBug, paradeDe } from '../lib/bugs.svelte';
  import { controle } from '../lib/controle.svelte';
  import { nav } from '../lib/navigation.svelte';
  import { reglages } from '../lib/reglages.svelte';
  import { soucis } from '../lib/souci.svelte';
  import { majTrouvee, version } from '../lib/version.svelte';

  // Une seule bulle à la fois dans ce coin : celles du Copilote, d'un souci et du contrôle passent devant.
  const occupee = $derived((!!majTrouvee() && !version.bulleFermee) || !!soucis.bulle || (reglages.auto.controle && !!controle.annonce));
  // Sur la Carte, le message du trajet dit déjà la même chose.
  const b = $derived(occupee || (nav.module === 'carte' && bulle.bug?.id === 'route-etoile') ? null : bulle.bug);
</script>

{#if b}
  <aside class="bulle" role="status">
    <p class="c-mot">Bug connu du jeu</p>
    <p><strong>{b.titre}</strong></p>
    <p class="texte">{b.quoi} {paradeDe(b)}</p>
    <div class="boutons">
      <button type="button" class="petit" onclick={() => (bulle.bug = null)}>Compris</button>
      <button type="button" class="petit" onclick={() => masquerBug(b.id)}>Ne plus me le dire</button>
      <button type="button" class="lien" onclick={() => openUrl(listeBugs().url)}>CIG, {formatJour(listeBugs().page_du)}</button>
    </div>
  </aside>
{/if}

<style>
  .bulle {
    position: fixed; right: 16px; bottom: 52px; z-index: 50; width: 380px;
    padding: 14px 16px; border: 1px solid var(--c-trait-fort); border-left: 3px solid var(--c-attention); border-radius: var(--r-grand);
    background: var(--c-opaque); color: var(--c-texte); box-shadow: 0 12px 40px rgb(0 0 0 / 45%);
  }
  p { margin: 0 0 var(--e-2); }
  .c-mot { color: var(--c-attention); }
  strong { font-weight: 600; color: var(--c-texte-fort); }
  .texte { color: var(--c-texte-doux); font-size: var(--t-petit); line-height: 1.45; }
  .boutons { display: flex; align-items: center; gap: var(--e-2); margin-top: var(--e-3); }
  .boutons .lien { margin-left: auto; font-size: var(--t-mini); }
</style>
