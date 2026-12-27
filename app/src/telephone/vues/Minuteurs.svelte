<script lang="ts">
  // Les minuteurs du PC, en grand, et de quoi en lancer un d'un toucher. Le PC tient la liste.
  import { formatChrono, Icone } from '@copilote/ui';
  import { etatMinuteur, trierMinuteurs } from '@copilote/session';
  import { horloge } from '../../lib/etat.svelte';
  import { invoke } from '../../lib/pont';
  import { carnet } from '../liaison.svelte';

  const DUREES = [{ nom: '5 min', s: 300 }, { nom: '15 min', s: 900 }, { nom: '30 min', s: 1800 }, { nom: '1 h', s: 3600 }];
  const liste = $derived(trierMinuteurs(carnet.minuteurs, horloge.maintenant).map((m) => ({ m, e: etatMinuteur(m, horloge.maintenant) })));
  let erreur = $state('');
  /** Retirer un minuteur qui tourne demande un second toucher. */
  let aConfirmer = $state<string | null>(null);

  const demander = (d: Record<string, unknown>) => invoke('minuteur', d).then(() => (erreur = ''), (e) => (erreur = String(e)));
  function retirer(id: string, fini: boolean) {
    if (!fini && aConfirmer !== id) {
      aConfirmer = id;
      setTimeout(() => { if (aConfirmer === id) aConfirmer = null; }, 3000);
      return;
    }
    demander({ genre: 'retirer', id });
  }
</script>

<div class="minuteurs">
  <div class="durees" role="group" aria-label="Lancer un minuteur">
    {#each DUREES as d (d.s)}<button type="button" onclick={() => demander({ genre: 'ajouter', nom: `Minuteur ${d.nom}`, dureeS: d.s })}><Icone nom="plus" taille={18} />{d.nom}</button>{/each}
  </div>
  {#if erreur}<p class="c-ton-attention" role="alert">{erreur}</p>{/if}
  <ul class="t-defile c-defile">
    {#each liste as { m, e } (m.id)}
      <li class={['t-bloc', { fini: e.fini }]}>
        <span class="nom">{m.nom || (m.genre === 'raffinage' ? 'Raffinage' : m.genre === 'vaisseau' ? 'Vaisseau' : 'Minuteur')}{#if m.lieu}<small>{m.lieu}</small>{/if}</span>
        <b class="t-grand">{e.fini ? 'Terminé' : formatChrono(e.restantS)}</b>
        <button type="button" class={{ confirmer: aConfirmer === m.id }} aria-label="Retirer {m.nom || 'le minuteur'}" onclick={() => retirer(m.id, e.fini)}>{#if aConfirmer === m.id}Retirer ?{:else}<Icone nom="fermer" taille={20} />{/if}</button>
        <div class={['c-barre', e.fini && 'ok']} style:--p={e.part * 100}><i></i></div>
      </li>
    {:else}
      <li class="vide">Aucun minuteur. Touche une durée pour en lancer un ; pour un raffinage avec son lieu, passe par l'écran Session du PC.</li>
    {/each}
  </ul>
</div>

<style>
  .minuteurs { height: 100%; display: flex; flex-direction: column; gap: 10px; }
  .durees { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .durees button { display: flex; align-items: center; justify-content: center; gap: 0.4rem; min-height: 3.4rem; padding: 0; font-size: 1.15rem; font-weight: 600; white-space: nowrap; }
  p { margin: 0; }
  ul { flex: 1; min-height: 0; list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(21rem, 100%), 1fr)); grid-auto-rows: max-content; gap: 10px; align-content: start; }
  li:not(.vide) { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 0.7rem; }
  .nom { min-width: 0; display: grid; font-size: 1.15rem; font-weight: 600; color: var(--c-texte-fort); overflow: hidden; text-overflow: ellipsis; }
  small { font-size: 1rem; font-weight: 400; color: var(--c-texte-doux); }
  .fini b { color: var(--c-ok); }
  li button { min-width: 3rem; min-height: 3rem; padding: 0 0.6rem; display: grid; place-items: center; }
  .confirmer { background: var(--c-danger-fond); box-shadow: inset 0 0 0 1.5px var(--c-danger); }
  .c-barre { grid-column: 1 / -1; }
  .vide { grid-column: 1 / -1; padding: 1.5rem; font-size: 1.15rem; color: var(--c-texte-doux); text-align: center; text-wrap: balance; }
</style>
