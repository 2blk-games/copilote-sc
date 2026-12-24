<script lang="ts">
  // Les derniers événements du journal, en une ligne chacun : depuis quand, quoi, et le détail utile.
  // Dans une tuile étroite, le détail passe sous le mot au lieu d'être coupé.
  // Autant de lignes que la tuile peut en loger. Relu toutes les 5 s (le journal complet est dans l'écran Journal).
  import { onMount } from 'svelte';
  import { Tuile } from '@copilote/ui';
  import type { EvenementJournal } from '@copilote/domaine';
  import { api } from '../lib/api';
  import { horloge } from '../lib/etat.svelte';
  import { nomArticle } from '../lib/articles.svelte';
  import { detailJournal, genreJournal } from '../lib/journal';

  let { lignes = 5 }: { lignes?: number } = $props();
  let evenements: EvenementJournal[] = $state([]);
  let erreur = $state(false);

  // Une ligne fait 34 px, plus 4 px d'écart (voir le style) ; 44 px quand le détail passe dessous.
  // `lignes` est la hauteur voulue quand rien n'impose la taille.
  const PAS = 38;
  const MAX = 20;
  const ETROIT = 400;
  let hauteur = $state(0);
  let largeur = $state(0);
  const etroit = $derived(largeur > 0 && largeur < ETROIT);
  const pas = $derived(etroit ? PAS + 10 : PAS);
  const place = $derived(hauteur ? Math.max(1, Math.min(MAX, Math.floor((hauteur + 4) / pas))) : lignes);

  async function charger() {
    try {
      evenements = await api.derniersEvenements(MAX + 20);
      erreur = false;
    } catch {
      erreur = true;
    }
  }
  onMount(() => {
    charger();
    const t = setInterval(charger, 5000);
    return () => clearInterval(t);
  });

  // Trop techniques pour une ligne de bord : ils restent dans le journal complet.
  const TUS = new Set(['version_jeu', 'branche_jeu']);

  function depuis(ms: number, maintenant: number): string {
    const s = Math.max(0, Math.round((maintenant - ms) / 1000));
    if (s < 60) return `${s} s`;
    if (s < 3600) return `${Math.floor(s / 60)} min`;
    if (s < 86400) return `${Math.floor(s / 3600)} h`;
    return `${Math.floor(s / 86400)} j`;
  }
  const visibles = $derived(evenements.filter((e) => !TUS.has(e.genre)).slice(0, place));
</script>

<Tuile etiquette="Journal" icone="journal" note={visibles.length ? 'derniers événements' : null}>
  {#if visibles.length}
    <ul class={{ etroit }} bind:clientHeight={hauteur} bind:clientWidth={largeur} style:flex-basis="{lignes * PAS - 4}px">
      {#each visibles as e (e.id)}
        {const g = $derived(genreJournal(e.genre))}
        {const detail = $derived(detailJournal(e, nomArticle))}
        <li class={g.ton}>
          <time>{e.ts_ms ? depuis(e.ts_ms, horloge.maintenant) : ''}</time>
          <span title={detail ? `${g.nom} : ${detail}` : g.nom}><b>{g.nom}</b>{#if detail}<em>{detail}</em>{/if}</span>
        </li>
      {/each}
    </ul>
  {:else}
    <span class="c-vide vide">{erreur ? 'Journal illisible pour le moment.' : "Rien pour l'instant. Les arrivées, sauts, contrats et gains s'inscrivent ici au fil du jeu."}</span>
  {/if}
</Tuile>

<style>
  ul { flex-grow: 1; flex-shrink: 1; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; min-height: 0; overflow: hidden; }
  li { display: grid; grid-template-columns: 46px 1fr; align-items: center; gap: 10px; min-height: 34px; padding: 0 10px; border-left: 2px solid rgba(140, 185, 255, 0.25); font-size: var(--t-mini); }
  time { color: var(--c-texte-doux); font-variant-numeric: tabular-nums; white-space: nowrap; }
  li span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  b { font-weight: 600; color: var(--c-texte-fort); }
  em { margin-left: 7px; font-style: normal; color: var(--c-texte-doux); }
  .etroit li { min-height: 44px; }
  .etroit li span { display: flex; flex-direction: column; gap: 1px; line-height: 1.25; }
  .etroit :is(b, em) { margin: 0; overflow: hidden; text-overflow: ellipsis; }
  .vide { margin: auto; padding: var(--e-3) 0; max-width: 42ch; text-align: center; }
  .ok { border-left-color: var(--c-ok); }
  .accent { border-left-color: var(--c-accent); }
  .attention { border-left-color: var(--c-attention); }
  .danger { border-left-color: var(--c-danger); background: var(--c-danger-fond); }
</style>
