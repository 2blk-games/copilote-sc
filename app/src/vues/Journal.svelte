<script lang="ts">
  // Les derniers événements du journal SQLite et l'import des anciens Game.log.
  import { onMount } from 'svelte';
  import type { EvenementJournal } from '@copilote/domaine';
  import { api } from '../lib/api';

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
  const resume = (d: Record<string, unknown>) =>
    Object.entries(d).filter(([, v]) => v !== null && v !== '').map(([k, v]) => `${k} : ${Array.isArray(v) ? v.join(' › ') : v}`).join(' · ');

  onMount(() => {
    charger();
    const t = setInterval(charger, 5000);
    return () => clearInterval(t);
  });
</script>

<header>
  <h1>Journal</h1>
  <div class="actions">
    <select bind:value={genre} onchange={charger} aria-label="Type d'événement">
      <option value="">Tous les événements</option>
      {#each stats?.parGenre ?? [] as [g, n] (g)}<option value={g}>{g} ({n})</option>{/each}
    </select>
    <button type="button" onclick={importer} disabled={occupe}>Importer les anciens Game.log</button>
  </div>
</header>
{#if stats}<p class="doux">{stats.total} événements dans {stats.fichier}</p>{/if}
{#if message}<p>{message}</p>{/if}

<table class="c-tableau">
  <thead><tr><th>Heure</th><th>Source</th><th>Événement</th><th>Détail</th></tr></thead>
  <tbody>
    {#each evenements as e (e.id)}
      <tr><td>{heure(e.ts_ms)}</td><td>{e.source}</td><td>{e.genre}</td><td>{resume(e.donnees)}</td></tr>
    {:else}
      <tr><td colspan="4" class="doux">Aucun événement pour l'instant : lance le jeu ou importe les anciens journaux.</td></tr>
    {/each}
  </tbody>
</table>

<style>
  header { display: flex; align-items: center; justify-content: space-between; gap: var(--e-4); flex-wrap: wrap; }
  h1 { font-size: var(--t-titre); margin: 0; }
  .actions { display: flex; gap: var(--e-3); }
  select, button { min-height: var(--cible, 44px); padding: 0 var(--e-3); border-radius: var(--r-moyen); border: 1px solid var(--c-trait-fort); background: var(--c-surface); color: var(--c-texte); }
  button { cursor: pointer; }
  .doux { color: var(--c-texte-doux); }
  td { word-break: break-word; }
</style>
