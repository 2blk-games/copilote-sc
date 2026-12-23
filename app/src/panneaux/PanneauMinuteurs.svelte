<script lang="ts">
  // Les minuteurs du joueur en une tuile : les trois plus proches de leur fin.
  import { Tuile, formatDuree } from '@copilote/ui';
  import { etatMinuteur, trierMinuteurs } from '@copilote/session';
  import { horloge } from '../lib/etat.svelte';
  import { carnet } from '../lib/session.svelte';

  const liste = $derived(trierMinuteurs(carnet.minuteurs, horloge.maintenant));
  const vus = $derived(liste.slice(0, 3).map((m) => ({ m, e: etatMinuteur(m, horloge.maintenant) })));
</script>

<Tuile etiquette="Minuteurs" icone="horloge" note={liste.length > 3 ? `${liste.length - 3} de plus` : null}>
  {#each vus as { m, e } (m.id)}
    <div class="ligne">
      <span class="nom">{m.nom || (m.genre === 'raffinage' ? 'Raffinage' : m.genre === 'vaisseau' ? 'Vaisseau' : 'Minuteur')}{#if m.lieu}<span class="c-legende"> · {m.lieu}</span>{/if}</span>
      <b class={['c-n3', e.fini && 'c-ton-ok']}>{e.fini ? 'Terminé' : formatDuree(e.restantS)}</b>
      <div class={['c-barre', e.fini && 'ok']} style:--p={e.part * 100}><i></i></div>
    </div>
  {:else}
    <span class="c-vide">Aucun minuteur. Lance-en un depuis l'écran Session (raffinage, vaisseau réclamé).</span>
  {/each}
</Tuile>

<style>
  .ligne { display: grid; grid-template-columns: 1fr auto; gap: 4px var(--e-3); align-items: baseline; }
  .nom { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .c-barre { grid-column: 1 / -1; }
</style>
