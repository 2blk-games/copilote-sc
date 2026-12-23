<script lang="ts">
  // L'essai en direct : les axes et les boutons des manettes que voit le jeu.
  import { onMount } from 'svelte';
  import { lancement as l } from './etat.svelte';
  import type { Agir } from './sequence';

  let { agir }: { agir: Agir } = $props();
  const AXES = ['X', 'Y', 'Z', 'R', 'U', 'V'];
  const vjoy = $derived(l.manettes.filter((m) => m.vjoy));
  const autres = $derived(l.manettes.length - vjoy.length);
  const boutons = (b: number) => Array.from({ length: 32 }, (_, i) => i + 1).filter((n) => (b >>> (n - 1)) & 1);

  onMount(() => {
    let fini = false, bouges = l.bouges;
    (async () => {
      while (!fini) {
        await l.lireManettes().catch(() => { fini = true; });
        if (l.bouges !== bouges && await agir(() => {})) bouges = l.bouges;
        await new Promise((ok) => setTimeout(ok, 120));
      }
    })();
    return () => { fini = true; };
  });
</script>

{#if vjoy.length}
  <div class="manettes">
    {#each vjoy as m, i (m.index)}
      <section>
        <h3>vJoy {i + 1}</h3>
        {#each m.axes as a, k (k)}
          <div class="axe"><span class="c-legende">{AXES[k]}</span><span class="rail"><i style:left={`${(a / 65535) * 100}%`}></i></span></div>
        {/each}
        <p class="c-legende">{boutons(m.boutons).length ? `Boutons ${boutons(m.boutons).join(', ')}` : 'Aucun bouton appuyé'}</p>
      </section>
    {/each}
  </div>
  <p class="c-legende">Bouge chaque stick : les traits doivent suivre. S'ils restent immobiles, ouvre Gremlin et vérifie que le profil est actif. Windows ne montre ici que les 32 premiers boutons, et ses numéros de vJoy peuvent être dans un autre ordre que ceux du jeu.</p>
{:else}<p class="c-vide">Aucun vJoy visible.</p>{/if}
{#if autres > 0}<p class="c-legende">Le jeu voit aussi {autres} autre{autres > 1 ? 's' : ''} manette{autres > 1 ? 's' : ''} : si c'est un de tes sticks, cache-le à l'étape HidHide.</p>{/if}

<style>
  .manettes { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: var(--e-5); }
  h3 { margin: 0 0 10px; }
  .axe { display: grid; grid-template-columns: 18px 1fr; align-items: center; gap: 8px; height: 22px; }
  .rail { position: relative; height: 4px; border-radius: 2px; background: rgba(140, 185, 255, 0.16); }
  .rail i { position: absolute; top: -5px; width: 3px; height: 14px; margin-left: -1.5px; border-radius: 2px; background: var(--c-accent); }
  p { margin: 0; line-height: 1.5; }
  section p { margin-top: 8px; font-variant-numeric: tabular-nums; }
</style>
