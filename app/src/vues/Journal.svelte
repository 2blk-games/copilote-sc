<script lang="ts">
  // Les derniers événements du journal SQLite et l'import des anciens Game.log.
  import { onMount } from 'svelte';
  import type { EvenementJournal } from '@copilote/domaine';
  import { formatNombre } from '@copilote/ui';
  import { api } from '../lib/api';
  import { nomArticle } from '../lib/articles.svelte';
  import { detailJournal, genreJournal, sourceJournal } from '../lib/journal';

  let evenements: EvenementJournal[] = $state([]);
  let stats: { total: number; parGenre: [string, number][]; fichier: string } | null = $state(null);
  let genre = $state('');
  let message = $state('');
  let occupe = $state(false);

  async function charger() {
    try {
      [evenements, stats] = await Promise.all([api.derniersEvenements(300, genre || undefined), api.statsJournal()]);
      message = '';
    } catch (e) {
      message = String(e);
    }
  }

  async function importer() {
    occupe = true;
    message = 'Import des anciens journaux…';
    try {
      const b = await api.importerHistorique();
      message = b.fichiers === 0 ? 'Rien de nouveau à importer.' : `${b.fichiers} journaux lus, ${b.evenements} événements ajoutés.`;
      await charger();
    } catch (e) {
      message = String(e);
    } finally {
      occupe = false;
    }
  }

  const heure = (ms: number) =>
    ms ? new Date(ms).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
  onMount(() => {
    charger();
    const t = setInterval(charger, 5000);
    return () => clearInterval(t);
  });
</script>

<header>
  <p class="doux">{stats ? `${formatNombre(stats.total)} événements dans ${stats.fichier}` : 'Tout ce que l\'app a lu du jeu, du plus récent au plus ancien.'}</p>
  <div class="actions">
    <select bind:value={genre} onchange={charger} aria-label="Type d'événement">
      <option value="">Tous les événements</option>
      {#each stats?.parGenre ?? [] as [g, n] (g)}<option value={g}>{genreJournal(g).nom} ({formatNombre(n)})</option>{/each}
    </select>
    <button type="button" onclick={importer} disabled={occupe}>Importer les anciens Game.log</button>
  </div>
</header>
{#if message}<p>{message}</p>{/if}

<table class="c-tableau">
  <thead><tr><th>Heure</th><th>Événement</th><th>Détail</th><th>Source</th></tr></thead>
  <tbody>
    {#each evenements as e (e.id)}
      <tr><td class="heure">{heure(e.ts_ms)}</td><td><span class="genre {genreJournal(e.genre).ton}"><i aria-hidden="true"></i>{genreJournal(e.genre).nom}</span></td><td>{detailJournal(e, nomArticle)}</td><td class="doux">{sourceJournal(e.source)}</td></tr>
    {:else}
      <tr><td colspan="4" class="doux">Aucun événement pour l'instant : lance le jeu ou importe les anciens journaux.</td></tr>
    {/each}
  </tbody>
</table>

<style>
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); flex-wrap: wrap; }
  header p { margin: 0; }
  .actions { display: flex; gap: var(--e-3); }
  .doux { color: var(--c-texte-doux); }
  td { overflow-wrap: anywhere; }
  /* L'en-tête reste en vue pendant qu'on fait défiler. */
  thead th { position: sticky; top: 0; z-index: 1; background: var(--c-opaque); }
  .heure { white-space: nowrap; font-variant-numeric: tabular-nums; color: var(--c-texte-doux); }
  .genre { display: inline-flex; align-items: center; gap: 9px; white-space: nowrap; font-weight: 600; color: var(--c-texte-fort); }
  .genre i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--c-texte-discret); }
  .genre.ok i { background: var(--c-ok); }
  .genre.accent i { background: var(--c-accent); }
  .genre.attention i { background: var(--c-attention); }
  .genre.danger i { background: var(--c-danger); }
  table { margin-top: var(--e-3); padding: var(--e-2) var(--e-3); background: var(--plaque); box-shadow: var(--ombre-plaque); border-radius: var(--r-grand); }
</style>
