<script lang="ts">
  // Les bugs reconnus par CIG qui comptent sur cet écran. Celui qui concerne le joueur maintenant s'affiche
  // en entier ; les autres tiennent en une ligne qui se déplie. Rien à dire : rien à l'écran.
  import { openUrl } from '@tauri-apps/plugin-opener';
  import { Icone, formatJour } from '@copilote/ui';
  import type { BugConnu } from '@copilote/domaine';
  import { bugsDeLEcran, listeBugs, masquerBug, paradeDe } from '../lib/bugs.svelte';
  import { aller } from '../lib/navigation.svelte';

  /** `seulement` : ne montrer que ce qui concerne le joueur maintenant. */
  let { ecran, seulement = false }: { ecran: string; seulement?: boolean } = $props();
  const b = $derived(bugsDeLEcran(ecran));
  let ouvert = $state(false);
  const autres = $derived(seulement ? [] : b.autres);
</script>

{#snippet bug(x: BugConnu, vif: boolean)}
  <li class={{ vif }}>
    {#if vif}<Icone nom="alerte" taille={18} />{/if}
    <p><b>{x.titre}.</b> {x.quoi} <span class="parade">{paradeDe(x)}</span></p>
    <button type="button" class="petit" onclick={() => masquerBug(x.id)} aria-label="Ne plus montrer : {x.titre}">Ne plus montrer</button>
  </li>
{/snippet}

{#if b.actuels.length || autres.length}
  <section class="bugs" aria-label="Bugs connus du jeu">
    {#if b.actuels.length}<ul>{#each b.actuels as x (x.id)}{@render bug(x, true)}{/each}</ul>{/if}
    {#if autres.length || b.actuels.length}
      <div class="pied">
        {#if autres.length}<button type="button" class="lien" aria-expanded={ouvert} onclick={() => (ouvert = !ouvert)}>{ouvert ? 'Replier' : `${autres.length} ${b.actuels.length ? 'autre' + (autres.length > 1 ? 's' : '') + ' ' : ''}bug${autres.length > 1 ? 's' : ''} connu${autres.length > 1 ? 's' : ''} du jeu à savoir ici`}</button>{/if}
        {#if ouvert || b.actuels.length}
          <span class="c-legende">Reconnus par CIG, page du {formatJour(listeBugs().page_du)}</span>
          <button type="button" class="lien" onclick={() => openUrl(listeBugs().url)}>Page de CIG</button>
          <button type="button" class="lien" onclick={() => aller('bugs')}>Toute la liste</button>
        {/if}
      </div>
    {/if}
    {#if ouvert && autres.length}<ul class="tous">{#each autres as x (x.id)}{@render bug(x, false)}{/each}</ul>{/if}
  </section>
{/if}

<style>
  .bugs { flex: none; display: flex; flex-direction: column; gap: var(--e-2); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--e-2); }
  .tous { max-height: 34vh; overflow: auto; padding: var(--e-2) var(--e-4); border-radius: var(--r-grand); background: var(--plaque); box-shadow: var(--ombre-plaque); }
  li { display: flex; align-items: center; gap: var(--e-3); font-size: var(--t-petit); }
  li.vif { padding: 8px 12px 8px 16px; border-radius: var(--r-moyen); background: var(--c-attention-fond); box-shadow: inset 3px 0 0 var(--c-attention); }
  li.vif > :global(svg) { color: var(--c-attention); }
  .tous li { padding: 6px 0; }
  .tous li + li { border-top: 1px solid var(--c-trait); }
  p { flex: 1; margin: 0; line-height: 1.4; }
  b { font-weight: 600; color: var(--c-texte-fort); }
  .parade { color: var(--c-accent-texte); }
  .pied { display: flex; align-items: center; gap: var(--e-2) var(--e-3); flex-wrap: wrap; font-size: var(--t-mini); }
  .pied .lien { font-size: var(--t-mini); padding-left: 0; }
</style>
