<script lang="ts">
  // Quels sticks cacher au jeu, et le moyen de tout remontrer pour un autre jeu.
  import { lancement as l } from './etat.svelte';
  import Version from './Version.svelte';
  import type { Agir } from './sequence';

  let { agir }: { agir: Agir } = $props();
  const h = $derived(l.hidhide);
  const vrais = $derived((h?.appareils ?? []).filter((a) => !a.vjoy));
  const caches = $derived(vrais.filter((a) => a.cache));

  const choisir = (cle: string, oui: boolean) => agir(async () => {
    const retire = !oui && caches.some((a) => a.cle === cle);
    await l.regler({ sticksCaches: oui ? [...l.aCacher, cle] : l.aCacher.filter((c) => c !== cle) });
    if (retire) await l.masquer(false, [cle]);
  });
  const etatDe = (a: (typeof vrais)[number]) =>
    a.cache && h?.actif ? (a.visible ? 'caché, à rebrancher' : 'caché au jeu') : 'visible par le jeu';
</script>

{#if h?.installe && !h.erreur}
  <Version outil="hidhide" {agir} />
  <ul>
    {#each vrais as a (a.cle)}
      <li>
        <label><input type="checkbox" checked={l.aCacher.includes(a.cle)} onchange={(e) => choisir(a.cle, e.currentTarget.checked)} /> <strong>{a.nom}</strong></label>
        <span class="c-legende">{etatDe(a)}</span>
      </li>
    {:else}<li class="c-vide">Aucun stick ni manette branchés.</li>
    {/each}
  </ul>
  {#if caches.length}
    <div><button type="button" onclick={() => agir(() => l.masquer(false, caches.map((a) => a.cle)))}>Remontrer mes sticks à tous les jeux</button></div>
  {/if}
  <p class="c-legende">Un stick caché ne répond plus qu'à Joystick Gremlin et aux programmes autorisés dans HidHide, même après un redémarrage. Remontre-les pour un jeu qui se joue sans Gremlin. Les vJoy ne sont jamais cachés.</p>
{/if}

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-bottom: 1px solid var(--c-trait); }
  label { display: flex; align-items: center; gap: 10px; cursor: pointer; }
  strong { font-weight: 600; color: var(--c-texte-fort); }
  p { margin: 0; line-height: 1.5; }
</style>
